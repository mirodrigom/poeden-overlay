import { beforeEach, describe, expect, it } from "vitest";
import { AUGMENT_DATA_BY_TRADE_ID, init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import type { ParsedModifier } from "@/parser/advanced-mod-desc";
import { __testExports } from "@/parser/Parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions, makeCalcStat } from "@specs/helper";
import { Mageblood } from "@specs/Parser/items";
import { setupTests } from "@specs/vitest.setup";

beforeEach(async () => {
  setupTests();
  await init("en");
});

function check(text: string, opts = {}) {
  const item = parseClipboard(text)._unsafeUnwrap();
  const { presets, active } = createPresets(item, {
    ...createTestCreateOptions(),
    ...opts,
  });
  return { item, ...presets.find(({ id }) => id === active)! };
}

const tablet = (kind: string, mod: string) => `Item Class: Tablet
Rarity: Magic
Abounding ${kind}
--------
Item Level: 82
--------
{ Implicit Modifier }
10 uses remaining
--------
{ Suffix Modifier "of Compartments" (Tier: 1) }
${mod}
--------
Can be used in a personal Map Device to add modifiers to a Map.`;

describe("modifiers that Overseer Tablets have as their own", () => {
  it.each([
    ["Map contains 2(1-2) additional Strongboxes", "3040603554", "3240183538"],
    ["Map contains an additional Strongbox", "3040603554", "3240183538"],
    ["Map contains an additional Shrine", "3042527515", "1468737867"],
    ["Map contains an additional Essence", "2162684861", "395808938"],
  ])("%s", (mod, overseer, other) => {
    const idsOf = (kind: string) =>
      check(tablet(kind, mod)).stats.flatMap(({ tradeId }) => tradeId);
    expect(idsOf("Overseer Tablet")).toContain(`explicit.stat_${overseer}`);
    expect(idsOf("Breach Tablet")).toContain(`explicit.stat_${other}`);
  });
});

it("searches a unique by its Runemastered base", () => {
  const { item, filters, stats } = check(`Item Class: Helmets
Rarity: Unique
Abyssus
Runemastered Goliath Greathelm
--------
Armour: 300
--------
Item Level: 79
--------
{ Unique Modifier — Attribute }
+22(20-25) to all Attributes`);
  const { query } = createTradeRequest(filters, stats, item);
  expect(query.name).toBe("Abyssus");
  expect(query.type).toBe("Runemastered Goliath Greathelm");
});

describe("runes of an item that increases their effect", () => {
  const runesOf = (shown: number, increasedEffect?: number) =>
    __testExports
      .determineAugments(
        { info: { type: ModifierType.Augment } } as unknown as ParsedModifier,
        [
          makeCalcStat("#% increased Physical Damage", shown, {
            type: ModifierType.Augment,
          }),
        ],
        increasedEffect,
      )
      .map(({ refName }) => refName);

  it("finds the same ones each time", () => {
    const two = ["Greater Iron Rune", "Greater Iron Rune"];
    expect(runesOf(36)).toEqual(two);
    expect(runesOf(54, 50)).toEqual(two);
    expect(runesOf(54, 50)).toEqual(two);
    expect(runesOf(36)).toEqual(two);
  });

  it("keeps the decimals of a rune when nothing increases it", () => {
    const [id, { values }] = Object.entries(AUGMENT_DATA_BY_TRADE_ID)
      .flatMap(([id, all]) => (all ?? []).map((aug) => [id, aug] as const))
      .find(([, { values }]) => values.length === 1 && values[0] % 1)!;
    const calc = makeCalcStat("#% increased Physical Damage", values[0], {
      type: ModifierType.Augment,
    });
    const stat = {
      ...calc.stat,
      trade: { ids: { [ModifierType.Augment]: [id] } },
    };
    const found = __testExports.determineAugments(
      { info: { type: ModifierType.Augment } } as unknown as ParsedModifier,
      [{ ...calc, stat }],
    );
    expect(found).toHaveLength(1);
  });

  it("does not give up when one way needs too many", () => {
    expect(__testExports.modifiedBfs(8, [], [8, 1])).toEqual([8]);
  });
});

const WAYSTONE = `Item Class: Waystones
Rarity: Rare
Grim Route
Waystone (Tier 15)
--------
Waystone Tier: 15
--------
Item Level: 82
--------
{ Prefix Modifier "Abounding" (Tier: 1) }
30(25-35)% increased number of Rare Monsters
{ Suffix Modifier "of Exposure" (Tier: 1) }
-10(-12--9)% maximum Player Resistances
--------
Can be used in a Map Device, allowing you to enter a Map.`;

it("selects the modifiers of a waystone only if the player asked", () => {
  const explicit = (defaultAllSelected: boolean) =>
    check(WAYSTONE, { defaultAllSelected }).stats.filter(({ tradeId }) =>
      tradeId[0]?.startsWith("explicit."),
    );
  expect(explicit(false).length).toBeGreaterThan(0);
  expect(explicit(false).every((s) => s.disabled && s.hidden)).toBe(true);
  expect(explicit(true).every((s) => !s.disabled && !s.hidden)).toBe(true);
});

it("asks for two kinds of legacies when a Mageblood repeats two", () => {
  const { item, filters, stats } = check(
    Mageblood.rawText
      .replace("Legacy of Silver", "Legacy of Gold")
      .replace("Legacy of Quicksilver", "Legacy of Gold"),
  );
  const legacies = stats.filter(({ statRef }) => statRef === "Legacy of #");
  expect(legacies).toHaveLength(2);
  legacies[1].disabled = true;
  const count = createTradeRequest(filters, stats, item).query.stats.find(
    ({ type }) => type === "count",
  )!;
  expect(count.value).toEqual({ min: 2, max: 2 });
  expect(count.filters[0].value).toEqual({ min: 1, max: 3 });
});
