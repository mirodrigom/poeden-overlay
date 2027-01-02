import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, STATS_ITERATOR } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { decisionOf, DEFAULT_DECISIONS } from "@/web/map-check/common";
import { withoutOldDefaults } from "@/web/map-check/old-defaults";
import { prepareMapStats } from "@/web/map-check/prepare-map-stats";

const WAYSTONE = `Item Class: Waystones
Rarity: Rare
Blighted Journey
Waystone (Tier 15)
--------
Item Level: 79
--------
{ Prefix Modifier "Test" (Tier: 1) }
Monster Damage Penetrates 15% Elemental Resistances
{ Prefix Modifier "Test" (Tier: 1) }
Monsters deal 20% of Damage as Extra Fire
{ Suffix Modifier "of Test" (Tier: 1) }
-10% maximum Player Resistances
{ Suffix Modifier "of Test" (Tier: 1) }
Monsters have 50% increased Stun Buildup
--------
Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.
`;

describe("waystone modifiers", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("knows all the stats that come marked", () => {
    const refs = new Set<string>();
    for (const { ref } of STATS_ITERATOR("")) refs.add(ref);
    expect(Object.keys(DEFAULT_DECISIONS).filter((x) => !refs.has(x))).toEqual(
      [],
    );
  });

  it("marks the dangerous ones of a waystone", () => {
    const item = parseClipboard(WAYSTONE)._unsafeUnwrap();
    const stats = prepareMapStats(item);
    const marks = stats.map(({ matcher, ref }) =>
      decisionOf([], { matchStr: matcher, ref }, 1),
    );
    expect(marks.sort()).toEqual(["-", "d", "d", "w"]);
  });

  it("listens to the player first, in each profile", () => {
    const ref = "#% increased Monster Damage";
    const stat = { matchStr: ref, ref };
    const chosen = [{ matcher: ref, decision: "s-g" }];
    expect(decisionOf(chosen, stat, 1)).toBe("s");
    expect(decisionOf(chosen, stat, 2)).toBe("w");
    expect(decisionOf(chosen, stat, 3)).toBe("g");
  });

  it("forgets the marks that came from Path of Exile 1", () => {
    const old = [
      { matcher: "#% maximum Player Resistances", decision: "w--" },
      { matcher: "Monsters reflect #% of Physical Damage", decision: "d--" },
      { matcher: "Monsters reflect #% of Elemental Damage", decision: "d--" },
      { matcher: "Area contains two Unique Bosses", decision: "g--" },
    ];
    const mine = { matcher: "#% increased Monster Damage", decision: "g--" };
    expect(withoutOldDefaults([...old, mine])).toEqual([mine]);

    const refs = new Set<string>();
    for (const { ref } of STATS_ITERATOR("")) refs.add(ref);
    expect(old.slice(1).filter((x) => refs.has(x.matcher))).toEqual([]);
  });

  it("keeps what the player chose, also in other languages", () => {
    const chosen = [
      { matcher: "#% maximum Player Resistances", decision: "w--" },
      { matcher: "Texto de otro idioma", decision: "d--" },
    ];
    expect(withoutOldDefaults(chosen)).toEqual(chosen);
  });
});
