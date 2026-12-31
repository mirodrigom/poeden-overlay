import type { Picture } from "../temple/recognize.ts";

/** Everything is measured for a screen of this height. */
export const HEIGHT = 1440;

export type Template = Array<
  [x: number, y: number, r: number, g: number, b: number]
>;

/** The picture with the size that the measures use */
export class Pixels {
  readonly width: number;
  readonly height = HEIGHT;
  readonly rgb: Float32Array;
  readonly light: Float32Array;

  constructor(pic: Picture) {
    const scale = pic.height / HEIGHT;
    this.width = Math.floor(pic.width / scale);
    this.rgb = new Float32Array(this.width * HEIGHT * 3);
    this.light = new Float32Array(this.width * HEIGHT);
    // Average of the pixels around, or between them if the picture is smaller.
    const columns = spread(this.width, scale, pic.width);
    const rows = spread(HEIGHT, scale, pic.height);
    const { data, width, channels, isBgr } = pic;
    const red = isBgr ? 2 : 0;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < this.width; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (const [py, wy] of rows[y]) {
          for (const [px, wx] of columns[x]) {
            const i = (py * width + px) * channels;
            const w = wx * wy;
            r += data[i + red] * w;
            g += data[i + 1] * w;
            b += data[i + 2 - red] * w;
          }
        }
        const at = y * this.width + x;
        this.rgb[at * 3] = r;
        this.rgb[at * 3 + 1] = g;
        this.rgb[at * 3 + 2] = b;
        this.light[at] = 0.3 * r + 0.59 * g + 0.11 * b;
      }
    }
  }

  isInside(x: number, y: number, margin: number) {
    return (
      x >= margin &&
      y >= margin &&
      x < this.width - margin &&
      y < this.height - margin
    );
  }
}

/** Which pixels, and how much of each, make every one of the new size */
function spread(size: number, scale: number, limit: number) {
  return Array.from({ length: size }, (_, i) => {
    const parts: Array<[number, number]> = [];
    if (scale <= 1) {
      const at = Math.max(0, (i + 0.5) * scale - 0.5);
      const from = Math.floor(at);
      parts.push([from, 1 - at + from]);
      if (from + 1 < limit) parts.push([from + 1, at - from]);
      else parts[0][1] = 1;
      return parts;
    }
    const start = i * scale;
    const end = Math.min(limit, start + scale);
    for (let p = Math.floor(start); p < end; p++) {
      const part = Math.min(end, p + 1) - Math.max(start, p);
      if (part > 0) parts.push([p, part / (end - start)]);
    }
    return parts;
  });
}

/** From -1 to 1, whatever the brightness and the contrast are */
export function correlation(
  pixels: Pixels,
  template: Template,
  x: number,
  y: number,
) {
  let a = 0;
  let b = 0;
  let aa = 0;
  let bb = 0;
  let ab = 0;
  for (const point of template) {
    const at = ((y + point[1]) * pixels.width + x + point[0]) * 3;
    for (let c = 0; c < 3; c++) {
      const t = point[c + 2];
      const p = pixels.rgb[at + c];
      a += t;
      b += p;
      aa += t * t;
      bb += p * p;
      ab += t * p;
    }
  }
  const n = template.length * 3;
  const variance = (aa - (a * a) / n) * (bb - (b * b) / n);
  return variance > 0 ? (ab - (a * b) / n) / Math.sqrt(variance) : 0;
}
