/**
 * Says which item a picture is, comparing it with those of the game.
 * Adapted from poe2-ritual-checker and poe2pricer (MIT), see
 * main/data/NOTICE.md.
 */
import type { Pixels } from "../expedition/pixels.ts";
import { decode, readData } from "./data.ts";
import { shrink, type Area } from "./ground.ts";

interface ItemsData {
  items: Array<
    [name: string, kind: string, width: number, height: number, picture: number]
  >;
  /** Colours over black and opacity, `COLUMNS` x `ROWS` */
  pictures: string[];
  /** The same, but as they were on the screen of a player, without opacity */
  real: Array<
    [name: string, kind: string, width: number, height: number, rgb: string]
  >;
}

const COLUMNS = 24;
const ROWS = 48;
const SIZE = COLUMNS * ROWS;

const MIN_OPACITY = 80;
const MIN_SCORE = 0.45;
const MIN_LEAD = 0.03;
/** Enough even for an item without its colours */
const CLEAR_LEAD = 0.15;
/** Something covered in part is like several things, so it needs more lead. */
const GOOD_SCORE = 0.65;
const MIN_LOW_LEAD = 0.1;
/** Small items together look a bit like a large one. */
const MIN_LARGE_SCORE = 0.6;
const MIN_LARGE_LEAD = 0.1;
/** Compared with every pixel, after a first search with a part of them */
const FINALISTS = 40;
const MIN_REAL = 0.82;
const MIN_REAL_LEAD = 0.04;

/** For the items without colour, which are compared only by their shape */
const MIN_KEPT_SCORE = 0.7;
/** The ones that are this close to the best can be it too. */
const KEPT_TIE = 0.15;
/** For what makes them different. The others can be it if they are this close. */
const MIN_DETAIL_SCORE = 0.3;
const DETAIL_TIE = 0.4;
/** The same sparks in another colour: in grey, they cannot be told apart. */
const SAME_DETAILS = 0.5;
/** With more than these, it does not help. */
const MAX_KEPT = 6;
/** Of its frame. The colour behind the items has more than 0.3. */
const MAX_KEPT_COLOUR = 0.18;

/** Size and shift: the game does not draw all of them in the same place. */
const VARIANTS: Record<string, Array<[number, number, number]>> = {
  omen: [
    [1, 0, 0],
    [0.96, -0.025, 0],
    [0.96, -0.025, -0.025],
    [0.78, 0, 0],
  ],
  currency: [
    [1, 0, 0],
    [0.78, 0, 0],
  ],
  other: [[1, 0, 0]],
};

/** Small numbers, because there are thousands of references */
interface Look {
  grey: Uint8Array;
  edge: Uint16Array;
  /** Part of each colour, from 0 to 255, or 0 if it is too dark */
  colour: Uint8Array;
}

interface Reference extends Look {
  /** More than one if the game draws them with the same picture */
  names: string[];
  kind: string;
  mask: Uint8Array;
  isReal: boolean;
}

export interface ItemPictures {
  /** By size, in cells */
  sizes: Array<{ width: number; height: number; references: Reference[] }>;
}

export interface Match {
  names: string[];
  kind: string;
  score: number;
  lead: number;
}

