/** Reads the number of a stack, at the top left of its slot. */
import type { Pixels } from "../expedition/pixels.ts";
import { decode } from "./data.ts";
import type { Area } from "./ground.ts";

export interface DigitData {
  /** How many times larger than on the screen */
  scale: number;
  height: number;
  /** Empty columns before each digit */
  left: number;
  glyphs: Array<{ width: number; advance: number; alpha: string }>;
}

/** The digit and its outline. Flat lists, as they are compared many times. */
interface Shape {
  /** From where the digit starts */
  xs: Int32Array;
  ys: Int32Array;
  light: Float64Array;
  /** Of all the light */
  sum: number;
  spread: number;
  /** The first and the last column and row */
  box: { left: number; right: number; top: number; bottom: number };
}

/** `shapes` has one for each part of a pixel: first down, and then across. */
interface Glyph {
  advance: number;
  shapes: Shape[][];
}

export interface Glyphs {
  /** For each of the sizes */
  digits: Glyph[][];
  /** "II" and "III", in each of the sizes */
  marks: Glyph[];
}

/**
 * The game rounds the size of the text, so it is not the same part of the
 * screen in all of them: at 2160 the numbers are smaller than at 1440.
 */
const SIZES = [1, 0.96, 0.92];

/** Where the first digit starts, from the corner of the slot */
const START_X = [1, 8];
const START_Y = [-5, 0];
const MAX_DIGITS = 5;
/** The text can start between two rows of pixels. */
const ROW_PARTS = 2;
/** The black line around each digit. Farther there can be a bright picture. */
const OUTLINE = 1.25;
const MIN_SCORE = 0.65;
/** Something that could be one more digit */
const MAYBE_SCORE = 0.55;
/** How far from its place a digit can be */
const DRIFT = 1;
/** The same, to know if there is one more digit */
const WIDE_DRIFT = 2;
/** Between the digit and its outline, from 0 to 255 */
const MIN_CONTRAST = 25;
/** In a dark picture, the last digits can have less. */
const MAYBE_CONTRAST = 12;

export function prepareGlyphs(digits: DigitData, marks: DigitData): Glyphs {
  return {
    digits: SIZES.map((size) => drawGlyphs(digits, size)),
    marks: SIZES.flatMap((size) => drawGlyphs(marks, size)),
  };
}

function drawGlyphs(
  { scale, height, left, glyphs }: DigitData,
  size: number,
): Glyph[] {
  return glyphs.map(({ width, advance, alpha }) => {
    const values = decode(alpha);
    const at = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height
        ? values[y * width + x] / 255
        : 0;
    const draw = (drop: number, phase: number): Shape => {
      const light = new Map<string, [number, number, number]>();
      const columns = Math.ceil((width - left) / scale) + 1;
      for (let y = -2; y < height / scale + 2; y++) {
        for (let x = -3; x < columns + 2; x++) {
          let sum = 0;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              sum += at(
                Math.floor((x * scale + sx - phase + 0.5) / size) + left,
                Math.floor(((y - drop) * scale + sy + 0.5) / size),
              );
            }
          }
          light.set(`${x},${y}`, [x, y, sum / scale ** 2]);
        }
      }
      const isNear = (x: number, y: number) => {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dx * dx + dy * dy > OUTLINE ** 2 + 0.01) continue;
            if ((light.get(`${x + dx},${y + dy}`)?.[2] ?? 0) > 0.5) {
              return true;
            }
          }
        }
        return false;
      };
      return toShape([...light.values()].filter(([x, y]) => isNear(x, y)));
    };
    const shapes = Array.from({ length: ROW_PARTS }, (_, row) =>
      Array.from({ length: scale }, (_, phase) => draw(row / ROW_PARTS, phase)),
    );
    return { advance: (advance / scale) * size, shapes };
  });
}

function toShape(points: Array<[x: number, y: number, light: number]>): Shape {
  const xs = Int32Array.from(points, ([x]) => x);
  const ys = Int32Array.from(points, ([, y]) => y);
  const light = Float64Array.from(points, ([, , value]) => value);
  const sum = light.reduce((all, value) => all + value, 0);
  const squares = light.reduce((all, value) => all + value * value, 0);
  return {
    xs,
    ys,
    light,
    sum,
    spread: squares - (sum * sum) / points.length,
    box: {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    },
  };
}

/**
 * The number of each slot. All of them have the same size, the one that fits the most.
 */
export function readCounts(
  pixels: Pixels,
  { digits }: Glyphs,
  slots: readonly Area[],
): Reading[] {
  const total = (list: Reading[]) =>
    list.reduce((sum, { total }) => sum + total, 0);
  return digits
    .map((list) => slots.map((slot) => readCount(pixels, list, slot)))
    .reduce((best, one) => (total(one) > total(best) ? one : best));
}

