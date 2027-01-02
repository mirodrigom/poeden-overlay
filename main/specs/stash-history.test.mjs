import assert from "node:assert/strict";
import test from "node:test";
import { addReading, isReading, parseHistory } from "../src/stash-history.ts";

const MINUTE = 60_000;

test("reading a tab again in the same visit replaces the last reading", () => {
  let all = [];
  for (const [minute, tab, value] of [
    [0, "Currency", 10],
    [1, "Essence", 2],
    [20, "Currency", 12],
    [31, "Currency", 15],
  ]) {
    all = addReading(all, { at: minute * MINUTE, tab, value });
  }
  assert.deepEqual(
    all.map(({ tab, value }) => [tab, value]),
    [
      ["Currency", 12],
      ["Essence", 2],
      ["Currency", 15],
    ],
  );
});

test("what is not a reading is not saved", () => {
  assert.ok(isReading({ at: 1, tab: "Currency", value: 0 }));
  for (const bad of [
    null,
    {},
    { at: 1, tab: "", value: 1 },
    { at: 1, tab: "Currency", value: -1 },
    { at: 1, tab: "Currency", value: null },
    { at: "1", tab: "Currency", value: 1 },
  ]) {
    assert.equal(isReading(bad), false, JSON.stringify(bad));
  }
  assert.deepEqual(
    parseHistory('{"A":[{"at":1,"tab":"Currency","value":1},{}],"B":3}'),
    { A: [{ at: 1, tab: "Currency", value: 1 }], B: [] },
  );
  assert.throws(() => parseHistory("[]"));
});
