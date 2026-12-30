/**
 * Finds the Expedition remnants of PoE2 in a picture of the game: how many
 * slots each one has, and which runes are already in them. It only looks at
 * pixels: nothing here talks with the game or with the network.
 */
import type { RemnantOnScreen } from "../../../ipc/types.ts";
import { Pixels, correlation, type Template } from "./pixels.ts";
import { RUNES, RUNE_SIZE } from "./rune-icons.ts";

// All the measures are for the height of `Pixels`.
/** Distance between the centres of two slots */
const PITCH = 75.5;
// A slot is a disc with a light edge, a dark groove around it and a metal rim.
const EDGE = 22.3;
const GROOVE = 24.7;
const RIM = 27.4;
const BAR_HALF_HEIGHT = 36;
/** From the centre of the first slot to the left end */
const BAR_MARGIN = 63;
/** The size of the interface is not always the same part of the height. */
const SCALES = [1, 0.97, 1.03, 0.94, 1.06, 0.91, 1.09];
const ANGLES = 24;
/** How much darker the groove has to be than what is at both sides */
const GROOVE_CONTRAST = 0.8;
/** Part of the angles that have the groove */
const SLOT_SURE = 0.7;
/** The average of a row at the right scale, with no need to try others */
const SLOT_CLEAR = 0.8;
/** For a slot next to others, where one is expected */
const SLOT_EXPECTED = 0.55;
const MIN_SLOTS = 2;
const MAX_SLOTS = 10;
/** Any drawing can look like a row this short, so it has to be clearer. */
const FEW_SLOTS = 3;

const RUNE_RADIUS = 20;
const RUNE_SCALE = 0.93;
/** An empty slot is grey. This is the part with color of one with a rune. */
const RUNE_COLORED = 0.12;
const RUNE_SURE = 0.6;
const RUNE_MARGIN = 0.1;

interface Point {
  x: number;
  y: number;
}
interface Slot extends Point {
  score: number;
}

type Ring = Array<[edge: number, groove: number, rim: number]>;

/** Offsets in the pixels of the three circles, for each angle */
function makeRing(width: number, scale: number): Ring {
  return Array.from({ length: ANGLES }, (_, i) => {
    const angle = ((i + 0.5) / ANGLES) * 2 * Math.PI;
    const offset = (radius: number) =>
      Math.round(Math.sin(angle) * radius * scale) * width +
      Math.round(Math.cos(angle) * radius * scale);
    return [offset(EDGE), offset(GROOVE), offset(RIM)];
  });
}

/** Part of the angles with the groove. It does not depend on the brightness. */
function scoreSlot(light: Float32Array, ring: Ring, at: number): number {
  let hits = 0;
  for (let i = 0; i < ring.length; i++) {
    const [edge, groove, rim] = ring[i];
    const limit = Math.min(light[at + edge], light[at + rim]);
    if (limit > 6 && light[at + groove] < limit * GROOVE_CONTRAST) hits++;
    // Most of the picture leaves here.
    else if (i === 7 && hits < 3) return 0;
  }
  return hits / ring.length;
}

function bestSlotNear(
  pixels: Pixels,
  ring: Ring,
  scale: number,
  { x, y }: Point,
  reach: number,
): Slot {
  const best = { x, y, score: 0 };
  let ties = 0;
  let sumX = 0;
  let sumY = 0;
  for (let py = Math.round(y) - reach; py <= Math.round(y) + reach; py++) {
    for (let px = Math.round(x) - reach; px <= Math.round(x) + reach; px++) {
      if (!pixels.isInside(px, py, RIM * scale + 2)) continue;
      const score = scoreSlot(pixels.light, ring, py * pixels.width + px);
      if (score > best.score) {
        best.score = score;
        ties = sumX = sumY = 0;
      }
      if (score === best.score) {
        ties++;
        sumX += px;
        sumY += py;
      }
    }
  }
  if (ties) {
    best.x = sumX / ties;
    best.y = sumY / ties;
  }
  return best;
}