export async function loadItems(dir: string): Promise<ItemPictures> {
  const { items, pictures, real } = await readData<ItemsData>(dir, "items");
  const groups = new Map<string, ItemsData["items"]>();
  for (const item of items) {
    const key = item.slice(2).join();
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const sizes = new Map<string, ItemPictures["sizes"][number]>();
  for (const group of groups.values()) {
    const [[name, kind, width, height, picture]] = group;
    const key = `${width}x${height}`;
    if (!sizes.has(key)) sizes.set(key, { width, height, references: [] });
    const isSmall = width === 1 && height === 1;
    const variants = name.startsWith("Omen ")
      ? VARIANTS.omen
      : kind === "currency" && isSmall
        ? VARIANTS.currency
        : VARIANTS.other;
    const rgba = decode(pictures[picture]);
    for (const [scale, dx, dy] of variants) {
      const { rgb, opacity } = transform(rgba, scale, dx, dy);
      const mask = Uint8Array.from(opacity, (value, i) =>
        value > MIN_OPACITY && isCompared(i, isSmall) ? value : 0,
      );
      sizes.get(key)!.references.push({
        names: group.map(([itemName]) => itemName),
        kind,
        mask,
        isReal: false,
        ...describe(rgb),
      });
    }
  }
  for (const [name, kind, width, height, rgb] of real) {
    const isSmall = width === 1 && height === 1;
    const group = [...groups.values()].find((all) =>
      all.some(([other]) => other === name),
    );
    sizes.get(`${width}x${height}`)?.references.push({
      names: group?.map(([itemName]) => itemName) ?? [name],
      kind,
      mask: Uint8Array.from({ length: SIZE }, (_, i) => {
        const y = Math.floor(i / COLUMNS);
        return isCompared(i, isSmall) && y > 2 && y < 45 ? 255 : 0;
      }),
      isReal: true,
      ...describe(Float32Array.from(decode(rgb))),
    });
  }
  return { sizes: [...sizes.values()] };
}

/**
 * The game draws in grey the rewards that the player kept for later. Some of
 * them only differ in their colours, so there can be several: `null` if it is
 * not like any.
 */
export function findKept(
  pixels: Pixels,
  area: Area,
  { references }: ItemPictures["sizes"][number],
): string[] | null {
  const { grey } = describe(shrink(pixels, area, COLUMNS, ROWS));
  const matches = rank(
    references
      .filter(({ isReal }) => !isReal)
      .map((reference) => ({
        reference,
        score: correlate(grey, reference.grey, KEPT_MASK),
      })),
  );
  const [best] = matches;
  if (!best || best.score < MIN_KEPT_SCORE) return null;
  const alike = matches.filter(({ score }) => score > best.score - KEPT_TIE);
  const names = compareDetails(
    grey,
    references.filter(
      (reference) =>
        !reference.isReal &&
        alike.some((match) => match.names[0] === reference.names[0]),
    ),
  );
  return names.length > MAX_KEPT ? null : names;
}

/**
 * Some omens are the same thing with other sparks. Without what all of them
 * share, only the sparks are left to compare.
 */
function compareDetails(grey: Uint8Array, references: Reference[]): string[] {
  const byName = new Map<string, Reference[]>();
  for (const reference of references) {
    const [name] = reference.names;
    byName.set(name, [...(byName.get(name) ?? []), reference]);
  }
  const groups = [...byName.values()];
  const all = groups.flatMap(([{ names }]) => names);
  if (groups.length < 2) return all;
  const places = [...KEPT_MASK.keys()].filter((i) => KEPT_MASK[i]);
  let best = { score: -1, rest: [0], details: [[0]] };
  // Each of the places where the game can draw them
  for (let i = 0; i < Math.min(...groups.map((one) => one.length)); i++) {
    const pictures = groups.map((one) => places.map((at) => one[i].grey[at]));
    const shared = places.map(
      (_, at) =>
        pictures.reduce((sum, picture) => sum + picture[at], 0) /
        pictures.length,
    );
    const look = places.map((at) => grey[at]);
    const { score, rest } = compareLists(look, shared);
    if (score <= best.score) continue;
    const details = pictures.map((picture) =>
      picture.map((value, at) => value - shared[at]),
    );
    best = { score, rest, details };
  }
  const scores = best.details.map(
    (detail) => compareLists(best.rest, detail).score,
  );
  const highest = Math.max(...scores);
  if (highest < MIN_DETAIL_SCORE) return all;
  const winner = best.details[scores.indexOf(highest)];
  return groups
    .filter(
      (_, i) =>
        scores[i] > highest - DETAIL_TIE ||
        compareLists(best.details[i], winner).score > SAME_DETAILS,
    )
    .flatMap(([{ names }]) => names);
}

/** How alike they are, and what the second one does not explain of the first */
function compareLists(a: number[], b: number[]) {
  const mean = (list: number[]) =>
    list.reduce((sum, value) => sum + value, 0) / list.length;
  const [middleA, middleB] = [mean(a), mean(b)];
  let [aa, bb, ab] = [0, 0, 0];
  a.forEach((value, i) => {
    const [x, y] = [value - middleA, b[i] - middleB];
    aa += x * x;
    bb += y * y;
    ab += x * y;
  });
  const slope = bb > 0 ? ab / bb : 0;
  return {
    score: aa * bb > 0 ? ab / Math.sqrt(aa * bb) : 0,
    rest: a.map((value, i) => value - middleA - slope * (b[i] - middleB)),
  };
}

/**
 * They have a frame without colour, inside of the edge of the cell. The picture
 * can reach one of the sides, so three of them are enough.
 */
export function isKept(pixels: Pixels, { x, y, width, height }: Area) {
  const right = width - 1;
  const bottom = height - 1;
  // From the edge, without the corners, the number and the mark
  const sides: Array<(depth: number, i: number) => [number, number]> = [
    (depth, i) => [i, depth],
    (depth, i) => [depth, i],
    (depth, i) => [right - depth, right - i],
    (depth, i) => [bottom - i, bottom - depth],
  ];
  const framed = sides.filter((place) => {
    const isGrey = (depth: number) => {
      const colour: number[] = [];
      for (let i = Math.round(width * 0.37); i < width * 0.86; i++) {
        const [dx, dy] = place(depth, i);
        const at = ((y + dy) * pixels.width + x + dx) * 3;
        const rgb = pixels.rgb.subarray(at, at + 3);
        const most = Math.max(...rgb);
        colour.push((most - Math.min(...rgb)) / Math.max(1, most));
      }
      return middle(colour) < MAX_KEPT_COLOUR;
    };
    // The grid can be a pixel away from its place.
    return [1, 2, 3, 4].some((depth) => isGrey(depth) && isGrey(depth + 1));
  });
  return framed.length >= 3;
}

const middle = (values: number[]) =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Without the light frame, the number and the mark that they have */
const KEPT_MASK = Uint8Array.from({ length: SIZE }, (_, i) => {
  const x = i % COLUMNS;
  const y = Math.floor(i / COLUMNS);
  if (x < 3 || x > 20 || y < 5 || y > 42) return 0;
  return (x < 8 && y < 15) || (x > 14 && y > 28) ? 0 : 255;
});

/** Without the frame, the number of the stack and the mark of a kept item */
function isCompared(i: number, isSmall: boolean) {
  const x = i % COLUMNS;
  const y = Math.floor(i / COLUMNS);
  if (x < 2 || x > 21 || y < 2 || y > 45) return false;
  return !(isSmall && ((x < 8 && y < 15) || (x > 15 && y > 31)));
}

function transform(rgba: Uint8Array, scale: number, dx: number, dy: number) {
  const rgb = new Float32Array(SIZE * 3);
  const opacity = new Float32Array(SIZE);
  const left = COLUMNS * ((1 - scale) / 2 + dx);
  const top = ROWS * ((1 - scale) / 2 + dy);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLUMNS; x++) {
      const fx = (x - left) / scale;
      const fy = (y - top) / scale;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const to = y * COLUMNS + x;
      for (const [px, py, weight] of [
        [x0, y0, (1 - fx + x0) * (1 - fy + y0)],
        [x0 + 1, y0, (fx - x0) * (1 - fy + y0)],
        [x0, y0 + 1, (1 - fx + x0) * (fy - y0)],
        [x0 + 1, y0 + 1, (fx - x0) * (fy - y0)],
      ]) {
        if (px < 0 || py < 0 || px >= COLUMNS || py >= ROWS) continue;
        const from = (py * COLUMNS + px) * 4;
        for (let c = 0; c < 3; c++) rgb[to * 3 + c] += rgba[from + c] * weight;
        opacity[to] += rgba[from + 3] * weight;
      }
    }
  }
  return { rgb, opacity };
}

