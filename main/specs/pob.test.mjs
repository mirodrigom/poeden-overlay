import assert from "node:assert/strict";
import test from "node:test";
import { readReply } from "../src/pob-reply.ts";
import { pobTarget } from "../src/rules.ts";

test("PoB Redux is only asked what does not change the build", () => {
  assert.deepEqual(pobTarget("POST", "preview_item?port=7315"), {
    tool: "preview_item",
    port: 7315,
  });
  for (const [method, url] of [
    ["GET", "preview_item?port=7315"],
    ["POST", "equip_item_raw?port=7315"],
    ["POST", "load_build?port=7315"],
    ["POST", "preview_item"],
    ["POST", "preview_item?port=80"],
    ["POST", "preview_item?port=70000"],
    ["POST", "preview_item?port=7315@evil.example"],
    ["POST", "../preview_item?port=7315"],
  ]) {
    assert.equal(pobTarget(method, url), null, `${method} ${url}`);
  }
});

test("the answer of PoB Redux can come as a stream or as JSON", () => {
  const reply = JSON.stringify({
    result: { isError: false, structuredContent: { level: 60 } },
  });
  const expected = { status: "ok", data: { level: 60 } };
  assert.deepEqual(readReply(`data:\n\ndata: ${reply}\n\n`), expected);
  assert.deepEqual(readReply(reply), expected);
  assert.deepEqual(
    readReply(
      '{"result":{"isError":true,"content":[{"type":"text","text":"no build is loaded"}]}}',
    ),
    { status: "refused", message: "no build is loaded" },
  );
  assert.equal(
    readReply('{"error":{"message":"bad request"}}').status,
    "refused",
  );
});
