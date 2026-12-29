/**
 * Reads the Temple Console of PoE2 from a picture of the game. It only looks at
 * pixels: nothing here talks with the game or with the network.
 */
import { ICONS, ICON_SIZE } from "./icons.ts";
import { MEDALLIONS, MEDALLION_SIZE } from "./medallion-icons.ts";

/** 8-bit pixels, with red first unless `isBgr` */
export interface Picture {
  data: Uint8Array;
  width: number;
  height: number;
  channels: 3 | 4;
  isBgr: boolean;
}

export type Exit = "NE" | "SE" | "SW" | "NW";

export interface TempleTile {
  room: string;
  tier?: number;
  exits?: Exit[];
}

export interface TempleReading {
  /** Same format that the planner stores */
  temple: {
    tiles: Record<string, TempleTile>;
    hand: Array<{ room: string; exits?: Exit[] }>;
    medallions?: Array<{ id: string; room?: string }>;
  };
  /** Tiles, "card 2" or "medallion 2", that have something not recognized with certainty */
  uncertain: string[];
}

// The interface of the game scales with the height of the window. All the
// measures are in pixels of a window with this height.
const HEIGHT = 1449;
const TILE_DX = 69.8;
const TILE_DY = 60;
const BOARD_TOP = 220;
const BOARD_SIZE = 9;
const CARD_X = 380;
const CARD_RADIUS = 71;
const CARDS_TOP = 200;
const CARDS_BOTTOM = 1300;
const CARD_MIN_GAP = 110;
const MAX_CARDS = 12;

const ICON_SCALE = 0.91;
/** The centre of the icons is a bit above the one of the tile */
const ICON_DY = -1;
const SEARCH = 4;
/** Correct icons score 0.75 or more, and the others up to 0.62 */
const ICON_SURE = 0.66;
const ICON_MARGIN = 0.12;

/** The floor is brown, and the empty tiles and the walls between are grey */
const FLOOR_SATURATION = 0.13;
/** Part of the centre of a tile with the brightness of the floor */
const PATH_PLAIN = 0.8;
const FRAME_SATURATION = 0.4;
const FRAME_MATCH = 0.75;

/** The medallions are in two columns, from the right edge of the window */
const MEDALLION_X = [227, 81];
/** Centre of the rows, which are up to 3 and 146 apart */
const MEDALLION_Y = 892;
const MEDALLION_ROW = 146;
const MEDALLION_ICON = 126.5;
/** The icon of the room that `add_room` gives, inside its frame */
const MEDALLION_ROOM_DY = -9;
const MEDALLION_ROOM_RADIUS = 34;
/** Correct ones score 0.77 or more, and the others with its frame up to 0.69 */
const MEDALLION_SURE = 0.72;
/** Something with the frame of a medallion */
const MEDALLION_FRAME = 0.55;
const MAX_MEDALLIONS = 6;

/** Direction on the screen of each side of a tile */
const SIDES: ReadonlyArray<[Exit, number, number]> = [
  ["NE", 1, -1],
  ["SE", 1, 1],
  ["SW", -1, 1],
  ["NW", -1, -1],
];
/** They have no tier */
const SINGLE_TIER = new Set(["architect", "royal_access", "currency_vault"]);

type Rgb = [number, number, number];
/** Offset from the centre and color of each opaque pixel */
type Template = Array<[number, number, number, number, number]>;

/** The picture at the size that the measures use */
class Screen {
  readonly width: number;
  private readonly pic: Picture;
  private readonly scale: number;
  private readonly cache: Float32Array;

  constructor(pic: Picture) {
    this.pic = pic;
    this.scale = pic.height / HEIGHT;
    this.width = Math.floor(pic.width / this.scale);
    this.cache = new Float32Array(this.width * HEIGHT * 3).fill(-1);
  }

