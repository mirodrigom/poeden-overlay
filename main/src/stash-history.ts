/** What the tabs of the stash were worth, without dependencies so it can be tested. */

export interface TabReading {
  /** When, in milliseconds */
  at: number;
  tab: string;
  /** In divines */
  value: number;
}

/** By league */
export type StashHistory = Record<string, TabReading[]>;

/** Another reading of the same tab sooner than this replaces the last one. */
const SAME_VISIT_MS = 30 * 60 * 1000;
const MAX_READINGS = 5000;

export function isReading(x: unknown): x is TabReading {
  const { at, tab, value } = (x ?? {}) as Partial<TabReading>;
  return (
    Number.isFinite(at) &&
    typeof tab === "string" &&
    tab.length > 0 &&
    tab.length <= 100 &&
    Number.isFinite(value) &&
    value! >= 0
  );
}

export function addReading(
  readings: readonly TabReading[],
  reading: TabReading,
): TabReading[] {
  const last = readings.map(({ tab }) => tab).lastIndexOf(reading.tab);
  const isSameVisit =
    last >= 0 && Math.abs(reading.at - readings[last].at) < SAME_VISIT_MS;
  const kept = isSameVisit ? readings.filter((_, i) => i !== last) : readings;
  return [
    ...kept,
    // Always from the first look, or looking often would leave only the last.
    isSameVisit ? { ...reading, at: readings[last].at } : reading,
  ]
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_READINGS);
}

/** What the file has, without what is not a reading */
export function parseHistory(text: string): StashHistory {
  const data: unknown = JSON.parse(text);
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("It is not a history.");
  }
  return Object.fromEntries(
    Object.entries(data).map(([league, readings]) => [
      league,
      Array.isArray(readings) ? readings.filter(isReading) : [],
    ]),
  );
}
