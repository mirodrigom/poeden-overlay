import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { readBook } from "../src/expedition/book.ts";
import { Pixels } from "../src/expedition/pixels.ts";
import { findRemnants as findIn } from "../src/expedition/recognize.ts";

const findRemnants = (picture) => findIn(new Pixels(picture));

const WIDTH = 2560;
const HEIGHT = 1440;
// Three remnants of a real capture. The rest of the screen is black.
const PART = { x: 600, y: 500, width: 1540, height: 400 };
const part = gunzipSync(
  readFileSync(new URL("./data/expedition-remnants.rgb.gz", import.meta.url)),
);

/** The game with the capture moved, and with less light if asked */
function picture({ dx = 0, dy = 0, light = 1, channels = 3 } = {}) {
  const data = Buffer.alloc(WIDTH * HEIGHT * channels);
  for (let y = 0; y < PART.height; y++) {
    for (let x = 0; x < PART.width; x++) {
      const toX = PART.x + x + dx;
      if (toX < 0 || toX >= WIDTH) continue;
      const to = ((PART.y + y + dy) * WIDTH + toX) * channels;
      const from = (y * PART.width + x) * 3;
      for (let c = 0; c < 3; c++) {
        // With 4 channels, blue goes first, as in the captures.
        data[to + (channels === 4 ? 2 - c : c)] = part[from + c] * light;
      }
    }
  }
  return {
    data,
    width: WIDTH,
    height: HEIGHT,
    channels,
    isBgr: channels === 4,
  };
}

const found = (options) =>
  findRemnants(picture(options)).map(({ slots, runes }) => ({ slots, runes }));

const EXPECTED = [
  { slots: 6, runes: [{ slot: 6, rune: "Power" }] },
  { slots: 5, runes: [{ slot: 4, rune: "Bloodletting" }] },
  { slots: 6, runes: [{ slot: 2, rune: "Rebirth" }] },
];

test("finds the remnants, their slots and their runes", () => {
  assert.deepEqual(found(), EXPECTED);
});

test("says where they are", () => {
  const [{ box }] = findRemnants(picture());
  assert.ok(Math.abs(box.x - 0.409) < 0.005, String(box.x));
  assert.ok(Math.abs(box.y - 0.371) < 0.005, String(box.y));
  assert.ok(Math.abs(box.width - 0.197) < 0.005, String(box.width));
});

test("reads the pixels of a capture, which have blue first", () => {
  assert.deepEqual(found({ channels: 4 }), EXPECTED);
});

test("does not depend on the brightness", () => {
  assert.deepEqual(found({ light: 0.7 }), EXPECTED);
});

test("leaves out a remnant that is cut by the edge of the screen", () => {
  // The third one starts at x = 632.
  assert.deepEqual(found({ dx: -700 }), EXPECTED.slice(0, 2));
});

test("finds nothing in a screen without remnants", () => {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3, 40);
  const empty = { data, width: WIDTH, height: HEIGHT, channels: 3 };
  assert.deepEqual(findRemnants({ ...empty, isBgr: false }), []);
});

/** The page of the book in two real captures */
function readPage(name, scroll = 0) {
  const at = { x: 40, y: 180, width: 700, height: 740 };
  const file = new URL(
    `./data/expedition-book-${name}.rgb.gz`,
    import.meta.url,
  );
  const page = gunzipSync(readFileSync(file));
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < at.height; y++) {
    const from = y * at.width * 3;
    const to = ((at.y + y) * WIDTH + at.x) * 3;
    page.copy(data, to, from, from + at.width * 3);
  }
  // The list moves inside of the page, which does not.
  const [top, bottom] = [198, 914];
  const line = (y) => (y * WIDTH + at.x) * 3;
  for (let y = top; scroll && y < bottom; y++) {
    const from = line(y + scroll);
    // Under the last row, the page is plain.
    if (y + scroll < bottom)
      data.copy(data, line(y), from, from + at.width * 3);
    else data.fill(90, line(y), line(y) + at.width * 3);
  }
  const size = { width: WIDTH, height: HEIGHT, channels: 3, isBgr: false };
  return readBook(new Pixels({ data, ...size }));
}

test("reads the recipes of the book, also the row that is cut", () => {
  const rows = readPage("full");
  const text = rows.map(({ runes }) => runes.join(" "));
  assert.equal(rows.length, 7);
  assert.equal(
    text[0],
    "Celestial Wisdom Power Prismatic Fire Death Earth Protective Time Bond",
  );
  assert.equal(
    text[5],
    "Death Soul Power Life Vision Celestial Toxic Prismatic Tidal",
  );
  assert.equal(text[6], "Death Soul Power Life Vision Celestial");
  assert.ok(rows.every(({ known }) => known === 3));
});

test("reads the book after scrolling", () => {
  const LAST = "Death Soul Power Life Vision Celestial";
  // With the first row whole, cut through its runes, and only its reward left
  for (const [scroll, rows] of [
    [7, 7],
    [30, 6],
    [75, 6],
    [140, 5],
    [260, 4],
  ]) {
    const found = readPage("full", scroll).map(({ runes }) => runes.join(" "));
    assert.equal(found.length, rows, `${scroll}: ${found.join(" | ")}`);
    assert.equal(found[rows - 1], LAST);
  }
});

test("knows that the book is open with only undiscovered recipes", () => {
  const rows = readPage("undiscovered", 75);
  assert.ok(rows.length >= 8, String(rows.length));
  assert.ok(rows.every(({ runes }) => runes.every((rune) => rune === null)));
});

test("tells the undiscovered recipes, and their size", () => {
  const [first, ...rest] = readPage("undiscovered");
  assert.deepEqual(first.runes, ["Adaptive", "Rebirth", "Prismatic"]);
  assert.equal(first.known, 2);
  assert.deepEqual(
    rest.map(({ runes }) => runes.length),
    [6, 5, 5, 4, 4, 3, 3, 3, 3],
  );
  assert.ok(rest.every(({ runes }) => runes.every((rune) => rune === null)));
});

test("finds no book when it is closed", () => {
  assert.deepEqual(readBook(new Pixels(picture())), []);
});
