/** What the stash was worth over time, from the tabs that the player read */
import { shallowRef } from "vue";
import { Host } from "@/web/background/IPC";

export interface TabReading {
  at: number;
  tab: string;
  /** In divines */
  value: number;
}

export interface WealthPoint {
  at: number;
  /** In divines */
  value: number;
}

/** Tabs read one after the other are one point. */
const VISIT_MS = 30 * 60 * 1000;

/**
 * The total each time that the player looked at the stash. A tab keeps its last
 * value until it is read again. Before its first reading it counts as in that
 * one: if not, reading a new tab would look like a profit.
 */
export function wealthPoints(readings: readonly TabReading[]): WealthPoint[] {
  const sorted = [...readings].sort((a, b) => a.at - b.at);
  const values = new Map<string, number>();
  for (const { tab, value } of sorted) {
    if (!values.has(tab)) values.set(tab, value);
  }
  const points: WealthPoint[] = [];
  let start = -Infinity;
  for (const { at, tab, value } of sorted) {
    values.set(tab, value);
    const total = [...values.values()].reduce((sum, x) => sum + x, 0);
    if (at - start < VISIT_MS) points.pop();
    else start = at;
    points.push({ at, value: total });
  }
  return points;
}

export interface TabWealth {
  tab: string;
  value: number;
  /** When it was read for the last time */
  at: number;
  /** Since the start of the period, or since its first reading */
  change: number;
}

/** Each tab as in its last reading, the most valuable first */
export function wealthByTab(
  readings: readonly TabReading[],
  since: number,
): TabWealth[] {
  const byTab = new Map<string, TabReading[]>();
  for (const reading of [...readings].sort((a, b) => a.at - b.at)) {
    byTab.set(reading.tab, [...(byTab.get(reading.tab) ?? []), reading]);
  }
  return [...byTab.values()]
    .map((own) => {
      const last = own.at(-1)!;
      const before = own.findLast(({ at }) => at <= since) ?? own[0];
      return { ...last, change: last.value - before.value };
    })
    .sort((a, b) => b.value - a.value);
}

/** The points of a period, from the value that there was when it started */
export function pointsSince(
  points: readonly WealthPoint[],
  since: number,
): WealthPoint[] {
  const before = points.findLast(({ at }) => at < since);
  const inside = points.filter(({ at }) => at >= since);
  return before ? [{ at: since, value: before.value }, ...inside] : inside;
}

const readings = shallowRef<{ league: string; list: TabReading[] }>({
  league: "",
  list: [],
});

export const readingsOf = (league: string) =>
  readings.value.league === league ? readings.value.list : [];

async function sync(league: string, init?: RequestInit) {
  if (!league) return;
  const response = await Host.stashHistory(league, init);
  if (!response.ok) throw new Error(`Stash history: ${response.status}`);
  readings.value = { league, list: (await response.json()) as TabReading[] };
}

export const loadHistory = async (league: string) => await sync(league);
export const saveReading = async (league: string, reading: TabReading) =>
  await sync(league, { method: "POST", body: JSON.stringify(reading) });
export const clearHistory = async (league: string) =>
  await sync(league, { method: "DELETE" });
