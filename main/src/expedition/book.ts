/**
 * Reads the open book of the game, "Runeshape Combinations": the runes of each
 * recipe that a remnant offers. It only looks at pixels.
 */
import type { BookRecipe } from "../../../ipc/types.ts";
import { TILES, TILE_SIZE } from "./book-tiles.ts";
import { correlation, type Pixels, type Template } from "./pixels.ts";

/** Distance between two tiles of a recipe */
const TILE_PITCH = 54;
const MAX_TILES = 10;
/** Usual place of the first tile */
const PAGE_X = 91;
/** Where the first tile of a recipe can be */
const FIRST_X = [55, 135];
const FIRST_Y = [140, 1000];
/** To the next recipe, if the reward is beside the runes or under them */
const ROW_PITCHES = [63.5, 108.5];
/** From the centre of the first tile to the right edge of the page */
const PAGE_WIDTH = 626;
const LAST_Y = 1150;
const TILE_SURE = 0.6;
const TILE_MARGIN = 0.1;
/** The page without anything has less than this. */
const RUNE_CONTRAST = 0.15;
/** An undiscovered rune is a scribble, darker than the page beside it. */
const SCRIBBLE_LIGHT = 0.83;

const TEMPLATES = TILES.map(({ rune, rgb }) => {
  const template: Template = [];
  for (let i = 0; i < TILE_SIZE * TILE_SIZE; i++) {
    template.push([
      (i % TILE_SIZE) - TILE_SIZE / 2,
      Math.floor(i / TILE_SIZE) - TILE_SIZE / 2,
      rgb[i * 3],
      rgb[i * 3 + 1],
      rgb[i * 3 + 2],
    ]);
  }
  // For the first search, one of every 9 pixels
  const coarse = template.filter(([x, y]) => x % 3 === 0 && y % 3 === 0);
  return { rune, template, coarse };
});

interface Tile {
  x: number;
  y: number;
  /** `null` if it is scribbled or not recognized */
  rune: string | null;
}

/** The rune of the tile at this point, or a bit to the side */
function findRune(pixels: Pixels, x: number, y: number, reach = 3) {
  const scores = TEMPLATES.map(({ rune, template }) => {
    const best = { rune, score: -1, x, y };
    const attempt = (px: number, py: number) => {
      const score = correlation(pixels, template, px, py);
      if (score > best.score) Object.assign(best, { score, x: px, y: py });
    };
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) attempt(x + dx, y + dy);
    }
    return best;
  }).sort((a, b) => b.score - a.score);
  const [first, second] = scores;
  const isSure =
    first.score >= TILE_SURE && first.score - second.score >= TILE_MARGIN;
  return isSure ? first : null;
}

/** Average of the light, and its deviation as a part of it */
function measure(
  { light, width }: Pixels,
  [left, right]: readonly [number, number],
  y: number,
) {
  let sum = 0;
  let squares = 0;
  for (let py = y - TILE_SIZE / 2; py < y + TILE_SIZE / 2; py++) {
    for (let px = left; px < right; px++) {
      const value = light[py * width + px];
      sum += value;
      squares += value * value;
    }
  }
  const n = (right - left) * TILE_SIZE;
  const mean = sum / n;
  const deviation = Math.sqrt(Math.max(0, squares / n - mean * mean));
  return { mean, contrast: deviation / Math.max(mean, 1) };
}

function readTile(pixels: Pixels, x: number, y: number): Tile | null {
  x = Math.round(x);
  y = Math.round(y);
  const half = TILE_SIZE / 2;
  const { mean, contrast } = measure(pixels, [x - half, x + half], y);
  const found = contrast > RUNE_CONTRAST ? findRune(pixels, x, y) : null;
  if (found) return found;
  return isScribble(pixels, x, y, mean) ? { x, y, rune: null } : null;
}

/** Darker than the page between this tile and the next one */
function isScribble(pixels: Pixels, x: number, y: number, mean: number) {
  return mean < measure(pixels, [x + 23, x + 31], y).mean * SCRIBBLE_LIGHT;
}

/** To discard most of the rows without looking for runes, which is slow */
function canBeScribbles(pixels: Pixels, x: number, y: number) {
  const half = TILE_SIZE / 2;
  return [0, 1, 2].every((i) => {
    const px = x + i * TILE_PITCH;
    const { mean } = measure(pixels, [px - half, px + half], y);
    return isScribble(pixels, px, y, mean);
  });
}

