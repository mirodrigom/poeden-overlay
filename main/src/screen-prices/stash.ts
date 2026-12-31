/**
 * Reads the special tabs of the stash. Each item has its own slot there, so
 * where it is says what it is. It only looks at pixels.
 * Adapted from poe2pricer (MIT), see main/data/NOTICE.md.
 */
import type { StashOnScreen } from "../../../ipc/types.ts";
import type { Pixels } from "../expedition/pixels.ts";
import {
  prepareGlyphs,
  readCounts,
  type DigitData,
  type Glyphs,
} from "./counts.ts";
import { decode, readData } from "./data.ts";
import { findItem, isSure, type ItemPictures } from "./items.ts";
import type { Anchor } from "./ritual.ts";
import { isInPicture, isItemGround, shrink, type Area } from "./ground.ts";

type Rect = [x: number, y: number, width: number, height: number];

interface WindowsData {
  /** Where the pictures of the tabs were taken */
  area: Rect;
  /** Part of the Ritual window */
  ritual: Omit<Anchor, "rgb"> & { rgb: string };
  digits: DigitData;
  marks: DigitData;
  tabs: Array<{
    kind: string;
    /** Grey, a quarter of the size */
    picture: string;
    /** Parts that change */
    masks: Rect[];
    /** Of the tabs inside of the tab */
    buttons: { active: Rect; others: Rect[] } | null;
    slots: Array<
      [
        /** Centre */
        x: number,
        y: number,
        width: number,
        height: number,
        name: string | null,
        /** The slot is drawn only with an item. */
        isHidden: 0 | 1,
      ]
    >;
  }>;
}

interface Tile {
  /** Which slot it is, for those of the slots */
  slot?: number;
  at: number[];
  values: Float32Array;
}

interface Tab {
  kind: string;
  buttons: WindowsData["tabs"][number]["buttons"];
  slots: WindowsData["tabs"][number]["slots"];
  /** Without the slots, which can have anything */
  tiles: Tile[];
  /** With them, for the tabs that only differ in their slots */
  fullTiles: Tile[];
  /** One for each slot with a fixed item, for tabs with another background */
  slotTiles: Tile[];
}

export interface Windows {
  ritual: Anchor;
  area: Rect;
  glyphs: Glyphs;
  tabs: Tab[];
}

interface OpenTab {
  tab: Tab;
  /** How far it is from where the pictures were taken */
  dx: number;
  dy: number;
  /** The slots where neither the item nor its drawing can be seen */
  unseen: Set<number>;
}

const SHRINK = 4;
const TILES_ACROSS = 5;
const MIN_TILE_PIXELS = 30;
/** A tooltip can cover the rest. */
const BEST_TILES = 0.4;
const MIN_SCORE = 0.75;
const MIN_FULL_SCORE = 0.6;
const SLOT_MARGIN = 12;
/**
 * Something else is over the slot. An empty one has more than 0.8, and one with
 * its item more than 0.55.
 */
const MAX_UNSEEN_SCORE = 0.3;
/** What the game shows over the tab covers several slots. */
const MIN_COVERED = 3;
/** Without the frame, which is the same in all of the tabs */
const DRAWING_INSET = 6;
const MIN_SLOT_SCORE = 0.6;
const MIN_SLOT_LEAD = 0.15;

/** Inside of a folder, the tab is lower. */
const FOLDER_DROP = 47;
/** With a controller, the tab is in another place. */
const CONTROLLER = { x: 298, y: 55 };
const USUAL_WIDTH = 2560;
/** The game leaves black bars at the sides of a wider screen. */
const WIDEST = 3456;

const MIN_GLOW_LEAD = 25;
const MIN_LIT_GLOW = 70;

const SLOT_INSET = 5;
const RING = 6;
const MIN_GROUND = 0.05;
const MIN_BRIGHT = 122;
/** With this much colour there is an item, even if it is a dark one. */
const CLEAR_GROUND = 0.25;

