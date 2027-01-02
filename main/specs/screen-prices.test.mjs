import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { Pixels } from "../src/expedition/pixels.ts";
import { decode, readData } from "../src/screen-prices/data.ts";
import { loadItems } from "../src/screen-prices/items.ts";
import { findRitual, readRitual } from "../src/screen-prices/ritual.ts";
import {
  findRumours,
  loadRumours,
  readRumours,
} from "../src/screen-prices/rumours.ts";
import { findTab, loadWindows, readStash } from "../src/screen-prices/stash.ts";

const WIDTH = 2560;
const HEIGHT = 1440;
const DATA = fileURLToPath(new URL("../data", import.meta.url));
const [windows, items, raw] = await Promise.all([
  loadWindows(DATA),
  loadItems(DATA),
  readData(DATA, "windows"),
]);

const toPixels = (data) =>
  new Pixels({ data, width: WIDTH, height: HEIGHT, channels: 3, isBgr: false });

// Part of the window, from a real capture
const PART = { width: 500, height: 804 };
const load = (name) =>
  gunzipSync(readFileSync(new URL(`./data/${name}.rgb.gz`, import.meta.url)));
const usualPart = load("ritual");
// With HDR, and with prices of the overlay over two of the items
const brightPart = load("ritual-bright");

function drawRitual(left, light = 1, part = usualPart) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  const copy = (fromX, fromY, x, y) => {
    for (let i = 0; i < 3; i++) {
      data[((353 + y) * WIDTH + left + x) * 3 + i] =
        part[(fromY * PART.width + fromX) * 3 + i] * light;
    }
  };
  for (let y = 0; y < PART.height; y++) {
    for (let x = 0; x < PART.width; x++) copy(x, y, x, y);
  }
  // The columns that the picture does not have are empty, like its last cell.
  const CELL = 70.18;
  for (let y = 0; y < CELL * 10; y++) {
    for (let x = Math.ceil(CELL * 7); x < CELL * 12; x++) {
      const [fromX, fromY] = [CELL * 6 + (x % CELL), CELL * 9 + (y % CELL)];
      copy(Math.floor(fromX) + 4, Math.floor(fromY) + 4, x + 4, y + 4);
    }
  }
  return toPixels(data);
}

const REWARDS = [
  "Omen of Whittling",
  "Gifts from Above",
  "Daevata's Wind",
  "Edge of Confluence",
  "Reverie",
  "Omen of Refreshment",
  "Idol of the Martyr",
  "Omen of Sinistral Exaltation",
  "Daresso's Defiance",
  "Prayers for Rain",
  "Omen of Greater Exaltation",
  "Omen of Catalysing Exaltation",
  "Omen of Dextral Exaltation",
  "Omen of Bartering",
  "Splinterheart",
  "Omen of Gambling",
  "Midnight Braid",
  "Edyrn's Tusks",
  "Omen of Resurgence",
  "Chaos Orb",
];

for (const [left, light] of [
  [406, 1],
  [731, 0.8],
]) {
  test(`reads the rewards of a Ritual, at ${left} with ${light} of light`, () => {
    const pixels = drawRitual(left, light);
    const grid = findRitual(windows.ritual, pixels);
    assert.deepEqual(grid, { x: left + 4, y: 357 });
    const found = readRitual(items, windows.glyphs, pixels, grid).items;
    assert.equal(found.length, 25);
    const names = new Set(found.map(({ name }) => name));
    for (const name of REWARDS) assert.ok(names.has(name), name);
    const chaos = found.find(({ name }) => name === "Chaos Orb");
    assert.equal(chaos.count, 8);
    assert.equal(chaos.isUnique, false);
    assert.equal(found.find(({ name }) => name === "Reverie").isUnique, true);
  });
}

test("finds the Ritual however full its bar is", () => {
  const usual = drawRitual(406);
  const grid = findRitual(windows.ritual, usual);
  for (const mark of [2, 12, 22]) {
    const pixels = drawRitual(406);
    // The inside of the bar, blue and with a bright mark where it ends
    for (let y = 725; y < 775; y++) {
      for (let x = 85; x < 110; x++) {
        const isMark = Math.abs(x - 85 - mark) < 3;
        const colour = isMark ? [190, 170, 255] : [70, 75, 130];
        const at = (grid.y + y) * WIDTH + grid.x + x;
        pixels.rgb.set(colour, at * 3);
      }
    }
    assert.deepEqual(findRitual(windows.ritual, pixels), grid);
  }
});