function describe(rgb: Float32Array): Look {
  const grey = new Uint8Array(SIZE);
  const colour = new Uint8Array(SIZE * 3);
  for (let i = 0; i < SIZE; i++) {
    const [r, g, b] = rgb.subarray(i * 3, i * 3 + 3);
    grey[i] = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
    const sum = r + g + b;
    if (sum < 100) continue;
    colour.set(
      [r, g, b].map((value) => Math.round((value / sum) * 255)),
      i * 3,
    );
  }
  const edge = new Uint16Array(SIZE);
  const at = (x: number, y: number) =>
    grey[
      Math.abs(y >= ROWS ? 2 * ROWS - 2 - y : y) * COLUMNS +
        Math.abs(x >= COLUMNS ? 2 * COLUMNS - 2 - x : x)
    ];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLUMNS; x++) {
      const across =
        at(x + 1, y - 1) -
        at(x - 1, y - 1) +
        2 * (at(x + 1, y) - at(x - 1, y)) +
        at(x + 1, y + 1) -
        at(x - 1, y + 1);
      const down =
        at(x - 1, y + 1) -
        at(x - 1, y - 1) +
        2 * (at(x, y + 1) - at(x, y - 1)) +
        at(x + 1, y + 1) -
        at(x + 1, y - 1);
      edge[y * COLUMNS + x] = Math.abs(across) + Math.abs(down);
    }
  }
  return { grey, edge, colour };
}

