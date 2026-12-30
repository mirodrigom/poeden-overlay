/**
 * Reads the label of a monster that is imprisoned by essences: which ones it
 * has. It only looks at pixels, and the game has to be in English.
 */
import { SPECIAL, TIERED } from "../../../ipc/essences.ts";
import type { EssencesOnScreen } from "../../../ipc/types.ts";
import { SPACE_WIDTH, WORDS, WORD_HEIGHT } from "./essence-words.ts";
import type { Pixels } from "./pixels.ts";

/** Between the names of two essences */
const LINE_PITCH = 37;
/** The game shows 5, and the number of the others. */
const MAX_LINES = 6;
/** Space around the text that has to be empty */
const MARGIN = 6;
const TEXT_SURE = 0.62;
const TEXT_MARGIN = 0.04;
/** From the right edge of the name to the one of its icon */
const ICON_WIDTH = 38;

interface TextTemplate {
  text: string;
  width: number;
  /** With the margin at the sides */
  coverage: Float32Array;
}

/** Puts the words together, each pixel shared between the two it falls on */
function write(text: string): TextTemplate {
  const words = text.split(" ").map((word) => {
    const found = WORDS.find(([known]) => known === word);
    if (!found) throw new Error(`Without a picture: ${word}`);
    return found;
  });
  const length = words.reduce((sum, [, advance]) => sum + advance, 0);
  const width = Math.ceil(length + SPACE_WIDTH * (words.length - 1));
  const stride = width + MARGIN * 2;
  const coverage = new Float32Array(stride * WORD_HEIGHT);
  let left = MARGIN;
  for (const [, advance, wordWidth, data] of words) {
    const bytes = Buffer.from(data, "base64");
    const start = Math.floor(left);
    const part = left - start;
    bytes.forEach((value, i) => {
      const x = start + (i % wordWidth);
      const at = Math.floor(i / wordWidth) * stride + x;
      if (x < stride) coverage[at] += value * (1 - part);
      if (x + 1 < stride) coverage[at + 1] += value * part;
    });
    left += advance + SPACE_WIDTH;
  }
  return { text, width, coverage };
}

const NAMES = [
  ...["Lesser ", "", "Greater ", "Perfect "].flatMap((tier) =>
    TIERED.map((name) => `${tier}Essence of ${name}`),
  ),
  ...SPECIAL.map((name) => `Essence of ${name}`),
  "Bloodbound Essence",
].map(write);
const CORRUPTED = write("Corrupted");
const SHORTEST = Math.min(...NAMES.map(({ width }) => width));

type Tint = (r: number, g: number, b: number) => number;
/** How much of the colour of the text there is */
const violet: Tint = (r, g, b) => Math.max(0, b - (r + g) / 2);
const red: Tint = (r, g, b) => Math.max(0, r - (g + b) / 2);

/** From -1 to 1, if the text starts at this point */
function compare(
  { rgb, width, height }: Pixels,
  { width: length, coverage }: TextTemplate,
  tint: Tint,
  x: number,
  y: number,
) {
  const stride = length + MARGIN * 2;
  const left = x - MARGIN;
  if (left < 0 || y < 0 || left + stride > width) return -1;
  if (y + WORD_HEIGHT > height) return -1;
  let a = 0;
  let b = 0;
  let aa = 0;
  let bb = 0;
  let ab = 0;
  for (let row = 0; row < WORD_HEIGHT; row++) {
    let at = ((y + row) * width + left) * 3;
    for (let i = row * stride; i < (row + 1) * stride; i++, at += 3) {
      const t = coverage[i];
      const p = tint(rgb[at], rgb[at + 1], rgb[at + 2]);
      a += t;
      b += p;
      aa += t * t;
      bb += p * p;
      ab += t * p;
    }
  }
  const n = coverage.length;
  const variance = (aa - (a * a) / n) * (bb - (b * b) / n);
  return variance > 0 ? (ab - (a * b) / n) / Math.sqrt(variance) : 0;
}

interface Line {
  text: string;
  x: number;
  y: number;
  width: number;
}

