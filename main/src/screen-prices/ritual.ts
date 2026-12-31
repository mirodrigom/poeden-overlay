/**
 * Reads the rewards of a Ritual, the "Favours" window. It only looks at pixels.
 * Adapted from poe2-ritual-checker and poe2pricer (MIT), see
 * main/data/NOTICE.md.
 */
import type { RitualOnScreen } from "../../../ipc/types.ts";
import type { Pixels } from "../expedition/pixels.ts";
import { nameWithTier, readCounts, type Glyphs } from "./counts.ts";
import { isInPicture, isItemGround, shrink, type Area } from "./ground.ts";
import {
  findItem,
  findKept,
  isClear,
  isKept,
  isSure,
  type ItemPictures,
  type Match,
} from "./items.ts";

const COLUMNS = 12;
const ROWS = 10;
const CELL = 70.18;

/** From the first cell to the left end of the bar under the grid */
const ANCHOR = { x: 30, y: 705 };
/** Inside of that bar, up to the right side: it changes as the bar fills. */
const BAR = { left: 50, top: 13, bottom: 75 };
/** With a controller, the window is lower. */
const GRID_TOPS = [356, 411];
const SEARCH_Y = 16;
const MIN_ANCHOR = 0.7;
const SHRINK = 5;

/** Part of a cell with the colour behind the items: from 3 % with one, 0 without */
const MIN_GROUND = 0.02;

/** Part of the cells of an item where that colour has to be visible */
const MIN_USED = 0.6;

/** Combinations of items that are followed at the same time */
const MAX_PLANS = 96;

/** Part of the window, to find it */
export interface Anchor {
  width: number;
  height: number;
  rgb: Uint8Array;
}

export interface Grid {
  x: number;
  y: number;
}

/** In cells */
interface Place {
  column: number;
  row: number;
  width: number;
  height: number;
}

interface Found extends Place {
  match: Match;
}

export function readRitual(
  pictures: ItemPictures,
  glyphs: Glyphs,
  pixels: Pixels,
  grid: Grid,
): RitualOnScreen {
  const isUsed = Array.from({ length: ROWS * COLUMNS }, (_, cell) =>
    hasItem(pixels, cellArea(grid, cell % COLUMNS, Math.floor(cell / COLUMNS))),
  );

  const options: Found[][] = isUsed.map((_, cell) => {
    const column = cell % COLUMNS;
    const row = Math.floor(cell / COLUMNS);
    return pictures.sizes.flatMap((size) => {
      const { width, height } = size;
      if (column + width > COLUMNS || row + height > ROWS) return [];
      const cells = cellsOf({ column, row, width, height });
      // The picture of a large item can hide all of the colour of a cell.
      const used = cells.filter((at) => isUsed[at]).length;
      if (used <= cells.length * MIN_USED) return [];
      const match = findItem(
        pixels,
        cellArea(grid, column, row, width, height),
        size,
      );
      return match ? [{ column, row, width, height, match }] : [];
    });
  });

  const smallest = pictures.sizes.find(
    ({ width, height }) => width * height === 1,
  )!;
  const chosen = choose(options, isUsed);
  const small = chosen.filter(({ width, height }) => width * height === 1);
  const counts = readCounts(
    pixels,
    glyphs,
    small.map(({ column, row }) => cellArea(grid, column, row)),
  );
  const found = chosen.map((item) => {
    const { column, row, width, height, match } = item;
    const area = cellArea(grid, column, row, width, height);
    const isSmall = width * height === 1;
    const number = isSmall ? counts[small.indexOf(item)] : null;
    return {
      ...item,
      area,
      count: number?.total ? number.count : 1,
      // The game writes the number of everything that takes one cell, except
      // uniques. Without it, this is a piece of something else. In the kept
      // ones it is grey too, so it cannot always be read.
      isDoubtful: number?.total === 0 && !isKept(pixels, area),
      isUnique: match.kind === "unique",
    };
  });
  const pieces: Place[] = found.filter(
    ({ isDoubtful, isUnique, match }) =>
      isDoubtful && !(isUnique && isSure(match)),
  );
  // Part of a large item can look like a small unique.
  for (const piece of pieces) {
    pieces.push(
      ...found.filter(
        (item) =>
          item.isDoubtful && !pieces.includes(item) && isBeside(item, piece),
      ),
    );
  }
  const items: RitualOnScreen["items"] = found
    .filter((item) => !pieces.includes(item))
    .map(({ match, area, count, isUnique, width, height }) => {
      const box = toParts(pixels, area);
      if (width * height === 1 && isKept(pixels, area) && !isClear(match)) {
        const names = findKept(pixels, area, smallest) ?? [];
        return names.length > 1
          ? { name: null, options: names, isUnique: false, count, box }
          : { name: names[0] ?? null, isUnique: false, count, box };
      }
      const name = isSure(match)
        ? nameWithTier(pixels, glyphs, area, match.names)
        : null;
      return { name, isUnique, count, box };
    });
  for (const { column, row, width, height } of joinPieces(pieces)) {
    items.push({
      name: null,
      isUnique: false,
      count: 1,
      box: toParts(pixels, cellArea(grid, column, row, width, height)),
    });
  }
  return {
    items,
    isPartlyHidden: pieces.length > 0,
    box: gridBox(pixels, grid),
  };
}