  /** Average of the original pixels that this one covers */
  at(x: number, y: number): Rgb {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.width || y >= HEIGHT) return [0, 0, 0];
    const { cache } = this;
    const at = (y * this.width + x) * 3;
    if (cache[at] < 0 && this.scale < 1) {
      this.interpolate(x, y, at);
    } else if (cache[at] < 0) {
      const { data, width, channels, isBgr } = this.pic;
      const from = (v: number) => Math.floor(v * this.scale);
      const x1 = Math.max(from(x) + 1, from(x + 1));
      const y1 = Math.max(from(y) + 1, from(y + 1));
      const sum = [0, 0, 0];
      let n = 0;
      for (let py = from(y); py < y1; py++) {
        for (let px = from(x); px < x1; px++) {
          const i = (py * width + px) * channels;
          for (let c = 0; c < 3; c++) sum[c] += data[i + c];
          n++;
        }
      }
      cache[at] = sum[isBgr ? 2 : 0] / n;
      cache[at + 1] = sum[1] / n;
      cache[at + 2] = sum[isBgr ? 0 : 2] / n;
    }
    return [cache[at], cache[at + 1], cache[at + 2]];
  }

  /** For pictures smaller than the measures */
  private interpolate(x: number, y: number, at: number) {
    const { data, width, height, channels, isBgr } = this.pic;
    const sx = Math.max(0, (x + 0.5) * this.scale - 0.5);
    const sy = Math.max(0, (y + 0.5) * this.scale - 0.5);
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const x1 = Math.min(width - 1, x0 + 1);
    const y1 = Math.min(height - 1, y0 + 1);
    for (let c = 0; c < 3; c++) {
      const px = (px: number, py: number) =>
        data[(py * width + px) * channels + (isBgr ? 2 - c : c)];
      const top = px(x0, y0) * (1 - sx + x0) + px(x1, y0) * (sx - x0);
      const bottom = px(x0, y1) * (1 - sx + x0) + px(x1, y1) * (sx - x0);
      this.cache[at + c] = top * (1 - sy + y0) + bottom * (sy - y0);
    }
  }

  isFloor(x: number, y: number): boolean {
    let red = 0;
    let blue = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const [r, , b] = this.at(x + dx, y + dy);
        red += r;
        blue += b;
      }
    }
    return red > 0 && (red - blue) / red > FLOOR_SATURATION;
  }
}

const TEMPLATES = ICONS.map(({ room, rgba }) => ({
  room,
  pixels: toTemplate(rgba),
}));

function toTemplate(rgba: Uint8Array): Template {
  const size = Math.round(ICON_SIZE * ICON_SCALE);
  const pixels: Template = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.max(0, ((x + 0.5) / size) * ICON_SIZE - 0.5);
      const sy = Math.max(0, ((y + 0.5) / size) * ICON_SIZE - 0.5);
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(ICON_SIZE - 1, x0 + 1);
      const y1 = Math.min(ICON_SIZE - 1, y0 + 1);
      const channel = (c: number) => {
        const px = (px: number, py: number) =>
          rgba[(py * ICON_SIZE + px) * 4 + c];
        const top = px(x0, y0) * (1 - sx + x0) + px(x1, y0) * (sx - x0);
        const bottom = px(x0, y1) * (1 - sx + x0) + px(x1, y1) * (sx - x0);
        return top * (1 - sy + y0) + bottom * (sy - y0);
      };
      if (channel(3) > 200) {
        const half = (size - 1) / 2;
        pixels.push([x - half, y - half, channel(0), channel(1), channel(2)]);
      }
    }
  }
  return pixels;
}

const MEDALLION_TEMPLATES = MEDALLIONS.map(({ id, rgba }) => {
  const pixels: Template = [];
  const step = MEDALLION_ICON / MEDALLION_SIZE;
  for (let i = 0; i < MEDALLION_SIZE * MEDALLION_SIZE; i++) {
    const [r, g, b, alpha] = rgba.subarray(i * 4, i * 4 + 4);
    const x = ((i % MEDALLION_SIZE) + 0.5) * step - MEDALLION_ICON / 2;
    const y =
      (Math.floor(i / MEDALLION_SIZE) + 0.5) * step - MEDALLION_ICON / 2;
    // The game draws the room over it.
    const isRoom =
      id === "add_room" &&
      Math.hypot(x, y - MEDALLION_ROOM_DY) < MEDALLION_ROOM_RADIUS;
    if (alpha > 200 && !isRoom) pixels.push([x, y, r, g, b]);
  }
  return { room: id, pixels };
});

const luminance = (r: number, g: number, b: number) =>
  0.3 * r + 0.59 * g + 0.11 * b;

/**
 * Correlation from -1 to 1, which ignores the brightness and the contrast. The
 * color tells the banners apart; the grey icons of the rooms that are not
 * connected still score high.
 */