/** From -1 to 1, with one of every `step` pixels */
function correlate(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  mask: Uint8Array,
  step = 1,
) {
  let [n, sa, sb, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < SIZE; i += step) {
    if (!mask[i]) continue;
    const m = mask[i] / 255;
    n += m;
    sa += a[i] * m;
    sb += b[i] * m;
    aa += a[i] * a[i] * m;
    bb += b[i] * b[i] * m;
    ab += a[i] * b[i] * m;
  }
  if (n < 8) return -1;
  const variance = (aa - (sa * sa) / n) * (bb - (sb * sb) / n);
  return (ab - (sa * sb) / n) / Math.sqrt(Math.max(1, variance));
}

/** For items with the same shape and another colour */
function colourPenalty(a: Uint8Array, b: Uint8Array, mask: Uint8Array) {
  let [distance, n, saturation] = [0, 0, 0];
  for (let i = 0; i < SIZE; i++) {
    const [r, g, bl] = [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
    if (!mask[i] || r + g + bl < 128) continue;
    const [r2, g2, bl2] = [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]];
    if (r2 + g2 + bl2 < 128) continue;
    saturation += Math.max(r, g, bl) - Math.min(r, g, bl);
    distance += Math.abs(r - r2) + Math.abs(g - g2) + Math.abs(bl - bl2);
    n++;
  }
  return n > 12 && saturation / n > 0.1 * 255 ? (0.45 * distance) / n / 255 : 0;
}

function compare(look: Look, reference: Reference) {
  const { grey, edge, colour, mask } = reference;
  return (
    0.7 * correlate(look.grey, grey, mask) +
    0.3 * correlate(look.edge, edge, mask) -
    colourPenalty(look.colour, colour, mask)
  );
}

/** The item of this size that the picture is most like */
export function findItem(
  pixels: Pixels,
  area: Area,
  { width, height, references }: ItemPictures["sizes"][number],
): Match | null {
  const look = describe(shrink(pixels, area, COLUMNS, ROWS));
  const finalists = references
    .map((reference) => ({
      reference,
      score: correlate(look.grey, reference.grey, reference.mask, 5),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, FINALISTS);
  const scores = finalists.map(({ reference }) => ({
    reference,
    score: compare(look, reference),
  }));
  // A real picture has the frame too, so all of them are a bit alike.
  const real = rank(scores.filter(({ reference }) => reference.isReal));
  const hasReal =
    real.length > 0 &&
    real[0].score >= MIN_REAL &&
    real[0].lead >= MIN_REAL_LEAD;
  const [first] = rank(
    scores.filter(({ reference }) => hasReal || !reference.isReal),
  );
  if (!first) return null;
  const isLarge = width * height > 1;
  if (
    isLarge &&
    (first.score < MIN_LARGE_SCORE || first.lead < MIN_LARGE_LEAD)
  ) {
    return null;
  }
  return first;
}

/** One for each picture, from the most alike */
function rank(scores: Array<{ reference: Reference; score: number }>) {
  const best = new Map<string, Match>();
  for (const { reference, score } of scores) {
    const { names, kind } = reference;
    if (score > (best.get(names[0])?.score ?? 0)) {
      best.set(names[0], { names, kind, score, lead: 0 });
    }
  }
  const matches = [...best.values()].sort((a, b) => b.score - a.score);
  matches.forEach((match, i) => {
    match.lead = match.score - (matches[i + 1]?.score ?? 0);
  });
  return matches;
}

export const isClear = (match: Match) =>
  isSure(match) && match.lead >= CLEAR_LEAD;

export const isSure = ({ score, lead }: Match) =>
  score >= MIN_SCORE && lead >= (score < GOOD_SCORE ? MIN_LOW_LEAD : MIN_LEAD);
