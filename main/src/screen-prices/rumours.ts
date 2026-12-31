/**
 * Reads the rumours of the islands, on the "Uncharted Waters" panel of the
 * atlas. It only looks at pixels.
 * Adapted from poe2pricer (MIT), see main/data/NOTICE.md.
 */
import type { RumoursOnScreen } from "../../../ipc/types.ts";
import type { Pixels } from "../expedition/pixels.ts";
import { decode, readData } from "./data.ts";
import { isInPicture, type Area } from "./ground.ts";

interface PictureData {
  width: number;
  height: number;
  /** Grey */
  light: string;
}

interface RumoursData {
  /** The ends of the bar with the title */
  left: PictureData;
  right: PictureData;
  /** From one to the other */
  between: number;
  /** Each text, in some sizes. `ink` has one bit for each pixel. */
  lines: Array<{ text: string; width: number; height: number; ink: string }>;
}

interface Shape {
  width: number;
  height: number;
  ink: Uint8Array;
}

/** Some points of a picture. Their light has an average of 0 and a length of 1. */
interface Points {
  x: Int32Array;
  y: Int32Array;
  light: Float32Array;
}

export interface Rumours {
  between: number;
  /** In a half of the size, to look for them in all of the screen */
  coarse: [Points, Points];
  exact: [Points, Points];
  lines: Array<Shape & { text: string }>;
}

/** The left end of the bar */
interface Corner {
  x: number;
  y: number;
}

/** From the corner. It has the lines, without the frame. */
const ROWS = { x: 72, y: 164, width: 340, height: 150 };
const PANEL = { x: -8, y: -11, width: 500, height: 470 };

const CANDIDATES = 6;
const MIN_COARSE = 0.5;
/** The panel has more than 0.9, and the rest less than 0.5. */
const MIN_SCORE = 0.75;
/** Of the place where the right end has to be */
const SLACK = 3;

/** The ink has less than this part of the light of the paper. */
const INK = 0.5;
const LINE_GAP = 4;
const MIN_LINE = { width: 30, height: 12 };
const SHIFT = 2;
/** The right text shares more than 0.6 of the ink, and the others up to 0.31. */
const MIN_SHARED = 0.45;
const MIN_LEAD = 0.15;

export async function loadRumours(dir: string): Promise<Rumours> {
  const { left, right, between, lines } = await readData<RumoursData>(
    dir,
    "rumours",
  );
  return {
    between,
    coarse: [halfPoints(left), halfPoints(right)],
    exact: [allPoints(left), allPoints(right)],
    lines: lines.map(({ text, width, height, ink }) => {
      const bits = decode(ink);
      return {
        text,
        width,
        height,
        ink: Uint8Array.from(
          { length: width * height },
          (_, i) => (bits[i >> 3] >> (i & 7)) & 1,
        ),
      };
    }),
  };
}

function allPoints({ width, light }: PictureData): Points {
  return toPoints(decode(light), width, () => true);
}

function halfPoints({ width, height, light }: PictureData): Points {
  const half = halve(decode(light), width, height);
  // Less of them, because they are compared with every place of the screen
  return toPoints(half.light, half.width, (x, y) => (x + 2 * y) % 4 === 0);
}

function toPoints(
  light: ArrayLike<number>,
  width: number,
  isUsed: (x: number, y: number) => boolean,
): Points {
  const used = Array.from({ length: light.length }, (_, i) => i).filter((i) =>
    isUsed(i % width, Math.floor(i / width)),
  );
  const mean = used.reduce((sum, i) => sum + light[i], 0) / used.length;
  const length = Math.hypot(...used.map((i) => light[i] - mean));
  return {
    x: Int32Array.from(used, (i) => i % width),
    y: Int32Array.from(used, (i) => Math.floor(i / width)),
    light: Float32Array.from(used, (i) => (light[i] - mean) / length),
  };
}

function halve(light: ArrayLike<number>, width: number, height: number) {
  const columns = width >> 1;
  const rows = height >> 1;
  const half = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const at = (y * width + x) * 2;
      half[y * columns + x] =
        (light[at] +
          light[at + 1] +
          light[at + width] +
          light[at + width + 1]) /
        4;
    }
  }
  return { width: columns, height: rows, light: half };
}

/** `null` if the panel is not open. */
export function findRumours(rumours: Rumours, pixels: Pixels): Corner | null {
  const half = halve(pixels.light, pixels.width, pixels.height);
  const between = rumours.between / 2;
  const [left, right] = rumours.coarse;
  const [w, h] = [20, 23];
  const leftPlaces = placesOf(left, half.width);
  const rightPlaces = placesOf(right, half.width);
  let best: Array<Corner & { score: number }> = [];
  for (let y = 0; y + h <= half.height; y++) {
    for (let x = 0; x + between + w <= half.width; x++) {
      const from = y * half.width + x;
      const score = correlate(half.light, from, leftPlaces, left.light);
      if (score < MIN_COARSE) continue;
      const other = correlate(
        half.light,
        from + between,
        rightPlaces,
        right.light,
      );
      if (other < MIN_COARSE) continue;
      best.push({ x: x * 2, y: y * 2, score: Math.min(score, other) });
    }
  }
  best = best.sort((a, b) => b.score - a.score).slice(0, CANDIDATES);

  let found: (Corner & { score: number }) | null = null;
  for (const { x, y } of best) {
    const start = bestNear(pixels, rumours.exact[0], x, y);
    const end = bestNear(
      pixels,
      rumours.exact[1],
      start.x + rumours.between,
      start.y,
    );
    const score = Math.min(start.score, end.score);
    if (score >= MIN_SCORE && score > (found?.score ?? 0)) {
      found = { x: start.x, y: start.y, score };
    }
  }
  return found && { x: found.x, y: found.y };
}