export interface Reading {
  /** `null` if it cannot be read with certainty */
  count: number | null;
  /** How well its digits fit. 0 if there is no number */
  total: number;
}

function readCount(pixels: Pixels, digits: Glyph[], slot: Area): Reading {
  let best = { text: "", total: 0, isCut: false };
  for (let dy = START_Y[0]; dy <= START_Y[1]; dy += 1 / ROW_PARTS) {
    const y = slot.y + dy;
    const first = findDigit(
      pixels,
      digits,
      slot.x + START_X[0],
      START_X[1] - START_X[0],
      y,
    );
    let text = "";
    let total = 0;
    let next = first;
    let end = 0;
    while (next.score >= MIN_SCORE && text.length < MAX_DIGITS) {
      text += String(next.digit);
      total += next.score;
      end = next.x + digits[next.digit].advance;
      next = findDigit(pixels, digits, end - DRIFT, DRIFT * 2, y);
    }
    // Part of a number is not better than all of it.
    if (total > best.total) {
      const more = findDigit(
        pixels,
        digits,
        end - WIDE_DRIFT,
        WIDE_DRIFT * 2,
        y,
        MAYBE_CONTRAST,
      );
      best = { text, total, isCut: more.score >= MAYBE_SCORE };
    }
  }
  const { text, total, isCut } = best;
  const isRead = text !== "" && !isCut && text[0] !== "0";
  return { count: isRead ? Number(text) : null, total };
}

/** The better orbs have the same picture, with "II" or "III" at the bottom. */
export function nameWithTier(
  pixels: Pixels,
  { marks }: Glyphs,
  slot: Area,
  names: string[],
): string | null {
  if (names.length === 1) return names[0];
  const perfect = names.find((name) => name.startsWith("Perfect "));
  if (!perfect) return null;
  const base = perfect.slice("Perfect ".length);
  let best = { digit: -1, score: 0 };
  for (let y = 0.45; y < 0.7; y += 1 / slot.height) {
    const from = slot.x + slot.width * 0.5;
    const found = findDigit(
      pixels,
      marks,
      from,
      slot.width * 0.35,
      slot.y + slot.height * y,
    );
    if (found.score > best.score) best = found;
  }
  if (best.score < MIN_SCORE) return best.score < MAYBE_SCORE ? base : null;
  return best.digit % 2 === 0 ? `Greater ${base}` : perfect;
}

/** The digit that starts closest to what the picture has from `x` */
function findDigit(
  pixels: Pixels,
  list: Glyph[],
  x: number,
  space: number,
  y: number,
  minContrast = MIN_CONTRAST,
) {
  const best = { digit: 0, score: 0, x };
  const phases = list[0].shapes[0].length;
  const rows = Math.round(y * ROW_PARTS);
  const top = Math.floor(rows / ROW_PARTS);
  const row = rows - top * ROW_PARTS;
  for (let step = 0; step <= space * phases; step++) {
    const quarters = Math.round(x * phases) + step;
    const left = Math.floor(quarters / phases);
    const phase = quarters - left * phases;
    for (let digit = 0; digit < list.length; digit++) {
      const score = compare(
        pixels,
        list[digit].shapes[row][phase],
        left,
        top,
        minContrast,
      );
      if (score > best.score) {
        Object.assign(best, { digit, score, x: quarters / phases });
      }
    }
  }
  return best;
}

function compare(
  { rgb, width, height }: Pixels,
  { xs, ys, light, sum, spread, box }: Shape,
  left: number,
  top: number,
  minContrast: number,
) {
  if (left + box.left < 0 || left + box.right >= width) return 0;
  if (top + box.top < 0 || top + box.bottom >= height) return 0;
  let [a, aa, ab] = [0, 0, 0];
  const n = xs.length;
  for (let i = 0; i < n; i++) {
    const at = ((top + ys[i]) * width + left + xs[i]) * 3;
    // The numbers are grey. The pictures behind them can be as bright, but most
    // have a colour, and then one of the three is darker.
    let p = rgb[at];
    if (rgb[at + 1] < p) p = rgb[at + 1];
    if (rgb[at + 2] < p) p = rgb[at + 2];
    a += p;
    aa += p * p;
    ab += p * light[i];
  }
  const both = ab - (a * sum) / n;
  // How much lighter the digit is than its outline
  if (both / spread < minContrast) return 0;
  return both / Math.sqrt(spread * (aa - (a * a) / n));
}
