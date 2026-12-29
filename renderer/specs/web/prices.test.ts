import { describe, expect, it } from "vitest";
import "@specs/vitest.setup";
import { indexPrices, type PoedenPrice } from "@/web/background/Prices";

function row(name: string, over: Partial<PoedenPrice> = {}): PoedenPrice {
  return {
    name,
    variant: null,
    baseType: null,
    corrupted: false,
    chaosValue: 1,
    exaltedValue: 1,
    divineValue: 1,
    change7d: 0,
    detailsId: name.toLowerCase().replaceAll(" ", "-"),
    ...over,
  };
}
const key = (ns: string, name: string, variant: string | null = null) =>
  JSON.stringify([ns, name, variant]);

describe("indexPrices", () => {
  it("indexes currency by name, with its poe.ninja page", () => {
    const index = indexPrices(
      new Map([["currency", [row("Exalted Orb", { divineValue: 0.004 })]]]),
      "standard",
    );
    expect(index.get(key("ITEM", "Exalted Orb"))).toMatchObject({
      primaryValue: 0.004,
      url: "https://poe.ninja/poe2/economy/standard/currency/exalted-orb",
    });
  });

  it("indexes uniques by base type", () => {
    const index = indexPrices(
      new Map([["uniqueArmours", [row("Foo", { baseType: "Bar Vest" })]]]),
      "standard",
    );
    expect(index.has(key("UNIQUE", "Foo", "Bar Vest"))).toBe(true);
    expect(index.has(key("UNIQUE", "Foo"))).toBe(false);
  });

  it("prefers the item that is not corrupted, then the cheapest", () => {
    const base = { baseType: "Ring" };
    const index = indexPrices(
      new Map([
        [
          "uniqueAccessories",
          [
            row("Foo", { ...base, divineValue: 1, corrupted: true }),
            row("Foo", { ...base, divineValue: 9 }),
            row("Foo", { ...base, divineValue: 5 }),
          ],
        ],
      ]),
      "standard",
    );
    expect(index.get(key("UNIQUE", "Foo", "Ring"))!.primaryValue).toBe(5);
  });

  it("leaves out items without a price", () => {
    const index = indexPrices(
      new Map([
        [
          "runes",
          [row("A", { divineValue: null }), row("B", { divineValue: 0 })],
        ],
      ]),
      "standard",
    );
    expect(index.size).toBe(0);
  });
});