/** The name that starts around this point */
function readName(pixels: Pixels, x: number, y: number, reach: number) {
  const search = (template: TextTemplate, step: number) => {
    const best = { template, x, y, score: 0 };
    for (let dy = -2; dy <= 2; dy += step) {
      for (let dx = -reach; dx <= reach; dx += step) {
        const score = compare(pixels, template, violet, x + dx, y + dy);
        if (score > best.score) {
          Object.assign(best, { score, x: x + dx, y: y + dy });
        }
      }
    }
    return best;
  };
  const byScore = (a: { score: number }, b: { score: number }) =>
    b.score - a.score;
  // First every second pixel, and then the ones that can be it
  const scores = NAMES.map((template) => search(template, 2))
    .sort(byScore)
    .slice(0, 8)
    .map(({ template }) => search(template, 1))
    .sort(byScore);
  const [first, second] = scores;
  const isSure =
    first.score >= TEXT_SURE && first.score - second.score >= TEXT_MARGIN;
  if (!isSure) return null;
  const { text, width } = first.template;
  return { text, width, x: first.x, y: first.y };
}

/** Counts the pixels with the colour of the names in any part of the screen */
function countViolet({ rgb, width, height }: Pixels) {
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 3;
      const b = rgb[at + 2];
      const isViolet =
        b > 45 &&
        violet(rgb[at], rgb[at + 1], b) > b * 0.3 &&
        Math.abs(rgb[at] - rgb[at + 1]) < b * 0.2;
      if (isViolet) row++;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  return (x: number, y: number, w: number, h: number) =>
    sums[(y + h) * stride + x + w] -
    sums[y * stride + x + w] -
    sums[(y + h) * stride + x] +
    sums[y * stride + x];
}

/** Places where a name can start: with nothing at its left, over or under it */
function findStarts(pixels: Pixels) {
  const count = countViolet(pixels);
  const starts: Array<{ x: number; y: number; amount: number }> = [];
  const { width, height } = pixels;
  // More than the space between two words
  const left = 24;
  for (let y = 4; y < height - WORD_HEIGHT - 4; y++) {
    for (let x = left; x < width - SHORTEST - 10; x++) {
      const amount = count(x, y, SHORTEST, WORD_HEIGHT - 2);
      if (amount < SHORTEST * 2.2 || amount > SHORTEST * 9) continue;
      if (!count(x, y, 3, WORD_HEIGHT - 2)) continue;
      const around =
        count(x - left, y, left, WORD_HEIGHT - 2) +
        count(x, y - 3, SHORTEST, 3) +
        count(x, y + WORD_HEIGHT - 2, SHORTEST, 3);
      if (around > SHORTEST * 0.06) continue;
      starts.push({ x, y, amount });
    }
  }
  // One for each place, the one with the most text inside
  starts.sort((a, b) => b.amount - a.amount);
  const kept: typeof starts = [];
  for (const start of starts) {
    const isNear = kept.some(
      ({ x, y }) => Math.abs(x - start.x) < 12 && Math.abs(y - start.y) < 12,
    );
    if (!isNear) kept.push(start);
    if (kept.length === 40) break;
  }
  return kept;
}

/** `null` if there is no label of them on the screen. */
export function readEssences(pixels: Pixels): EssencesOnScreen | null {
  const lines: Line[] = [];
  for (const { x, y } of findStarts(pixels)) {
    if (lines.some((line) => Math.abs(line.y - y) < WORD_HEIGHT / 2)) continue;
    const line = readName(pixels, x, y, 4);
    if (line) lines.push(line);
  }
  if (!lines.length) return null;
  lines.sort((a, b) => a.y - b.y);

  // Another monster can be on the screen, with its own label.
  const group = [lines[0]];
  const names: Array<string | null> = [lines[0].text];
  for (const line of lines.slice(1)) {
    const steps = (line.y - group[group.length - 1].y) / LINE_PITCH;
    const count = Math.round(steps);
    if (!count || Math.abs(steps - count) > 0.14) continue;
    if (names.length + count > MAX_LINES) break;
    // The ones between them were not recognized.
    for (let i = 1; i < count; i++) names.push(null);
    names.push(line.text);
    group.push(line);
  }
  const centre =
    group.reduce((sum, { x, width }) => sum + x + (width + ICON_WIDTH) / 2, 0) /
    group.length;
  const last = group[group.length - 1];
  return {
    names,
    isCorrupted: isCorrupted(pixels, centre, last.y),
    box: {
      x: centre / pixels.width,
      y: group[0].y / pixels.height,
      height: (last.y - group[0].y + WORD_HEIGHT) / pixels.height,
    },
  };
}

/** It says it under the last essence. */
function isCorrupted(pixels: Pixels, centre: number, y: number) {
  const x = Math.round(centre - CORRUPTED.width / 2);
  for (let dy = 25; dy < 65; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      if (compare(pixels, CORRUPTED, red, x + dx, y + dy) > TEXT_SURE) {
        return true;
      }
    }
  }
  return false;
}