/** For places of one cell */
const isBeside = (a: Place, b: Place) =>
  Math.abs(a.column - b.column) + Math.abs(a.row - b.row) === 1;

/** All of the grid, in parts of the picture */
export const gridBox = (pixels: Pixels, grid: Grid) =>
  toParts(pixels, cellArea(grid, 0, 0, COLUMNS, ROWS));

/** One place for all the pieces that touch each other */
function joinPieces(pieces: readonly Place[]): Place[] {
  const left = new Set(pieces);
  const joined: Place[] = [];
  for (const first of left) {
    left.delete(first);
    const group = [first];
    for (const piece of group) {
      for (const other of left) {
        if (!isBeside(other, piece)) continue;
        left.delete(other);
        group.push(other);
      }
    }
    const columns = group.map(({ column }) => column);
    const rows = group.map(({ row }) => row);
    const [column, row] = [Math.min(...columns), Math.min(...rows)];
    joined.push({
      column,
      row,
      width: Math.max(...columns) - column + 1,
      height: Math.max(...rows) - row + 1,
    });
  }
  return joined;
}

function toParts({ width, height }: Pixels, area: Area): Area {
  return {
    x: area.x / width,
    y: area.y / height,
    width: area.width / width,
    height: area.height / height,
  };
}

function cellArea(
  grid: Grid,
  column: number,
  row: number,
  width = 1,
  height = 1,
): Area {
  const x = Math.round(grid.x + column * CELL);
  const y = Math.round(grid.y + row * CELL);
  return {
    x,
    y,
    width: Math.round(grid.x + (column + width) * CELL) - x,
    height: Math.round(grid.y + (row + height) * CELL) - y,
  };
}

function cellsOf({ column, row, width, height }: Place) {
  return Array.from(
    { length: width * height },
    (_, i) => (row + Math.floor(i / width)) * COLUMNS + column + (i % width),
  );
}

/** `null` if the window is not open. */
export function findRitual(anchor: Anchor, pixels: Pixels): Grid | null {
  const columns = Math.floor(anchor.width / SHRINK);
  const rows = Math.floor(anchor.height / SHRINK);
  const small = shrink(
    { ...anchor, rgb: Float32Array.from(anchor.rgb) } as unknown as Pixels,
    { x: 0, y: 0, width: columns * SHRINK, height: rows * SHRINK },
    columns,
    rows,
  );
  let best = { x: 0, y: 0, score: 0 };
  for (const gridTop of GRID_TOPS) {
    const top = gridTop + ANCHOR.y - SEARCH_Y;
    const height = anchor.height + SEARCH_Y * 2;
    // Some offsets, because the parts do not start in the same pixel
    for (const shift of [0, 2]) {
      const area = {
        x: shift,
        y: top + shift,
        width: Math.floor((pixels.width - shift) / SHRINK) * SHRINK,
        height: Math.floor((height - shift) / SHRINK) * SHRINK,
      };
      if (!isInPicture(pixels, area)) continue;
      const wide = area.width / SHRINK;
      const picture = shrink(pixels, area, wide, area.height / SHRINK);
      for (let y = 0; y + rows <= area.height / SHRINK; y++) {
        for (let x = 0; x + columns <= wide; x++) {
          const score = correlate(
            picture,
            wide,
            small,
            columns,
            rows,
            x,
            y,
            SHRINK,
          );
          if (score <= best.score) continue;
          best = { x: area.x + x * SHRINK, y: area.y + y * SHRINK, score };
        }
      }
    }
  }
  if (best.score < 0.4) return null;

  const exact = { x: 0, y: 0, score: 0 };
  const full = Float32Array.from(anchor.rgb);
  for (let y = best.y - 4; y <= best.y + 4; y++) {
    for (let x = best.x - 4; x <= best.x + 4; x++) {
      const area = { x, y, width: anchor.width, height: anchor.height };
      if (!isInPicture(pixels, area)) continue;
      const score = correlate(
        pixels.rgb,
        pixels.width,
        full,
        anchor.width,
        anchor.height,
        x,
        y,
      );
      if (score > exact.score) Object.assign(exact, { x, y, score });
    }
  }
  if (exact.score < MIN_ANCHOR) return null;
  return { x: exact.x - ANCHOR.x, y: exact.y - ANCHOR.y };
}