function bestNear(pixels: Pixels, points: Points, left: number, top: number) {
  const best = { x: left, y: top, score: 0 };
  const [width, height] = [40, 47];
  const places = placesOf(points, pixels.width);
  for (let y = top - SLACK; y <= top + SLACK; y++) {
    for (let x = left - SLACK; x <= left + SLACK; x++) {
      if (!isInPicture(pixels, { x, y, width, height })) continue;
      const score = correlate(
        pixels.light,
        y * pixels.width + x,
        places,
        points.light,
      );
      if (score > best.score) Object.assign(best, { x, y, score });
    }
  }
  return best;
}

/** Where the points are in a picture of this width */
function placesOf({ x, y }: Points, width: number) {
  return x.map((column, i) => y[i] * width + column);
}

/** From -1 to 1, whatever the brightness and the contrast are */
function correlate(
  picture: Float32Array,
  from: number,
  places: Int32Array,
  light: Float32Array,
) {
  let sum = 0;
  let squares = 0;
  let product = 0;
  for (let i = 0; i < places.length; i++) {
    const p = picture[from + places[i]];
    sum += p;
    squares += p * p;
    product += p * light[i];
  }
  const variance = squares - (sum * sum) / places.length;
  return variance > 1 ? product / Math.sqrt(variance) : 0;
}

export function rumoursBox(pixels: Pixels, corner: Corner): Area {
  return toParts(pixels, {
    ...PANEL,
    x: corner.x + PANEL.x,
    y: corner.y + PANEL.y,
  });
}

export function readRumours(
  rumours: Rumours,
  pixels: Pixels,
  corner: Corner,
): RumoursOnScreen {
  const rows = { ...ROWS, x: corner.x + ROWS.x, y: corner.y + ROWS.y };
  return {
    box: rumoursBox(pixels, corner),
    lines: cutLines(pixels, rows).map(({ y, shape }) => ({
      text: nameOf(rumours, shape),
      y: y / pixels.height,
    })),
  };
}

function toParts({ width, height }: Pixels, area: Area): Area {
  return {
    x: area.x / width,
    y: area.y / height,
    width: area.width / width,
    height: area.height / height,
  };
}

/** The written lines, from top to bottom. `y` is their centre. */
function cutLines(pixels: Pixels, area: Area) {
  if (!isInPicture(pixels, area)) return [];
  const { width, height } = area;
  const light = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const from = (area.y + y) * pixels.width + area.x;
    light.set(pixels.light.subarray(from, from + width), y * width);
  }
  const limit = light.slice().sort()[light.length >> 1] * INK;
  const ink = Uint8Array.from(light, (value) => (value < limit ? 1 : 0));
  const isEmpty = (y: number) =>
    !ink.subarray(y * width, (y + 1) * width).includes(1);

  const lines: Array<{ y: number; shape: Shape }> = [];
  for (let y = 0; y < height; y++) {
    if (isEmpty(y)) continue;
    const top = y;
    let gap = 0;
    // The dot of an "i" leaves empty rows too.
    for (; y < height && gap < LINE_GAP; y++) gap = isEmpty(y) ? gap + 1 : 0;
    const bottom = y - gap;
    let left = width;
    let right = -1;
    for (let at = top * width; at < bottom * width; at++) {
      if (!ink[at]) continue;
      left = Math.min(left, at % width);
      right = Math.max(right, at % width);
    }
    const shape = {
      width: right - left + 1,
      height: bottom - top,
      ink: new Uint8Array((right - left + 1) * (bottom - top)),
    };
    if (shape.width < MIN_LINE.width || shape.height < MIN_LINE.height) {
      continue;
    }
    for (let row = 0; row < shape.height; row++) {
      const from = (top + row) * width + left;
      shape.ink.set(ink.subarray(from, from + shape.width), row * shape.width);
    }
    lines.push({ y: area.y + (top + bottom) / 2, shape });
  }
  return lines;
}

function nameOf({ lines }: Rumours, shape: Shape): string | null {
  const scores = new Map<string, number>();
  for (const line of lines) {
    const score = shared(line, shape);
    if (score > (scores.get(line.text) ?? 0)) scores.set(line.text, score);
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < MIN_SHARED) return null;
  return first[1] - (second?.[1] ?? 0) < MIN_LEAD ? null : first[0];
}

/** Part of the ink that both have, at the best of some offsets */
function shared(a: Shape, b: Shape) {
  const count = ({ ink }: Shape) => ink.reduce((sum, bit) => sum + bit, 0);
  const total = count(a) + count(b);
  let best = 0;
  for (let dy = -SHIFT; dy <= SHIFT; dy++) {
    for (let dx = -SHIFT; dx <= SHIFT; dx++) {
      let both = 0;
      const right = Math.min(a.width, b.width + dx);
      const bottom = Math.min(a.height, b.height + dy);
      for (let y = Math.max(0, dy); y < bottom; y++) {
        for (let x = Math.max(0, dx); x < right; x++) {
          both += a.ink[y * a.width + x] & b.ink[(y - dy) * b.width + x - dx];
        }
      }
      best = Math.max(best, both / (total - both));
    }
  }
  return best;
}