test("does not take the empty cells for items in a bright picture", () => {
  const pixels = drawRitual(406, 1, brightPart);
  const grid = findRitual(windows.ritual, pixels);
  const found = readRitual(items, windows.glyphs, pixels, grid).items;
  assert.deepEqual(found.map(({ name }) => name).filter(Boolean), [
    "Wandering Reliquary",
    "Birth of Fury",
    "Bushwhack",
    "Feathered Fortress",
    "Enfolding Dawn",
    "The Sunken Vessel",
  ]);
  assert.equal(found.length, 8);
});

/** The first reward, in grey and with a frame, as if it was kept for later */
function keep(pixels, grid) {
  for (let y = 0; y < 70; y++) {
    for (let x = 0; x < 70; x++) {
      const at = ((grid.y + y) * pixels.width + grid.x + x) * 3;
      const [r, g, b] = pixels.rgb.subarray(at, at + 3);
      const edge = Math.min(x, y, 69 - x, 69 - y);
      const isFrame = edge >= 2 && edge <= 4;
      const grey = isFrame ? 80 : (0.3 * r + 0.59 * g + 0.11 * b) * 0.6;
      const ground = isFrame ? [0, 0, 0] : [9, 10, 44];
      pixels.rgb.set(
        ground.map((value) => value + grey),
        at,
      );
    }
  }
}

test("reads a kept reward, which is grey", () => {
  const pixels = drawRitual(406);
  const grid = findRitual(windows.ritual, pixels);
  keep(pixels, grid);
  const [first] = readRitual(items, windows.glyphs, pixels, grid).items;
  const names = first.options ?? [first.name];
  assert.ok(names.includes("Omen of Whittling"), String(names));
  assert.ok(names.length <= 6);
});

/** What the game shows over the rewards, with text of several colours */
function cover(pixels, left, top, width, height, text = [170, 160, 130]) {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      const isText = y % 24 > 14 && (x * 7 + y * 3) % 11 < 4;
      const colour = isText ? text : [9, 9, 9];
      pixels.rgb.set(colour, (y * pixels.width + x) * 3);
      pixels.light[y * pixels.width + x] =
        0.3 * colour[0] + 0.59 * colour[1] + 0.11 * colour[2];
    }
  }
}

test("does not make up rewards when something covers some of them", () => {
  const all = drawRitual(406);
  const grid = findRitual(windows.ritual, all);
  assert.equal(
    readRitual(items, windows.glyphs, all, grid).isPartlyHidden,
    false,
  );
  for (const [x, y, width, height] of [
    [90, 0, 560, 100],
    [250, 40, 500, 170],
    [30, 200, 400, 230],
  ]) {
    const pixels = drawRitual(406);
    cover(pixels, grid.x + x, grid.y + y, width, height);
    const read = readRitual(items, windows.glyphs, pixels, grid);
    assert.equal(read.isPartlyHidden, true);
    for (const { name } of read.items) {
      assert.ok(
        name === null || REWARDS.includes(name) || name === "Coat of Red",
        name,
      );
    }
    // Nothing in the columns that are empty
    for (const { box } of read.items) {
      assert.ok((box.x + box.width) * WIDTH < grid.x + 70.18 * 7 + 2);
    }
  }
});

