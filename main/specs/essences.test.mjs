import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { readEssences } from "../src/expedition/essences.ts";
import { Pixels } from "../src/expedition/pixels.ts";

const WIDTH = 2560;
const HEIGHT = 1440;
// The lists of essences of real captures, one under the other
const PART = { width: 420, height: 220 };
const parts = gunzipSync(
  readFileSync(new URL("./data/essences.rgb.gz", import.meta.url)),
);
const MONSTERS = [
  [false, "Greater Battle", "Greater Command"],
  [true, "Greater Opulence", "Greater Flames", "Greater the Infinite"],
  [true, "Greater Grounding", "Greater Thawing", "Perfect Enhancement"],
  [true, "Perfect the Mind", "Greater Electricity", "Perfect the Body"],
  [
    true,
    "Greater Command",
    "Greater the Body",
    "Greater Enhancement",
    "Greater Battle",
  ],
  [true, "Greater Ruin", "Greater Abrasion", "Greater Haste", "Greater Ice"],
  [
    false,
    "the Abyss",
    "Perfect the Body",
    "Perfect Opulence",
    "Greater Grounding",
  ],
];

function read(index, { x: left = 1000, y: top = 500, light = 1 } = {}) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < PART.height; y++) {
    for (let i = 0; i < PART.width * 3; i++) {
      const from = (index * PART.height + y) * PART.width * 3 + i;
      const to = ((top + y) * WIDTH + left) * 3 + i;
      data[to] = Math.min(255, parts[from] * light);
    }
  }
  const size = { width: WIDTH, height: HEIGHT, channels: 3, isBgr: false };
  return readEssences(new Pixels({ data, ...size }));
}

const short = ({ names, isCorrupted }) => [
  isCorrupted,
  ...names.map((name) => name.replace("Essence of ", "")),
];

test("reads the essences of a monster, and if they are corrupted", () => {
  MONSTERS.forEach((expected, i) => assert.deepEqual(short(read(i)), expected));
});

test("does not depend on the place or on the brightness", () => {
  for (const options of [
    { x: 40, y: 60 },
    { x: 2100, y: 1100 },
    { light: 2 },
  ]) {
    assert.deepEqual(short(read(4, options)), MONSTERS[4]);
  }
});

test("says where the list is", () => {
  const { box } = read(0);
  assert.ok(Math.abs(box.x - 1210 / WIDTH) < 0.005, String(box.x));
  assert.ok(Math.abs(box.y - 524 / HEIGHT) < 0.005, String(box.y));
});

test("finds nothing in a screen without them", () => {
  assert.equal(read(0, { light: 0 }), null);
  const book = gunzipSync(
    readFileSync(new URL("./data/expedition-remnants.rgb.gz", import.meta.url)),
  );
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < 400; y++) {
    book.copy(data, ((500 + y) * WIDTH + 600) * 3, y * 4620, (y + 1) * 4620);
  }
  const size = { width: WIDTH, height: HEIGHT, channels: 3, isBgr: false };
  assert.equal(readEssences(new Pixels({ data, ...size })), null);
});
