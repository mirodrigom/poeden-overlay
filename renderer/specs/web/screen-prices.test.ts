import { describe, expect, it } from "vitest";
import {
  priceItems,
  rankItems,
  sumUp,
  toDivines,
} from "@/web/screen-prices/prices";

const RATES = { chaos: 14, exalted: 350 };
const box = { x: 0, y: 0, width: 0.1, height: 0.1 };
const items = [
  { name: "Divine Orb", count: 2, box },
  { name: "Chaos Orb", count: 140, box },
  { name: "Chaos Orb", count: 14, box },
  { name: "Omen of Gambling", count: 1, box },
  { name: "Regal Orb", count: null, box },
  { name: null, count: 3, box },
];
const PRICES: Record<string, number> = {
  "Divine Orb": 1,
  "Chaos Orb": 1 / 14,
  "Omen of Gambling": 0.001,
  "Regal Orb": 0.002,
};
const price = (amount: number) =>
  priceItems(
    items,
    ({ name }) => PRICES[name!],
    { amount, currency: "chaos" },
    RATES,
  );

describe("toDivines", () => {
  it("uses the rate of the currency", () => {
    expect(toDivines({ amount: 7, currency: "chaos" }, RATES)).toBe(0.5);
    expect(toDivines({ amount: 2, currency: "divine" }, {})).toBe(2);
    expect(toDivines({ amount: 2, currency: "chaos" }, {})).toBeNull();
  });
});

describe("priceItems", () => {
  it("shows what is worth the minimum, and what has no price or number", () => {
    expect(price(5).map(({ isShown }) => isShown)).toEqual([
      true,
      true,
      true,
      false,
      true,
      true,
    ]);
  });
  it("shows all with a minimum of 0", () => {
    expect(price(0).every(({ isShown }) => isShown)).toBe(true);
  });
});

describe("sumUp", () => {
  it("adds all, also what is not shown, and counts what is missing", () => {
    const { value, missing } = sumUp(price(5));
    expect(value).toBeCloseTo(13.001);
    expect(missing).toBe(2);
  });
});

describe("rankItems", () => {
  it("puts the repeated ones together, by what all of them are worth", () => {
    const ranked = rankItems(price(5), 5);
    expect(ranked.map(({ name, count }) => [name, count])).toEqual([
      ["Chaos Orb", 154],
      ["Divine Orb", 2],
    ]);
    expect(ranked[0].value).toBeCloseTo(11);
    expect(rankItems(price(5), 1)).toHaveLength(1);
  });
});

describe("an item that can be several", () => {
  const kept = { name: null, options: ["A", "B"], count: 1, box };
  const priced = priceItems(
    [kept],
    () => 2,
    { amount: 1, currency: "divine" },
    RATES,
  );
  it("has a price, and says which ones it can be", () => {
    expect(priced[0]).toMatchObject({ value: 2, isShown: true });
    expect(rankItems(priced, 5)).toEqual([
      { name: "A, B", value: 2, count: 1, options: ["A", "B"] },
    ]);
  });
});
