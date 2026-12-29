import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultConfigMock, setupTests } from "@specs/vitest.setup";
import { loadData } from "@/poe1/data";
import { ItemCategory, ItemRarity, parseClipboard } from "@/poe1/parser";
import { categoriesOf, findPrice, pickRow, type Poe1Row } from "@/poe1/prices";
import { createPresets } from "@/poe1/price-check/filters/create-presets";
import {
  createBulkRequest,
  createTradeRequest,
} from "@/poe1/price-check/trade-request";
import { Host } from "@/web/background/IPC";
import { ratesFromAny } from "@/web/background/Prices";
import { inCurrencies } from "@/web/price-check/compact-price";
import { tradeSiteLink } from "@/web/price-check/trade/common";

const RING = `Item Class: Rings
Rarity: Rare
Doom Turn
Amethyst Ring
--------
Requirements:
Level: 60
--------
Item Level: 85
--------
{ Implicit Modifier — Chaos, Resistance }
+20(17-23)% to Chaos Resistance
--------
{ Prefix Modifier "Rapturous" (Tier: 1) — Life }
+75(70-79) to maximum Life
{ Suffix Modifier "of the Volcano" (Tier: 3) — Elemental, Fire, Resistance }
+38(36-41)% to Fire Resistance
{ Suffix Modifier "of the Polar Bear" (Tier: 3) — Elemental, Cold, Resistance }
+37(36-41)% to Cold Resistance`;

const TABULA = `Item Class: Body Armours
Rarity: Unique
Tabula Rasa
Simple Robe
--------
Sockets: W-W-W-W-W-W
--------
Item Level: 68
--------
{ Unique Modifier }
Item has no Level requirement — Unscalable Value`;

const GEM = `Item Class: Skill Gems
Rarity: Gem
Grace
--------
Aura, Spell, AoE, Duration
Level: 21 (Max)
Quality: +20% (augmented)
--------
Requirements:
Level: 72
Dex: 159
--------
Casts an aura that grants evasion to you and your allies.
--------
Place into an item socket of the right colour to gain this skill. Right click to remove from a socket.
--------
Corrupted`;

const CHAOS = `Item Class: Stackable Currency
Rarity: Currency
Chaos Orb
--------
Stack Size: 12/20
--------
Reforges a rare item with new random modifiers
--------
Right click this item then left click a rare item to apply it.`;

const parse = (text: string) => parseClipboard(text)._unsafeUnwrap();
const presetOf = (text: string) => {
  const { presets, active } = createPresets(parse(text), {
    league: "Covens",
    listingType: "securable",
    collapseListings: "api",
    activateStockFilter: false,
    searchStatRange: 10,
    useEn: true,
    currency: null,
  });
  return presets.find(({ id }) => id === active)!;
};
const row = (over: Partial<Poe1Row>): Poe1Row => ({
  name: "Tabula Rasa",
  variant: null,
  baseType: null,
  itemLevel: null,
  links: null,
  corrupted: false,
  chaosValue: 5,
  exaltedValue: 5,
  divineValue: 0.03,
  change7d: 2,
  detailsId: "id",
  ...over,
});

beforeEach(async () => {
  setupTests();
  defaultConfigMock({ game: "poe1" });
  await loadData("en");
});

describe("items of Path of Exile 1", () => {
  it("reads a rare and searches for its stats", () => {
    const item = parse(RING);
    expect(item).toMatchObject({
      rarity: ItemRarity.Rare,
      category: ItemCategory.Ring,
      itemLevel: 85,
      unknownModifiers: [],
    });
    const { filters, stats } = presetOf(RING);
    expect(stats.length).toBeGreaterThan(0);
    const { query } = createTradeRequest(filters, stats);
    expect(query.status.option).toBe("securable");
    expect(query.filters.type_filters?.filters.category?.option).toBe(
      "accessory.ring",
    );
    const ids = query.stats.flatMap((group) => group.filters.map((f) => f.id));
    expect(ids).toContain("pseudo.pseudo_total_life");
  });

  it("reads the six links of a unique", () => {
    expect(parse(TABULA)).toMatchObject({
      rarity: ItemRarity.Unique,
      sockets: { linked: 6 },
    });
    const { filters, stats } = presetOf(TABULA);
    const { query } = createTradeRequest(filters, stats);
    expect(query).toMatchObject({
      name: "Tabula Rasa",
      type: "Simple Robe",
    });
  });

  it("asks the exchange for currency", () => {
    const item = parse(CHAOS);
    const body = createBulkRequest(presetOf(CHAOS).filters, item, ["divine"]);
    expect(body.query).toMatchObject({
      want: ["chaos"],
      have: ["divine"],
      status: { option: "online" },
    });
  });

  it("opens the trade of its game", () => {
    expect(tradeSiteLink("search", "Hardcore Covens", {}, "poe1")).toBe(
      "https://www.pathofexile.com/trade/search/Hardcore%20Covens?q=%7B%7D",
    );
  });
});

describe("prices of Path of Exile 1", () => {
  it("takes the row with the same links", () => {
    const rows = [
      row({ chaosValue: 1 }),
      row({ links: 6, chaosValue: 9 }),
      row({ name: "Foulborn Tabula Rasa", links: 6, chaosValue: 90 }),
    ];
    expect(pickRow(parse(TABULA), rows)!.chaosValue).toBe(9);
    const plain = parse(TABULA.replace("W-W-W-W-W-W", "W W-W"));
    expect(pickRow(plain, rows)!.chaosValue).toBe(1);
  });

  it("does not guess between variants it does not know", () => {
    const rows = [row({ variant: "A" }), row({ variant: "B" })];
    expect(pickRow(parse(TABULA), rows)).toBeUndefined();
  });

  it("takes the level and the quality of a gem", () => {
    const gem = parse(GEM);
    const rows = ["1", "20/20", "21c", "21/20c"].map((variant, i) =>
      row({ name: "Grace", variant, chaosValue: i + 1 }),
    );
    expect(categoriesOf(gem)[0].key).toBe("skillGem");
    expect(pickRow(gem, rows)!.variant).toBe("21/20c");
  });

  it("asks PoEden by name, once", async () => {
    const answer = async () =>
      new Response(JSON.stringify({ data: { prices: [row({ links: 6 })] } }));
    Host.poeden = vi.fn(answer);
    const item = parse(TABULA);
    const price = await findPrice(item, "Hardcore Covens", 200);
    await findPrice(item, "Hardcore Covens", 200);
    expect(price).toEqual({
      primaryValue: 5 / 200,
      change7d: 2,
      url: "https://poe.ninja/poe1/economy/covenshc/unique-armours/id",
    });
    expect(Host.poeden).toHaveBeenCalledTimes(1);
    const url = String(vi.mocked(Host.poeden).mock.calls[0][0]);
    expect(url).toContain("realm=poe1");
    expect(url).toContain("category=uniqueArmour");
    expect(url).toContain("q=Tabula+Rasa");
  });

  it("knows the rates without a row for the Divine Orb", () => {
    const rates = ratesFromAny([
      row({ chaosValue: 15.4, divineValue: 0.0789, exaltedValue: 14.67 }),
      row({ chaosValue: 1, divineValue: 0.01 }),
    ])!;
    expect(rates.chaos).toBeCloseTo(195.2, 0);
    expect(inCurrencies(0.5, rates, "poe1")[0].currency).toBe("chaos");
    expect(ratesFromAny([])).toBeUndefined();
  });
});