export async function loadWindows(dir: string): Promise<Windows> {
  const { area, digits, marks, ritual, tabs } = await readData<WindowsData>(
    dir,
    "windows",
  );
  const width = area[2] / SHRINK;
  return {
    area,
    ritual: { ...ritual, rgb: decode(ritual.rgb) },
    glyphs: prepareGlyphs(digits, marks),
    tabs: tabs.map(({ kind, picture, masks, buttons, slots }) => {
      const values = highPass(Float32Array.from(decode(picture)), width);
      const hidden = [
        ...masks,
        ...slots.map(
          ([x, y, w, h]): Rect => [
            x - w / 2 - SLOT_MARGIN,
            y - h / 2 - SLOT_MARGIN,
            w + SLOT_MARGIN * 2,
            h + SLOT_MARGIN * 2,
          ],
        ),
      ];
      const isBackground = (px: number, py: number) => {
        const x = area[0] + (px + 0.5) * SHRINK;
        const y = area[1] + (py + 0.5) * SHRINK;
        return !hidden.some(
          ([left, top, w, h]) =>
            x >= left && x < left + w && y >= top && y < top + h,
        );
      };
      return {
        kind,
        buttons,
        slots,
        tiles: cutTiles(values, width, isBackground),
        fullTiles: cutTiles(values, width, () => true),
        slotTiles: cutSlots(values, area, slots),
      };
    }),
  };
}

export function readStash(
  { glyphs }: Windows,
  pictures: ItemPictures,
  pixels: Pixels,
  { tab, dx, dy, unseen }: OpenTab,
): StashOnScreen {
  const used = tab.slots
    .map(([x, y, width, height, name, isHidden], slot) => ({
      slot,
      name,
      isHidden,
      area: {
        x: Math.round(x) + dx - width / 2,
        y: Math.round(y) + dy - height / 2,
        width,
        height,
      },
    }))
    .filter(
      ({ area, isHidden }) =>
        isInPicture(pixels, area) && hasItem(pixels, area, !isHidden),
    );
  const counts = readCounts(
    pixels,
    glyphs,
    used.map(({ area }) => area),
  );
  // The text of a tooltip can have the colour that there is behind an item, but
  // it has no number in the place of the one of the stack.
  const seen = used
    .map((item, i) => ({ ...item, count: counts[i].count }))
    .filter(({ slot, count }) => (count ?? 0) > 1 || !unseen.has(slot));
  const covered = [...unseen].filter(
    (slot) => !seen.some((item) => item.slot === slot),
  );
  return {
    tab: tab.kind,
    isPartlyHidden: covered.length >= MIN_COVERED,
    items: seen.map(({ name, area, count }) => ({
      name: name ?? findName(pictures, pixels, area),
      count,
      box: {
        x: area.x / pixels.width,
        y: area.y / pixels.height,
        width: area.width / pixels.width,
        height: area.height / pixels.height,
      },
    })),
  };
}

/** All of the tab, in parts of the picture */
export function tabBox(
  { area: [x, y, width, height] }: Windows,
  pixels: Pixels,
  { dx, dy }: OpenTab,
) {
  return {
    x: (x + dx) / pixels.width,
    y: (y + dy) / pixels.height,
    width: width / pixels.width,
    height: height / pixels.height,
  };
}

/** Some slots can have any item. */
function findName({ sizes }: ItemPictures, pixels: Pixels, slot: Area) {
  const size = sizes.find(({ width, height }) => width === 1 && height === 1);
  if (!size || slot.width !== slot.height) return null;
  const match = findItem(pixels, slot, size);
  return match && isSure(match) && match.names.length === 1
    ? match.names[0]
    : null;
}

