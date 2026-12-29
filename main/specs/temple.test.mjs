import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { readTempleConsole } from "../src/temple/recognize.ts";

const WIDTH = 2576;
const HEIGHT = 1449;
// The board and the cards of a real capture. The rest of it is black.
const rgb = gunzipSync(
  readFileSync(new URL("./data/temple-console.rgb.gz", import.meta.url)),
);
const picture = (data = rgb) => ({
  data,
  width: WIDTH,
  height: HEIGHT,
  channels: 3,
  isBgr: false,
});

const ALL = ["NE", "SE", "SW", "NW"];
const EXPECTED = {
  tiles: {
    B2: { room: "architect" },
    E3: { room: "garrison", tier: 2 },
    A4: { room: "royal_access" },
    E4: { room: "armoury", tier: 1 },
    I4: { room: "currency_vault" },
    D5: { room: "corruption", tier: 1 },
    E5: { room: "legion", tier: 3 },
    C6: { room: "surgeon", tier: 2 },
    D6: { room: "path", exits: ALL },
    E6: { room: "spymaster", tier: 2 },
    F6: { room: "transcendent", tier: 2 },
    C7: { room: "synthflesh", tier: 2 },
    D7: { room: "path", exits: ALL },
    E7: { room: "path", exits: ALL },
    F7: { room: "synthflesh", tier: 1 },
    E8: { room: "path", exits: ALL },
    E9: { room: "path", exits: ALL },
    F9: { room: "alchemy", tier: 1 },
  },
  hand: [
    { room: "path", exits: ["SW", "NW"] },
    { room: "golem" },
    { room: "alchemy" },
    { room: "path", exits: ALL },
    { room: "smithy" },
    { room: "spymaster" },
  ],
};

/** Copies a rectangle of the picture to another place of it. */
function copy(data, from, to, w, h) {
  const source = Buffer.from(data);
  for (let y = 0; y < h; y++) {
    const at = ((from.y + y) * WIDTH + from.x) * 3;
    source.copy(data, ((to.y + y) * WIDTH + to.x) * 3, at, at + w * 3);
  }
}

test("reads the rooms, tiers, paths and cards of a real console", () => {
  const reading = readTempleConsole(picture());
  assert.deepEqual(reading, { temple: EXPECTED, uncertain: [] });
});

/** Average of the pixels under each new one, as the game would draw it */
function resize(scale, rgb) {
  const [width, height] = [WIDTH, HEIGHT].map((v) => Math.floor(v * scale));
  const data = Buffer.alloc(width * height * 4);
  const steps = [0.17, 0.5, 0.83];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (const dy of steps) {
        for (const dx of steps) {
          const sx = Math.min(WIDTH - 1, Math.floor((x + dx) / scale));
          const sy = Math.min(HEIGHT - 1, Math.floor((y + dy) / scale));
          for (let c = 0; c < 3; c++) sum[c] += rgb[(sy * WIDTH + sx) * 3 + c];
        }
      }
      const at = (y * width + x) * 4;
      // Blue first, and brighter.
      for (let c = 0; c < 3; c++) data[at + 2 - c] = Math.min(255, sum[c] / 5);
    }
  }
  return { data, width, height, channels: 4, isBgr: true };
}

for (const scale of [0.62, 0.75, 1.25, 1.5, 2]) {
  test(`reads a brighter picture with blue first at ${scale}x`, () => {
    const reading = readTempleConsole(resize(scale, rgb));
    assert.deepEqual(reading, { temple: EXPECTED, uncertain: [] });
  });
}

// The right edge of another capture, over the same console.
const MEDALLIONS = { x: 2276, y: 662, w: 300, h: 432 };
const medallions = gunzipSync(
  readFileSync(new URL("./data/temple-medallions.rgb.gz", import.meta.url)),
);
function withMedallions() {
  const data = Buffer.from(rgb);
  const { x, y, w, h } = MEDALLIONS;
  for (let row = 0; row < h; row++) {
    const from = row * w * 3;
    medallions.copy(data, ((y + row) * WIDTH + x) * 3, from, from + w * 3);
  }
  return data;
}
const HELD = [
  { id: "add_room", room: "vault" },
  { id: "reroll_cards" },
  { id: "upgrade" },
  { id: "extra_restricted" },
  { id: "upgrade" },
  { id: "reroll_cards" },
];

for (const scale of [0.75, 1, 1.5]) {
  test(`reads the medallions, and the room that one gives, at ${scale}x`, () => {
    const reading = readTempleConsole(resize(scale, withMedallions()));
    assert.deepEqual(reading, {
      temple: { ...EXPECTED, medallions: HELD },
      uncertain: [],
    });
  });
}

test("finds a single medallion, which is centred", () => {
  const data = Buffer.from(rgb);
  const all = withMedallions();
  const from = { x: 2425, y: 821 };
  for (let row = 0; row < 146; row++) {
    const at = ((from.y + row) * WIDTH + from.x) * 3;
    all.copy(data, at, at, at + 146 * 3);
  }
  const { temple, uncertain } = readTempleConsole(picture(data));
  assert.deepEqual(temple.medallions, [{ id: "extra_restricted" }]);
  assert.deepEqual(uncertain, []);
});

test("finds the cards when there are fewer and they moved", () => {
  const data = Buffer.from(rgb);
  // Up by half a card: the first one is overwritten.
  copy(data, { x: 300, y: 412 }, { x: 300, y: 340 }, 162, 728);
  data.fill(0, 1068 * WIDTH * 3, 1140 * WIDTH * 3);
  data.fill(0, 262 * WIDTH * 3, 340 * WIDTH * 3);
  const { temple } = readTempleConsole(picture(data));
  assert.deepEqual(temple.hand, EXPECTED.hand.slice(1));
});

test("marks a room whose icon is not known", () => {
  const data = Buffer.from(rgb);
  // The icon of E6 upside down.
  for (let y = -26; y <= 26; y++) {
    for (let x = -26; x <= 26; x++) {
      const at = ((760 + y) * WIDTH + 1218 + x) * 3;
      const from = ((760 - y) * WIDTH + 1218 - x) * 3;
      for (let c = 0; c < 3; c++) data[at + c] = rgb[from + c];
    }
  }
  const { temple, uncertain } = readTempleConsole(picture(data));
  assert.deepEqual(uncertain, ["E6"]);
  assert.equal(temple.tiles.E6, undefined);
});

test("says when the console is not on the screen", () => {
  assert.equal(readTempleConsole(picture(Buffer.alloc(rgb.length))), null);
  const noise = Buffer.from(rgb.map((_, i) => (i * 7919) % 251));
  assert.equal(readTempleConsole(picture(noise)), null);
});