function correlation(screen: Screen, icon: Template, x: number, y: number) {
  let a = 0;
  let b = 0;
  let aa = 0;
  let bb = 0;
  let ab = 0;
  for (const [dx, dy, ...color] of icon) {
    const pixel = screen.at(x + dx, y + dy);
    for (let c = 0; c < 3; c++) {
      const t = color[c];
      const p = pixel[c];
      a += t;
      b += p;
      aa += t * t;
      bb += p * p;
      ab += t * p;
    }
  }
  const n = icon.length * 3;
  const variance = (aa - (a * a) / n) * (bb - (b * b) / n);
  return variance > 0 ? (ab - (a * b) / n) / Math.sqrt(variance) : 0;
}

function bestMatches(
  screen: Screen,
  templates: ReadonlyArray<{ room: string; pixels: Template }>,
  x: number,
  y: number,
) {
  const scores = templates.map(({ room, pixels }) => {
    let best = { score: -1, dx: 0, dy: 0 };
    const attempt = (dx: number, dy: number) => {
      const score = correlation(screen, pixels, x + dx, y + dy);
      if (score > best.score) best = { score, dx, dy };
    };
    for (let dy = -SEARCH; dy <= SEARCH; dy += 2) {
      for (let dx = -SEARCH; dx <= SEARCH; dx += 2) attempt(dx, dy);
    }
    const { dx, dy } = best;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) attempt(dx + i, dy + j);
    }
    return { room, score: best.score };
  });
  return scores.sort((p, q) => q.score - p.score);
}

function findIcon(screen: Screen, x: number, y: number): string | null {
  const [first, second] = bestMatches(screen, TEMPLATES, x, y);
  return first.score >= ICON_SURE && first.score - second.score >= ICON_MARGIN
    ? first.room
    : null;
}

/** The corners of a tile or card have floor, whatever it has in the centre */
function isOccupied(screen: Screen, x: number, y: number): boolean {
  const points = [
    [-34, 0],
    [34, 0],
    [-30, -8],
    [30, -8],
    [-30, 8],
    [30, 8],
  ];
  return points.filter(([dx, dy]) => screen.isFloor(x + dx, y + dy)).length > 3;
}

/** Nothing over the floor in the centre */
function isPath(screen: Screen, x: number, y: number): boolean {
  const light: number[] = [];
  for (let dy = -16; dy <= 16; dy += 2) {
    for (let dx = -16; dx <= 16; dx += 2) {
      light.push(luminance(...screen.at(x + dx, y + dy)));
    }
  }
  light.sort((p, q) => p - q);
  const middle = light[light.length >> 1];
  const similar = light.filter((v) => v > middle * 0.6 && v < middle * 1.6);
  return screen.isFloor(x, y) && similar.length / light.length > PATH_PLAIN;
}

function findExits(screen: Screen, x: number, y: number): Exit[] {
  return SIDES.filter(([, sx, sy]) =>
    screen.isFloor(x + sx * TILE_DX * 0.36, y + sy * TILE_DY * 0.36),
  ).map(([exit]) => exit);
}

/** Strokes of the numeral beside the icon: the most usual count of the rows */
function countStrokes(screen: Screen, x: number, y: number, rows: number[]) {
  const light = (px: number, py: number) => Math.min(...screen.at(px, py));
  const floor = (light(x - 34, y) + light(x + 34, y)) / 2;
  const counts = rows.map((dy) => {
    let count = 0;
    let isInside = false;
    for (let dx = 11; dx <= 32; dx++) {
      // The golden walls stay under 2 times the floor.
      const isStroke = light(x + dx, y + dy) > 2.3 * floor;
      if (isStroke && !isInside) count++;
      isInside = isStroke;
    }
    return count;
  });
  const votes = (count: number) => counts.filter((c) => c === count).length;
  return counts.reduce((best, c) => (votes(c) > votes(best) ? c : best));
}

/** `null` when the numeral is not understood */
function findTier(screen: Screen, x: number, y: number): number | null {
  const top = countStrokes(screen, x, y, [11, 12, 13, 14, 15]);
  const bottom = countStrokes(screen, x, y, [17, 18, 19]);
  // Tier I is shown without a numeral.
  if (top === 0 && bottom === 0) return 1;
  // The two lines of the V join at the bottom.
  if (top === 3 && bottom === 2) return 4;
  return top === bottom && top <= 3 ? top : null;
}