/** Without the inside of the bar. `scale` is how many times smaller the part is. */
function correlate(
  picture: Float32Array,
  pictureWidth: number,
  part: Float32Array,
  width: number,
  height: number,
  left: number,
  top: number,
  scale = 1,
) {
  let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
  for (let y = 0; y < height; y++) {
    const from = ((top + y) * pictureWidth + left) * 3;
    const isBar = (y + 1) * scale > BAR.top && y * scale < BAR.bottom;
    const end = isBar ? Math.floor(BAR.left / scale) : width;
    n += end * 3;
    for (let i = 0; i < end * 3; i++) {
      const p = picture[from + i];
      const t = part[y * width * 3 + i];
      a += p;
      b += t;
      aa += p * p;
      bb += t * t;
      ab += p * t;
    }
  }
  const variance = (aa - (a * a) / n) * (bb - (b * b) / n);
  return variance > 0 ? (ab - (a * b) / n) / Math.sqrt(variance) : 0;
}

/**
 * Only the colour behind the items tells: the brightness of an empty cell
 * depends on the screen, on HDR and on what the game shows over it.
 */
function hasItem(pixels: Pixels, cell: Area) {
  if (!isInPicture(pixels, cell)) return false;
  const left = cell.x + Math.floor(CELL * 0.09);
  const top = cell.y + Math.floor(CELL * 0.08);
  const size = Math.floor(CELL * 0.8);
  let ground = 0;
  let total = 0;
  for (let y = top; y < top + size; y += 2) {
    for (let x = left; x < left + size; x += 2) {
      const at = (y * pixels.width + x) * 3;
      const [r, g, b] = pixels.rgb.subarray(at, at + 3);
      if (isItemGround(r, g, b)) ground++;
      total++;
    }
  }
  return ground / total > MIN_GROUND;
}

/**
 * The items that explain all of the grid best: a good match for one cell does
 * not break a large item.
 */
function choose(options: Found[][], isUsed: readonly boolean[]): Found[] {
  interface Plan {
    covered: bigint;
    score: number;
    items: Found[];
  }
  let plans: Plan[] = [{ covered: 0n, score: 0, items: [] }];
  options.forEach((found, cell) => {
    const next = new Map<bigint, Plan>();
    const add = (plan: Plan) => {
      // What is behind does not change what comes next.
      const key = plan.covered >> BigInt(cell + 1);
      if (plan.score > (next.get(key)?.score ?? -1)) next.set(key, plan);
    };
    for (const plan of plans) {
      const isCovered = (plan.covered >> BigInt(cell)) & 1n;
      if (isCovered || !isUsed[cell]) add(plan);
      if (isCovered) continue;
      for (const item of found) {
        const mask = cellsOf(item).reduce(
          (sum, at) => sum | (1n << BigInt(at)),
          0n,
        );
        if (mask & plan.covered) continue;
        const evidence = Math.max(0.01, item.match.score) ** 2;
        add({
          covered: plan.covered | mask,
          score: plan.score + item.width * item.height * evidence,
          items: [...plan.items, item],
        });
      }
    }
    if (next.size) {
      plans = [...next.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_PLANS);
    }
  });
  return plans[0].items;
}
