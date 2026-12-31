import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import type { Listing } from "@/web/price-check/trade/listings";
import {
  countMods,
  lowestPrice,
  tradeSearch,
  tradeStatOf,
} from "@/web/stash-search/mod-prices";
import { modsOf, TABLETS } from "@/web/stash-search/search-text";

const listing = (
  amount: number,
  currency: string,
  mods: string[] = [],
): Listing => ({
  id: String(amount),
  price: { amount, currency },
  age: "",
  seller: "Ana",
  isInstant: true,
  isOnline: true,
  count: 1,
  mods: mods.map((text) => ({ text })),
});
const wish = (text: string, min: number | null = null, isWanted = true) => ({
  text,
  min,
  isWanted,
});

describe("prices of the modifiers", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it.each(TABLETS)("knows each modifier of a %s in the trade site", (kind) => {
    const ids = modsOf(kind).map(({ text }) => [
      text,
      tradeStatOf(text, kind)?.ids[0],
    ]);
    expect(ids.filter(([, id]) => !id)).toEqual([]);
  });

  it("asks for the modifiers, in the way of the site", () => {
    const search = {
      kind: "Ritual Tablet",
      min: 8,
      needsAll: true,
      wishes: [
        wish("Ritual Favours in Map have #% increased chance to be Omens", 50),
        wish(
          "Rerolling Favours at Ritual Altars in Map costs #% reduced Tribute",
          20,
        ),
        wish("#% increased Gold found in Map", 5, false),
      ],
    };
    const { query } = tradeSearch(search);
    expect(query.type).toBe("Ritual Tablet");
    const [all, not] = query.stats;
    expect(all.filters.map(({ value }) => value)).toEqual([
      { min: 8 },
      { min: 50 },
      { max: -20 },
    ]);
    expect(not).toMatchObject({ type: "not", filters: [{ value: {} }] });
    const any = tradeSearch({ ...search, needsAll: false }, 300).query;
    expect(any.stats[1]).toMatchObject({ type: "count", value: { min: 1 } });
    expect(any.filters.trade_filters.filters).toMatchObject({
      price: { min: 300 },
    });
  });

  it("counts what the listings have, in singular and plural", () => {
    const listed = [
      listing(1, "divine", [
        "Map contains 2 additional Rare Chests",
        "35% increased Gold found in Map",
      ]),
      listing(2, "divine", ["Map contains an additional Rare Chest"]),
    ];
    const counts = countMods("Ritual Tablet", listed);
    expect(Object.fromEntries(counts)).toEqual({
      "Map contains # additional Rare Chests": 2,
      "#% increased Gold found in Map": 1,
    });
  });

  it.each(TABLETS)("does not mix the modifiers of a %s", (kind) => {
    for (const { text } of modsOf(kind)) {
      const counts = countMods(kind, [
        listing(1, "divine", [text.replace("#", "7")]),
      ]);
      // An Overseer one can have more than one of the same things.
      const alike = (one: string) => one.replace(/ an | # /, " ").slice(0, -1);
      const others = [...counts.keys()].filter(
        (found) => !alike(found).startsWith(alike(text).slice(0, -2)),
      );
      expect(counts.get(text)).toBe(1);
      expect(others).toEqual([]);
    }
  });

  it("takes the cheapest, whatever its currency is", () => {
    const rates = { chaos: 10, exalted: 200 };
    const listed = [
      listing(1, "divine"),
      listing(20, "exalted"),
      listing(1, "mirror"),
    ];
    expect(lowestPrice(listed, rates)).toBe(0.1);
    expect(lowestPrice([listing(1, "mirror")], rates)).toBeNull();
  });
});
