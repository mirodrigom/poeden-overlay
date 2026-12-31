import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";

const jewel = (affinities: string[]) =>
  parseClipboard(`Item Class: Jewels
Rarity: Unique
Pale Sovereign's Demand
Diamond
--------
Limited to: 1
--------
Item Level: 82
--------
${affinities
  .map(
    (name) =>
      `{ Unique Modifier }\nGrants ${name} Affinity(...) — Unscalable Value\n`,
  )
  .join("")}--------
Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.
`)._unsafeUnwrap();

function search(affinities: string[], defaultAllSelected = false) {
  const item = jewel(affinities);
  expect(item.unknownModifiers).toEqual([]);
  const { presets } = createPresets(item, {
    league: "Standard",
    currency: null,
    listingType: "securable",
    collapseListings: "api",
    activateStockFilter: false,
    searchStatRange: 10,
    useEn: true,
    defaultAllSelected,
  });
  const [{ filters, stats }] = presets;
  const { query } = createTradeRequest(filters, stats, item);
  expect(query.name).toBe("Pale Sovereign's Demand");
  return {
    texts: stats.map(({ text }) => text),
    ids: query.stats.flatMap((group) =>
      group.filters.filter(({ disabled }) => !disabled).map(({ id }) => id),
    ),
  };
}

const ALL = ["Lesser Anima", "Moderate Satiety", "Greater Wasting"];

describe("Pale Sovereign's Demand", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("is searched by its Greater Affinity", () => {
    const { texts, ids } = search(ALL);
    expect(texts).toEqual(
      expect.arrayContaining(ALL.map((name) => `Grants ${name} Affinity`)),
    );
    expect(ids).toEqual(["explicit.stat_2541588780|18"]);
  });

  it("is searched by the Moderate one if it has no Greater one", () => {
    expect(search(ALL.slice(0, 2)).ids).toEqual([
      "explicit.stat_3850797892|27",
    ]);
  });

  it("can be searched by all of them", () => {
    expect(search(ALL, true).ids.sort()).toEqual([
      "explicit.stat_1867001943|8",
      "explicit.stat_2541588780|18",
      "explicit.stat_3850797892|27",
    ]);
  });
});