function readRow(pixels: Pixels, x: number, y: number): Tile[] {
  const tiles: Tile[] = [];
  while (tiles.length < MAX_TILES) {
    const last = tiles[tiles.length - 1];
    const tile = readTile(pixels, last ? last.x + TILE_PITCH : x, last?.y ?? y);
    if (!tile) break;
    tiles.push(tile);
  }
  return tiles;
}

/** The blue frame around the rune that the remnant already has */
function findKnown(pixels: Pixels, tiles: Tile[]): number | undefined {
  const blue = tiles.map(({ x, y }) => {
    let sum = 0;
    for (let d = -20; d <= 20; d++) {
      for (const [dx, dy] of [
        [d, -21],
        [d, 21],
        [-21, d],
        [21, d],
      ]) {
        const at = ((y + dy) * pixels.width + x + dx) * 3;
        const [r, , b] = pixels.rgb.subarray(at, at + 3);
        sum += (b - r) / Math.max(r, b, 1);
      }
    }
    return sum / 164;
  });
  const at = blue.indexOf(Math.max(...blue));
  return blue[at] > 0 ? at + 1 : undefined;
}

/** The first tile with a known rune, from the top. */
function findFirstTile(pixels: Pixels): Tile | null {
  const candidates: Array<{ x: number; y: number; score: number }> = [];
  for (let y = FIRST_Y[0]; y < FIRST_Y[1]; y += 2) {
    for (let x = FIRST_X[0]; x < FIRST_X[1]; x += 2) {
      let score = 0;
      for (const { coarse } of TEMPLATES) {
        score = Math.max(score, correlation(pixels, coarse, x, y));
      }
      if (score > 0.45) candidates.push({ x, y, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const { x, y } of candidates.slice(0, 20)) {
    const first = findRune(pixels, x, y);
    // A drawing somewhere else would not have another rune beside it.
    if (first && findRune(pixels, first.x + TILE_PITCH, first.y)) return first;
  }
  return null;
}

/**
 * For a page without discovered runes, for example after scrolling. Other
 * things on the screen are dark too, so it needs two rows of scribbles.
 */
function findScribbles(pixels: Pixels): Tile | null {
  for (let y = FIRST_Y[0]; y < FIRST_Y[1]; y += 2) {
    if (!canBeScribbles(pixels, PAGE_X, y)) continue;
    if (!isScribbleRow(readRow(pixels, PAGE_X, y))) continue;
    const hasNext = ROW_PITCHES.some((pitch) =>
      isScribbleRow(readRow(pixels, PAGE_X, y + pitch)),
    );
    if (hasNext) return { x: PAGE_X, y, rune: null };
  }
  return null;
}

const isScribbleRow = (row: Tile[]) =>
  row.length >= 3 && row.length < MAX_TILES && row.every(({ rune }) => !rune);

/** Returns an empty list if the book is not open. */
export function readBook(pixels: Pixels): BookRecipe[] {
  const first = findFirstTile(pixels) ?? findScribbles(pixels);
  if (!first) return [];

  const rows = [readRow(pixels, first.x, first.y)];
  const next = (direction: 1 | -1) => {
    const from = direction > 0 ? rows[rows.length - 1][0] : rows[0][0];
    for (const pitch of ROW_PITCHES) {
      const y = from.y + direction * pitch;
      if (y < FIRST_Y[0] || y > LAST_Y) continue;
      const row = readRow(pixels, first.x, y);
      if (row.length > 1) return row;
    }
  };
  for (let row = next(1); row; row = next(1)) rows.push(row);
  for (let row = next(-1); row; row = next(-1)) rows.unshift(row);

  return rows.map((tiles) => ({
    runes: tiles.map(({ rune }) => rune),
    known: findKnown(pixels, tiles),
    box: {
      x: (tiles[0].x - TILE_PITCH / 2) / pixels.width,
      y: (tiles[0].y - TILE_PITCH / 2) / pixels.height,
      width: (PAGE_WIDTH + TILE_PITCH / 2) / pixels.width,
      height: TILE_PITCH / pixels.height,
    },
  }));
}
