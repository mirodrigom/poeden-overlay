import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ITEM = "Item Class: Bows\nRarity: Rare";
const MINE = "what I had copied";

const board = { text: "" };
const { outputFiles } = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../src/shortcuts/HostClipboard.ts", import.meta.url),
    ),
  ],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  external: ["electron"],
});
const nodeRequire = createRequire(import.meta.url);
const loaded = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  (id) =>
    id === "electron"
      ? {
          clipboard: {
            readText: () => board.text,
            writeText: (text) => (board.text = text),
          },
        }
      : nodeRequire(id),
  loaded,
  loaded.exports,
);
const { HostClipboard } = loaded.exports;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const create = () => new HostClipboard({ write() {} });

/** `answers`: which presses of "Ctrl + C" the game answers, and after how long */
function wayland(answers) {
  let presses = 0;
  return {
    readText: async () => board.text,
    writeText: async (text) => void (board.text = text),
    tap: async () => {
      const delay = answers[presses++];
      if (delay != null) setTimeout(() => (board.text = ITEM), delay);
    },
  };
}

for (const before of [MINE, "", "Item Class: Rings\nRarity: Unique"]) {
  test(`checking an item puts back ${JSON.stringify(before)}`, async () => {
    board.text = before;
    const reading = create().readItemText();
    setTimeout(() => (board.text = ITEM), 60);
    assert.equal(await reading, ITEM);
    assert.equal(board.text, before);
  });
}

test("puts it back when there is no item under the mouse", async () => {
  board.text = MINE;
  await assert.rejects(create().readItemText());
  assert.equal(board.text, MINE);
});

test("puts it back when the game copies the item twice", async () => {
  board.text = MINE;
  const reading = create().readItemText();
  setTimeout(() => (board.text = ITEM), 60);
  await reading;
  setTimeout(() => (board.text = ITEM), 100);
  await wait(400);
  assert.equal(board.text, MINE);
});

test("does not touch what the player copies afterwards", async () => {
  board.text = MINE;
  const reading = create().readItemText();
  setTimeout(() => (board.text = ITEM), 60);
  await reading;
  board.text = "something new";
  await wait(400);
  assert.equal(board.text, "something new");
});

test("on Wayland, puts it back with and without an item", async () => {
  board.text = MINE;
  assert.equal(await create().copyItemOnWayland(wayland([60])), ITEM);
  assert.equal(board.text, MINE);
  assert.equal(await create().copyItemOnWayland(wayland([])), null);
  assert.equal(board.text, MINE);
});

test("on Wayland, puts it back when both presses are answered", async () => {
  board.text = MINE;
  assert.equal(await create().copyItemOnWayland(wayland([310, 150])), ITEM);
  await wait(500);
  assert.equal(board.text, MINE);
});