/** A tab with only these items, with the pictures that the overlay looks for */
function drawTab(
  kind,
  counts,
  drop = 0,
  { size = 1, isOther = false, glow = null } = {},
) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  const set = (x, y, rgb) => data.set(rgb, (y * WIDTH + x) * 3);
  const tab = raw.tabs.find((one) => one.kind === kind);
  const [left, top, width, height] = raw.area;
  const picture = decode(tab.picture);
  const columns = width / 4;
  for (let y = 0; y < Math.floor(height / 4) * 4; y++) {
    for (let x = 0; x < width; x++) {
      const isSlot = tab.slots.some(
        ([slotX, slotY, w, h]) =>
          Math.abs(left + x - slotX) < w / 2 + 4 &&
          Math.abs(top + y - slotY) < h / 2 + 4,
      );
      const grey =
        isOther && !isSlot
          ? 60 + 50 * Math.sin(x / 9 + Math.sin(y / 13) * 3) * Math.cos(y / 7)
          : picture[Math.floor(y / 4) * columns + Math.floor(x / 4)];
      set(left + x, top + drop + y, [grey, grey, grey]);
    }
  }
  for (const [centreX, centreY, w, h, name] of tab.slots) {
    if (!(name in counts)) continue;
    const x0 = Math.round(centreX) - w / 2;
    const y0 = Math.round(centreY) + drop - h / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const isItem = x > 25 && x < 55 && y > 25 && y < 55;
        set(x0 + x, y0 + y, isItem ? [200, 180, 90] : [8, 8, 40]);
        // A bright picture with edges, also behind the number
        if (glow && (x * 3 + y * 2) % 13 > 4) set(x0 + x, y0 + y, glow);
      }
    }
    // Between two rows of pixels over the bright ones, as in the game
    const number = [String(counts[name]), x0 + 4, y0 - (glow ? 2.5 : 3)];
    if (glow) {
      // The black line that the game draws around the digits
      drawNumber(
        ...number,
        (x, y, [value]) => {
          if (value < 100) return;
          for (const [dx, dy] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]) {
            set(x + dx, y + dy, [6, 6, 6]);
          }
        },
        size,
      );
    }
    // And there the digits are not brighter than the picture
    const dim = glow ? 0.78 : 1;
    const setDigit = (x, y, rgb) =>
      set(
        x,
        y,
        rgb.map((value) => value * dim),
      );
    drawNumber(...number, setDigit, size);
  }
  return toPixels(data);
}

function drawNumber(text, left, top, set, size) {
  const { height, left: margin, glyphs } = raw.digits;
  const scale = raw.digits.scale / size;
  let start = left * scale;
  for (const digit of text) {
    const { width, advance, alpha } = glyphs[Number(digit)];
    const values = decode(alpha);
    const light = new Map();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = Math.floor((start + x - margin) / scale);
        const at = `${px},${Math.floor(top + y / scale)}`;
        light.set(
          at,
          (light.get(at) ?? 0) + values[y * width + x] / scale ** 2,
        );
      }
    }
    for (const [at, sum] of light) {
      const value = Math.min(255, sum);
      if (value < 20) continue;
      set(...at.split(",").map(Number), [value, value, value]);
    }
    start += advance;
  }
}

test("reads how many there are of each thing in the stash", () => {
  const counts = {
    "Divine Orb": 1084,
    "Vaal Orb": 7,
    "Orb of Alchemy": 556,
    "Perfect Orb of Transmutation": 69,
    "Orb of Annulment": 23,
  };
  for (const drop of [0, 47]) {
    const pixels = drawTab("Orbs", counts, drop);
    const tab = findTab(windows, pixels);
    assert.equal(tab?.tab.kind, "Orbs");
    const read = readStash(windows, items, pixels, tab).items;
    assert.deepEqual(
      Object.fromEntries(read.map(({ name, count }) => [name, count])),
      counts,
    );
  }
});

test("reads the stash with another background and the smaller numbers", () => {
  const counts = {
    "Divine Orb": 196,
    "Greater Orb of Augmentation": 485,
    "Regal Orb": 407,
    "Artificer's Orb": 104,
    "Greater Regal Orb": 57,
  };
  const options = { size: 0.92, isOther: true };
  const pixels = drawTab("Orbs", counts, 0, options);
  const tab = findTab(windows, pixels);
  assert.equal(tab?.tab.kind, "Orbs");
  const read = readStash(windows, items, pixels, tab).items;
  assert.deepEqual(
    Object.fromEntries(read.map(({ name, count }) => [name, count])),
    counts,
  );
  // And each of the tabs, with nothing in it
  for (const { kind } of raw.tabs) {
    const empty = drawTab(kind, {}, 0, { isOther: true });
    assert.equal(findTab(windows, empty)?.tab.kind, kind);
  }
});