function findSlots(pixels: Pixels, ring: Ring, scale: number): Slot[] {
  const margin = Math.ceil(RIM * scale) + 2;
  const hits: Slot[] = [];
  for (let y = margin; y < pixels.height - margin; y++) {
    for (let x = margin; x < pixels.width - margin; x++) {
      const score = scoreSlot(pixels.light, ring, y * pixels.width + x);
      if (score >= SLOT_SURE) hits.push({ x, y, score });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  const slots: Slot[] = [];
  for (const { x, y } of hits) {
    const isTaken = slots.some((s) => Math.hypot(s.x - x, s.y - y) < RIM);
    if (!isTaken) {
      slots.push(bestSlotNear(pixels, ring, scale, { x, y }, 2));
    }
  }
  return slots;
}

/** Joins the slots that are in a row, one next to the other. */
function findBars(pixels: Pixels, scale: number): Slot[][] {
  const ring = makeRing(pixels.width, scale);
  const pitch = PITCH * scale;
  const free = findSlots(pixels, ring, scale).sort((a, b) => a.x - b.x);
  const bars: Slot[][] = [];
  while (free.length) {
    const bar = [free.shift()!];
    const extend = (direction: 1 | -1) => {
      for (;;) {
        const last = direction > 0 ? bar[bar.length - 1] : bar[0];
        const guess = { x: last.x + direction * pitch, y: last.y };
        const next = bestSlotNear(pixels, ring, scale, guess, 3);
        if (next.score < SLOT_EXPECTED || bar.length > MAX_SLOTS) return;
        if (direction > 0) bar.push(next);
        else bar.unshift(next);
        const at = free.findIndex(
          (s) => Math.hypot(s.x - next.x, s.y - next.y) < RIM,
        );
        if (at >= 0) free.splice(at, 1);
      }
    };
    extend(1);
    extend(-1);
    const score = bar.reduce((sum, slot) => sum + slot.score, 0) / bar.length;
    const isSure = bar.length > FEW_SLOTS || score >= SLOT_CLEAR;
    if (bar.length >= MIN_SLOTS && bar.length <= MAX_SLOTS && isSure) {
      bars.push(bar);
    }
  }
  return bars;
}

/** The icon over the dark disc of a slot */
function toTemplate(rgba: Uint8Array, scale: number): Template {
  const step = RUNE_SCALE * scale;
  const radius = Math.floor(RUNE_RADIUS * scale);
  const template: Template = [];
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (Math.hypot(x, y) > radius) continue;
      const color = [0, 0, 0];
      // 3x3 points inside of the pixel
      for (let k = 0; k < 9; k++) {
        const dx = ((k % 3) - 1) / 3;
        const dy = (Math.floor(k / 3) - 1) / 3;
        const ix = Math.floor((x + dx) / step + RUNE_SIZE / 2);
        const iy = Math.floor((y + dy) / step + RUNE_SIZE / 2);
        const isIcon = ix >= 0 && iy >= 0 && ix < RUNE_SIZE && iy < RUNE_SIZE;
        const at = (iy * RUNE_SIZE + ix) * 4;
        const alpha = isIcon ? rgba[at + 3] / 255 : 0;
        for (let c = 0; c < 3; c++) {
          color[c] += (alpha * (isIcon ? rgba[at + c] : 0)) / 9;
        }
      }
      template.push([x, y, color[0], color[1], color[2]]);
    }
  }
  return template;
}

function hasRune(pixels: Pixels, slot: Slot, scale: number): boolean {
  const radius = Math.floor(RUNE_RADIUS * scale);
  let colored = 0;
  let total = 0;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (Math.hypot(x, y) > radius) continue;
      const at =
        ((Math.round(slot.y) + y) * pixels.width + Math.round(slot.x) + x) * 3;
      const [r, g, b] = pixels.rgb.subarray(at, at + 3);
      const max = Math.max(r, g, b);
      if (max > 20 && (max - Math.min(r, g, b)) / max > 0.3) colored++;
      total++;
    }
  }
  return colored / total > RUNE_COLORED;
}

function rankRunes(
  pixels: Pixels,
  slot: Point,
  templates: ReadonlyArray<{ rune: string; template: Template }>,
) {
  return templates
    .map(({ rune, template }) => {
      let score = -1;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const x = Math.round(slot.x) + dx;
          const y = Math.round(slot.y) + dy;
          score = Math.max(score, correlation(pixels, template, x, y));
        }
      }
      return { rune, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function findRemnants(pixels: Pixels): RemnantOnScreen[] {
  let found: { bars: Slot[][]; scale: number; score: number } | undefined;
  for (const scale of SCALES) {
    const bars = findBars(pixels, scale);
    const score = bars.flat().reduce((sum, slot) => sum + slot.score, 0);
    if (score > (found?.score ?? 0)) found = { bars, scale, score };
    // The others are only for an interface of another size.
    const isClear = bars.some(
      (bar) =>
        bar.length > MIN_SLOTS &&
        bar.reduce((sum, slot) => sum + slot.score, 0) / bar.length >=
          SLOT_CLEAR,
    );
    if (isClear) break;
  }
  if (!found) return [];

  const { bars, scale } = found;
  const templates = RUNES.map(({ rune, rgba }) => ({
    rune,
    template: toTemplate(rgba, scale),
  }));
  const remnants: RemnantOnScreen[] = [];
  for (const bar of bars) {
    const first = bar[0];
    const last = bar[bar.length - 1];
    const left = first.x - BAR_MARGIN * scale;
    const right = last.x + BAR_MARGIN * scale;
    // Another slot could be out of the screen, and then the count is wrong.
    const reach = (PITCH + RIM) * scale + 2;
    if (first.x < reach || last.x > pixels.width - reach) continue;

    const runes: RemnantOnScreen["runes"] = [];
    const uncertain: number[] = [];
    bar.forEach((slot, i) => {
      if (!hasRune(pixels, slot, scale)) return;
      const [best, second] = rankRunes(pixels, slot, templates);
      const isSure =
        best.score >= RUNE_SURE && best.score - second.score >= RUNE_MARGIN;
      if (isSure) runes.push({ slot: i + 1, rune: best.rune });
      else uncertain.push(i + 1);
    });
    // Every remnant comes with a rune. Something else has only the shape.
    if (!runes.length && !uncertain.length) continue;
    remnants.push({
      slots: bar.length,
      runes,
      uncertain,
      box: {
        x: left / pixels.width,
        y: (first.y - BAR_HALF_HEIGHT * scale) / pixels.height,
        width: (right - left) / pixels.width,
        height: (2 * BAR_HALF_HEIGHT * scale) / pixels.height,
      },
    });
  }
  return remnants.sort((a, b) => a.box.y - b.box.y);
}