/** `null` if there is no special tab open. */
export function findTab(
  { area, tabs }: Windows,
  pixels: Pixels,
): OpenTab | null {
  const bars = Math.max(0, (pixels.width - WIDEST) / 2);
  const wider = pixels.width - bars * 2 - USUAL_WIDTH;
  const places = [
    [0, 0],
    [0, FOLDER_DROP],
    [CONTROLLER.x + (wider >= 0 ? wider / 2 : 5), CONTROLLER.y],
  ].map(([x, y]) => [Math.round(x + bars), y]);

  type Candidate = Omit<OpenTab, "unseen"> & {
    score: number;
    values: Float32Array;
  };
  let best: Candidate | null = null;
  const bySlots: Candidate[] = [];
  for (const [dx, dy] of places) {
    const there = {
      x: area[0] + dx,
      y: area[1] + dy,
      width: area[2],
      height: area[3],
    };
    if (!isInPicture(pixels, there)) continue;
    const columns = area[2] / SHRINK;
    const rows = Math.floor(area[3] / SHRINK);
    const rgb = shrink(pixels, there, columns, rows);
    const grey = new Float32Array(columns * rows);
    for (let i = 0; i < grey.length; i++) grey[i] = greyOf(rgb, i);
    const values = highPass(grey, columns);

    for (const tab of tabs) {
      bySlots.push({
        tab,
        dx,
        dy,
        values,
        score: compare(values, tab.slotTiles),
      });
      let score = compare(values, tab.tiles);
      if (score < MIN_SCORE) continue;
      if (tab.buttons) {
        const active = glow(pixels, tab.buttons.active, dx, dy);
        const other = Math.max(
          ...tab.buttons.others.map((button) => glow(pixels, button, dx, dy)),
        );
        if (active - other < MIN_GLOW_LEAD) {
          if (Math.max(active, other) >= MIN_LIT_GLOW) continue;
          // Something covers the buttons, so the slots have to say it.
          score = compare(values, tab.fullTiles);
          if (score < MIN_FULL_SCORE) continue;
        }
      }
      if (score > (best?.score ?? 0)) best = { tab, dx, dy, score, values };
    }
  }
  const open = ({ tab, dx, dy, values }: Candidate): OpenTab => {
    const unseen = tab.slotTiles
      .filter((tile) => compare(values, [tile]) < MAX_UNSEEN_SCORE)
      .map(({ slot }) => slot!);
    return { tab, dx, dy, unseen: new Set(unseen) };
  };
  if (best) return open(best);
  // The player can choose another background for the stash.
  const [first, second] = bySlots.sort((a, b) => b.score - a.score);
  return first &&
    first.score >= MIN_SLOT_SCORE &&
    first.score - second.score >= MIN_SLOT_LEAD
    ? open(first)
    : null;
}

const greyOf = (rgb: Float32Array, i: number) =>
  0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];

/** Leaves the details, whatever the light around them is */
function highPass(values: Float32Array, width: number) {
  const height = values.length / width;
  const reach = 6;
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) =>
    Math.exp(-((i - reach) ** 2) / 8),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const mirror = (at: number, size: number) =>
    at < 0 ? -at : at >= size ? 2 * size - 2 - at : at;
  const blur = (from: Float32Array, isAcross: boolean) => {
    const to = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let d = -reach; d <= reach; d++) {
          const at = isAcross
            ? y * width + mirror(x + d, width)
            : mirror(y + d, height) * width + x;
          sum += from[at] * weights[d + reach];
        }
        to[y * width + x] = sum / total;
      }
    }
    return to;
  };
  const blurred = blur(blur(values, true), false);
  return values.map((value, i) => value - blurred[i]);
}

