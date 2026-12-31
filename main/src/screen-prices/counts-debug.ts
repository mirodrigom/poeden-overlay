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

interface Shape {
  /** From where the digit starts */
  points: Array<[x: number, y: number, light: number]>;
}

/** `shapes` has one for each quarter of a pixel. */
interface Glyph {
  advance: number;
  shapes: Shape[];
}

export interface Glyphs {
  digits: Glyph[];
  /** "II" and "III" */
  marks: Glyph[];
}

/** Where the first digit starts, from the corner of the slot */
const START_X = [1, 8];
const START_Y = [-5, 0];
const MAX_DIGITS = 5;
/** The black line around each digit */
const OUTLINE = 1.5;
const MIN_SCORE = 0.7;
/** Something that could be one more digit */
const MAYBE_SCORE = 0.55;
/** How far from its place a digit can be */
const DRIFT = 1;
/** Between the digit and its outline, from 0 to 255 */
const MIN_CONTRAST = 70;

export function prepareGlyphs({ scale, height, left, glyphs }: DigitData) {
  return glyphs.map(({ width, advance, alpha }) => {
    const values = decode(alpha);
    const at = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height
        ? values[y * width + x] / 255
        : 0;
    const shapes = Array.from({ length: scale }, (_, phase) => {
      const light = new Map<string, [number, number, number]>();
      const columns = Math.ceil((width - left) / scale) + 1;
      for (let y = -2; y < height / scale + 2; y++) {
        for (let x = -3; x < columns + 2; x++) {
          let sum = 0;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              sum += at(x * scale + sx + left - phase, y * scale + sy);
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
      return {
        points: [...light.values()].filter(([x, y]) => isNear(x, y)),
      };
    });
    return { advance: advance / scale, shapes };
  });
}

/** `null` if it cannot be read with certainty */
export function readCount(
  pixels: Pixels,
  { digits }: Glyphs,
  slot: Area,
): number | null {
  let best = { text: "", total: 0, isCut: false };
  for (let dy = START_Y[0]; dy <= START_Y[1]; dy++) {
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
    while (next.score >= MIN_SCORE && text.length < MAX_DIGITS) {
      text += String(next.digit);
      total += next.score;
      const end = next.x + digits[next.digit].advance;
      next = findDigit(pixels, digits, end - DRIFT, DRIFT * 2, y);
    }
    // Part of a number is not better than all of it.
    if (total > best.total) {
      best = { text, total, isCut: next.score >= MAYBE_SCORE };
    }
  }
  if (!best.text || best.isCut || best.text[0] === "0") return null;
  return Number(best.text);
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
  return best.digit === 0 ? `Greater ${base}` : perfect;
}

/** The digit that starts closest to what the picture has from `x` */
export function findDigit(
  pixels: Pixels,
  list: Glyph[],
  x: number,
  space: number,
  y: number,
) {
  const best = { digit: 0, score: 0, x };
  const phases = list[0].shapes.length;
  const top = Math.round(y);
  for (let step = 0; step <= space * phases; step++) {
    const quarters = Math.round(x * phases) + step;
    const left = Math.floor(quarters / phases);
    const phase = quarters - left * phases;
    for (let digit = 0; digit < list.length; digit++) {
      const score = compare(pixels, list[digit].shapes[phase], left, top);
      if (score > best.score) {
        Object.assign(best, { digit, score, x: quarters / phases });
      }
    }
  }
  return best;
}

function compare(pixels: Pixels, { points }: Shape, left: number, top: number) {
  let [a, b, aa, bb, ab] = [0, 0, 0, 0, 0];
  for (const [x, y, light] of points) {
    if (!pixels.isInside(left + x, top + y, 0)) return 0;
    const p = pixels.light[(top + y) * pixels.width + left + x];
    a += p;
    b += light;
    aa += p * p;
    bb += light * light;
    ab += p * light;
  }
  const n = points.length;
  const spread = bb - (b * b) / n;
  const both = ab - (a * b) / n;
  // How much lighter the digit is than its outline
  if (both / spread < MIN_CONTRAST) return 0;
  return both / Math.sqrt(spread * (aa - (a * a) / n));
}
