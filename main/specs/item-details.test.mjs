import assert from "node:assert/strict";
import test from "node:test";
import { howToGetByName } from "../src/item-details.ts";

test("keeps only where each item comes from", () => {
  const details = {
    realm: "poe2",
    items: {
      "Silas' Hunger": {
        page: "Silas' Hunger",
        howToGet: [{ kind: "boss", text: "Drops from Sevira.", refs: [] }],
      },
      "Unknown": { howToGet: [] },
      "Odd": {},
    },
  };
  assert.deepEqual(howToGetByName(details), {
    "Silas' Hunger": ["Drops from Sevira."],
  });
});

test("an answer in another format gives nothing instead of failing", () => {
  assert.deepEqual(howToGetByName(null), {});
  assert.deepEqual(howToGetByName({}), {});
});
