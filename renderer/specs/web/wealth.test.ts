import { describe, expect, it } from "vitest";
import { pointsSince, wealthByTab, wealthPoints } from "@/web/wealth/history";

const HOUR = 60 * 60 * 1000;
const read = (hours: number, tab: string, value: number) => ({
  at: hours * HOUR,
  tab,
  value,
});

describe("wealthPoints", () => {
  it("does not count as a profit that a tab is read for the first time", () => {
    const points = wealthPoints([
      read(0, "Currency", 10),
      read(5, "Essence", 4),
      read(9, "Currency", 11),
    ]);
    expect(points.map(({ value }) => value)).toEqual([14, 14, 15]);
  });

  it("makes one point of the tabs read one after the other", () => {
    const points = wealthPoints([
      read(0, "Currency", 10),
      read(0.1, "Essence", 4),
      read(8, "Currency", 20),
      read(8.1, "Essence", 1),
    ]);
    expect(points.map(({ value }) => value)).toEqual([14, 21]);
  });

  it("has nothing to say without readings", () => {
    expect(wealthPoints([])).toEqual([]);
  });
});

describe("a period", () => {
  const all = [
    read(0, "Currency", 10),
    read(10, "Currency", 14),
    read(20, "Currency", 20),
    read(20, "Essence", 1),
  ];
  it("starts with the value that there was then", () => {
    const points = pointsSince(wealthPoints(all), 15 * HOUR);
    expect(points).toEqual([
      { at: 15 * HOUR, value: 15 },
      { at: 20 * HOUR, value: 21 },
    ]);
  });
  it("says what each tab changed", () => {
    const tabs = wealthByTab(all, 15 * HOUR);
    expect(tabs.map(({ tab, change }) => [tab, change])).toEqual([
      ["Currency", 6],
      ["Essence", 0],
    ]);
  });
  it("can be all the history", () => {
    expect(pointsSince(wealthPoints(all), -Infinity)).toHaveLength(3);
    expect(wealthByTab(all, -Infinity)[0].change).toBe(10);
  });
});