test("reads the numbers over bright pictures, such as Perfect Essences", () => {
  const counts = {
    "Perfect Essence of the Body": 16,
    "Perfect Essence of Flames": 12,
    "Perfect Essence of Sorcery": 15,
    "Perfect Essence of Alacrity": 13,
    "Perfect Essence of Haste": 4,
    "Perfect Essence of the Mind": 22,
  };
  for (const glow of [
    [255, 190, 40],
    [60, 255, 120],
    [255, 120, 255],
  ]) {
    const pixels = drawTab("Essence", counts, 0, { size: 0.92, glow });
    const tab = findTab(windows, pixels);
    assert.equal(tab?.tab.kind, "Essence");
    const read = readStash(windows, items, pixels, tab).items;
    assert.deepEqual(
      Object.fromEntries(read.map(({ name, count }) => [name, count])),
      counts,
    );
  }
});

test("says when something covers part of the stash, and reads a dark one", () => {
  const counts = { "Divine Orb": 196, "Regal Orb": 407, "Scroll of Wisdom": 5 };
  const read = (light, isCovered) => {
    const pixels = drawTab("Orbs", counts);
    if (isCovered) cover(pixels, 60, 200, 530, 180, [150, 150, 255]);
    pixels.rgb.forEach((value, i) => (pixels.rgb[i] = value * light));
    pixels.light.forEach((value, i) => (pixels.light[i] = value * light));
    const tab = findTab(windows, pixels);
    return readStash(windows, items, pixels, tab);
  };
  for (const light of [1, 0.4]) {
    const all = read(light, false);
    assert.equal(all.isPartlyHidden, false);
    assert.deepEqual(
      Object.fromEntries(all.items.map(({ name, count }) => [name, count])),
      counts,
    );
    const part = read(light, true);
    assert.equal(part.isPartlyHidden, true);
    // One that is left without a number is not added to the total.
    const counted = part.items.filter(({ count }) => count !== null);
    assert.deepEqual(
      counted.map(({ name }) => name),
      ["Regal Orb", "Scroll of Wisdom"],
    );
  }
});

test("does not see a window that is not there", () => {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let i = 0; i < data.length; i++) data[i] = (i * 7919) % 251;
  for (const pixels of [toPixels(data), drawTab("Orbs", {})]) {
    assert.equal(findRitual(windows.ritual, pixels), null);
  }
  assert.equal(findTab(windows, toPixels(data)), null);
  assert.equal(findTab(windows, drawRitual(406)), null);
});

const RUMOURS = ["It's dry at least...", "Unknown ruins...", "Sulphite!"];
const rumours = await loadRumours(DATA);
const rumoursRaw = await readData(DATA, "rumours");

/** The panel at a place of a grey screen, without what the reader ignores */
function drawRumours(left, top, light) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3, 40 * light);
  const set = (x, y, value) =>
    data.fill(value * light, (y * WIDTH + x) * 3, (y * WIDTH + x) * 3 + 3);
  const { between, lines } = rumoursRaw;
  for (const [{ width, light: grey }, x] of [
    [rumoursRaw.left, left],
    [rumoursRaw.right, left + between],
  ]) {
    decode(grey).forEach((value, i) =>
      set(x + (i % width), top + Math.floor(i / width), value),
    );
  }
  for (let y = 60; y < 340; y++) {
    for (let x = 30; x < 450; x++) set(left + x, top + y, 200);
  }
  RUMOURS.forEach((name, row) => {
    const { width, height, ink } = lines.find(({ text }) => text === name);
    const bits = decode(ink);
    for (let i = 0; i < width * height; i++) {
      if (!((bits[i >> 3] >> i % 8) & 1)) continue;
      const x = left + 242 - (width >> 1) + (i % width);
      set(x, top + 170 + row * 50 + Math.floor(i / width), 15);
    }
  });
  return toPixels(data);
}

for (const [left, top, light] of [
  [901, 300, 1],
  [2010, 57, 0.4],
]) {
  test(`reads the island rumours, at ${left} with ${light} of light`, () => {
    const pixels = drawRumours(left, top, light);
    const corner = findRumours(rumours, pixels);
    assert.deepEqual(corner, { x: left, y: top });
    const { lines } = readRumours(rumours, pixels, corner);
    assert.deepEqual(
      lines.map(({ text }) => text),
      RUMOURS,
    );
  });
}

test("does not see the island rumours in a Ritual", () => {
  assert.equal(findRumours(rumours, drawRitual(406)), null);
});
