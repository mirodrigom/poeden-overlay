import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { catchListenerErrors } from "../src/input-hook.ts";

const { outputFiles } = await build({
  entryPoints: [
    fileURLToPath(new URL("../src/shortcuts/text-box.ts", import.meta.url)),
  ],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  external: ["uiohook-napi"],
});
const nodeRequire = createRequire(import.meta.url);
const loaded = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  (id) => (id === "uiohook-napi" ? {} : nodeRequire(id)),
  loaded,
  loaded.exports,
);
const { typeInChat } = loaded.exports;

async function type(text, chatDelay) {
  const keys = [];
  const start = Date.now();
  await typeInChat(text, true, {
    chatDelay,
    writeText() {},
    tap: (...pressed) =>
      void keys.push([pressed.join("+"), Date.now() - start]),
  });
  return keys;
}

test("without a delay, a command is typed and the last chat restored", async () => {
  const keys = await type("/hideout", 0);
  assert.deepEqual(
    keys.map(([key]) => key),
    ["Enter", "Mod+V", "Enter", "Enter", "ArrowUp", "ArrowUp", "Escape"],
  );
});

test("with Proton, waits for the chat and leaves it closed", async () => {
  const keys = await type("/hideout", 80);
  assert.deepEqual(
    keys.map(([key]) => key),
    ["Enter", "Mod+V", "Enter"],
  );
  assert.ok(keys[1][1] >= 75, `pasted after ${keys[1][1]} ms`);
  const message = await type("hello", 1);
  assert.equal(message.at(-1)[0], "Escape");
});

test("an error in a listener of the keyboard is written once", () => {
  const hook = new EventEmitter();
  const log = [];
  catchListenerErrors(hook, (message) => log.push(message));
  let calls = 0;
  const error = new Error("broken");
  hook.on("mousemove", () => {
    calls++;
    throw error;
  });
  hook.emit("mousemove", {});
  hook.emit("mousemove", {});
  assert.equal(calls, 2);
  assert.equal(log.length, 1);
  assert.match(log[0], /\[Input\] mousemove: .*broken/);
});
