import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { isPricedByStats } from "@/web/price-check/trends/getDetailsId";

const tablet = (rarity: string, mods: string) => {
  const item = parseClipboard(`Item Class: Tablet
Rarity: ${rarity}
${rarity === "Rare" ? "Planar Challenge\nRitual Tablet" : "Ritual Tablet"}
--------
Item Level: 80
--------
{ Implicit Modifier }
Adds Ritual Altars to a Map
10 uses remaining
${mods}--------
Can be used in a personal Map Device to add modifiers to a Map.
`);
  return item._unsafeUnwrap();
};

const RARE = `--------
{ Prefix Modifier "Teeming" (Tier: 1) }
Map has 30(25-70)% increased Magic Monsters
{ Prefix Modifier "Breeding" (Tier: 1) }
6(4-7)% increased Pack Size in Map
{ Suffix Modifier "of Omens" (Tier: 1) }
Ritual Favours in Map have 50(35-70)% increased chance to be Omens
`;

describe("tablets", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("are priced by their modifiers, if they have any", () => {
    expect(isPricedByStats(tablet("Rare", RARE))).toBe(true);
    expect(isPricedByStats(tablet("Normal", ""))).toBe(false);
  });

  it("are searched with their modifiers and uses", () => {
    const item = tablet("Rare", RARE);
    const { presets } = createPresets(item, {
      league: "Standard",
      currency: null,
      listingType: "securable",
      collapseListings: "api",
      activateStockFilter: false,
      searchStatRange: 10,
      useEn: true,
      defaultAllSelected: false,
    });
    const [{ filters, stats }] = presets;
    const on = stats.filter(({ disabled }) => !disabled);
    expect(on.map(({ statRef }) => statRef).sort()).toEqual([
      "# uses remaining",
      "#% increased Pack Size in Map",
      "Map has #% increased Magic Monsters",
      "Ritual Favours in Map have #% increased chance to be Omens",
    ]);
    const { query } = createTradeRequest(filters, stats, item);
    expect(query.type).toBe("Ritual Tablet");
    expect(
      query.stats[0].filters.map(({ value }) => value?.min).sort(),
    ).toEqual([10, 27, 45, 5]);
  });
});