function cutTiles(
  values: Float32Array,
  width: number,
  isUsed: (x: number, y: number) => boolean,
) {
  const height = values.length / width;
  const tiles: Tile[] = [];
  const edge = (i: number, size: number) =>
    Math.floor((i * size) / TILES_ACROSS);
  for (let row = 0; row < TILES_ACROSS; row++) {
    for (let column = 0; column < TILES_ACROSS; column++) {
      const at: number[] = [];
      for (let y = edge(row, height); y < edge(row + 1, height); y++) {
        for (let x = edge(column, width); x < edge(column + 1, width); x++) {
          if (isUsed(x, y)) at.push(y * width + x);
        }
      }
      if (at.length < MIN_TILE_PIXELS) continue;
      tiles.push({ at, values: Float32Array.from(at, (i) => values[i]) });
    }
  }
  return tiles;
}

/** The drawing of each slot. It is there even without the item. */
function cutSlots(values: Float32Array, area: Rect, slots: Tab["slots"]) {
  const width = area[2] / SHRINK;
  const rows = values.length / width;
  const part = (from: number, size: number) =>
    [from + DRAWING_INSET, from + size - DRAWING_INSET].map((at) =>
      Math.round(at / SHRINK),
    );
  return slots.flatMap(([x, y, w, h, name, isHidden], slot): Tile[] => {
    if (name === null || isHidden) return [];
    const [left, right] = part(x - w / 2 - area[0], w);
    const [top, bottom] = part(y - h / 2 - area[1], h);
    const at: number[] = [];
    for (let py = Math.max(0, top); py < Math.min(rows, bottom); py++) {
      for (let px = left; px < right; px++) at.push(py * width + px);
    }
    return at.length < MIN_TILE_PIXELS
      ? []
      : [{ slot, at, values: Float32Array.from(at, (i) => values[i]) }];
  });
}

/** Average of the tiles that are most alike, from -1 to 1 */
function compare(values: Float32Array, tiles: Tile[]) {
  const scores = tiles
    .map((tile) => {
      let [a, b, aa, bb, ab] = [0, 0, 0, 0, 0];
      const n = tile.at.length;
      for (let i = 0; i < n; i++) {
        const p = values[tile.at[i]];
        const t = tile.values[i];
        a += p;
        b += t;
        aa += p * p;
        bb += t * t;
        ab += p * t;
      }
      const variance = (aa - (a * a) / n) * (bb - (b * b) / n);
      return variance > 0 ? (ab - (a * b) / n) / Math.sqrt(variance) : 0;
    })
    .sort((a, b) => b - a);
  const best = scores.slice(0, Math.ceil(scores.length * BEST_TILES));
  return best.reduce((sum, score) => sum + score, 0) / best.length;
}

/** The orange light under the button of the open tab */
function glow(
  pixels: Pixels,
  [x, y, width, height]: Rect,
  dx: number,
  dy: number,
) {
  const area = { x: x + dx, y: y + dy, width, height };
  if (!isInPicture(pixels, area)) return 0;
  const [r, , b] = shrink(pixels, area, 1, 1);
  return r - b;
}

/** An empty slot has the drawing of its item, in grey over black. */
function hasItem(pixels: Pixels, slot: Area, canBeRed: boolean) {
  const left = slot.x + SLOT_INSET;
  const top = slot.y + SLOT_INSET;
  const width = slot.width - SLOT_INSET * 2;
  const height = slot.height - SLOT_INSET * 2;
  let inRing = 0;
  let ground = 0;
  const bright: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at =
        (Math.floor(top + y) * pixels.width + Math.floor(left + x)) * 3;
      const r = pixels.rgb[at];
      const g = pixels.rgb[at + 1];
      const b = pixels.rgb[at + 2];
      bright.push(Math.max(r, g, b));
      const isInside =
        x >= RING && x < width - RING && y >= RING && y < height - RING;
      if (isInside) continue;
      inRing++;
      if (isItemGround(r, g, b) && (canBeRed || r < Math.max(g, b))) ground++;
    }
  }
  bright.sort((a, b) => b - a);
  const part = ground / inRing;
  return (
    part >= CLEAR_GROUND ||
    (part >= MIN_GROUND && bright[Math.floor(bright.length / 20)] >= MIN_BRIGHT)
  );
}
