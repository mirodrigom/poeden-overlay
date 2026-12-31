import type { Pixels } from "../expedition/pixels.ts";

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The colour that the game puts behind an item: blue, red if the character
 * cannot use it, and green under the mouse.
 */
export function isItemGround(r: number, g: number, b: number) {
  return (
    (b > r * 1.3 + 4 && b > g * 1.15 + 3) ||
    (r > b * 1.3 + 4 && r > g * 1.3 + 4) ||
    (g > b * 1.3 + 4 && g > r * 1.3 + 4)
  );
}

export function isInPicture({ width, height }: Pixels, area: Area) {
  return (
    area.x >= 0 &&
    area.y >= 0 &&
    area.x + area.width <= width &&
    area.y + area.height <= height
  );
}

/** Average of each part of the area, as `columns` x `rows` RGB values */
export function shrink(
  pixels: Pixels,
  area: Area,
  columns: number,
  rows: number,
): Float32Array {
  const out = new Float32Array(columns * rows * 3);
  const xs = parts(area.x, area.width, columns);
  const ys = parts(area.y, area.height, rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const to = (row * columns + column) * 3;
      for (const [y, wy] of ys[row]) {
        for (const [x, wx] of xs[column]) {
          const from = (y * pixels.width + x) * 3;
          const w = wx * wy;
          out[to] += pixels.rgb[from] * w;
          out[to + 1] += pixels.rgb[from + 1] * w;
          out[to + 2] += pixels.rgb[from + 2] * w;
        }
      }
    }
  }
  return out;
}

/** The pixels of each part, and how much of the part each one is */
function parts(from: number, size: number, count: number) {
  const step = size / count;
  return Array.from({ length: count }, (_, i) => {
    const start = from + i * step;
    const end = start + step;
    const list: Array<[pixel: number, weight: number]> = [];
    for (let p = Math.floor(start); p < end; p++) {
      const covered = Math.min(end, p + 1) - Math.max(start, p);
      if (covered > 1e-9) list.push([p, covered / step]);
    }
    return list;
  });
}