/** Vertical position of the cards: they are fewer after playing some */
function findCards(screen: Screen): number[] {
  const matches: Array<{ y: number; score: number }> = [];
  for (let y = CARDS_TOP; y < CARDS_BOTTOM; y++) {
    let hits = 0;
    let total = 0;
    for (let t = 0.15; t < 0.9; t += 0.05) {
      for (const [, sx, sy] of SIDES) {
        total++;
        for (let e = -3; e <= 3; e++) {
          const radius = CARD_RADIUS + e;
          const [r, , b] = screen.at(
            CARD_X + sx * radius * t,
            y + sy * radius * (1 - t),
          );
          if (r > 30 && (r - b) / r > FRAME_SATURATION) {
            hits++;
            break;
          }
        }
      }
    }
    if (hits / total >= FRAME_MATCH) matches.push({ y, score: hits / total });
  }
  const cards: number[] = [];
  for (const { y } of matches.sort((p, q) => q.score - p.score)) {
    if (cards.every((other) => Math.abs(other - y) >= CARD_MIN_GAP)) {
      cards.push(y);
    }
  }
  return cards.sort((p, q) => p - q).slice(0, MAX_CARDS);
}

function findMedallions(screen: Screen) {
  const slots: Array<{ x: number; y: number; id: string }> = [];
  for (let half = -2; half <= 2; half++) {
    const y = MEDALLION_Y + (half * MEDALLION_ROW) / 2;
    for (const right of MEDALLION_X) {
      const x = screen.width - right;
      const matches = bestMatches(screen, MEDALLION_TEMPLATES, x, y);
      const [first, second] = matches;
      if (first.score < MEDALLION_FRAME) continue;
      const isSure =
        first.score >= MEDALLION_SURE &&
        first.score - second.score >= ICON_MARGIN;
      slots.push({ x, y, id: isSure ? first.room : "" });
    }
  }
  const medallions: Array<{ id: string; room?: string }> = [];
  const uncertain: string[] = [];
  slots.slice(0, MAX_MEDALLIONS).forEach(({ x, y, id }, i) => {
    // The room covers the part that tells this one apart from the others.
    const room = id ? null : findIcon(screen, x, y + MEDALLION_ROOM_DY);
    if (room) medallions.push({ id: "add_room", room });
    else if (id && id !== "add_room") medallions.push({ id });
    else uncertain.push(`medallion ${i + 1}`);
  });
  return { medallions, uncertain };
}

/** Returns `null` if the console is not on the screen. */
export function readTempleConsole(picture: Picture): TempleReading | null {
  const screen = new Screen(picture);
  const tiles: TempleReading["temple"]["tiles"] = {};
  const uncertain: string[] = [];
  let icons = 0;

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const at = "ABCDEFGHI"[col] + String(row + 1);
      const x = screen.width / 2 + (col - row) * TILE_DX;
      const y = BOARD_TOP + (col + row) * TILE_DY;
      if (!isOccupied(screen, x, y)) continue;
      const room = findIcon(screen, x, y + ICON_DY);
      if (!room) {
        const exits = isPath(screen, x, y) ? findExits(screen, x, y) : [];
        if (exits.length) tiles[at] = { room: "path", exits };
        else uncertain.push(at);
        continue;
      }
      icons++;
      if (SINGLE_TIER.has(room)) {
        tiles[at] = { room };
        continue;
      }
      const tier = findTier(screen, x, y);
      tiles[at] = tier ? { room, tier } : { room };
      if (!tier) uncertain.push(at);
    }
  }
  // The architect is always there, and nothing else on the screen has icons.
  if (!icons) return null;

  const hand: TempleReading["temple"]["hand"] = [];
  findCards(screen).forEach((y, i) => {
    const room = findIcon(screen, CARD_X, y);
    const exits =
      !room && isPath(screen, CARD_X, y) ? findExits(screen, CARD_X, y) : [];
    if (room) hand.push({ room });
    else if (exits.length) hand.push({ room: "path", exits });
    else uncertain.push(`card ${i + 1}`);
  });

  const held = findMedallions(screen);
  uncertain.push(...held.uncertain);
  return {
    temple: {
      tiles,
      hand,
      ...(held.medallions.length ? { medallions: held.medallions } : {}),
    },
    uncertain,
  };
}
