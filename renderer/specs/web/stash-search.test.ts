import { describe, expect, it } from "vitest";
import {
  atLeast,
  modsOf,
  TABLETS,
  VENDOR,
  VENDOR_USUAL,
  WAYSTONES,
  MAX_LENGTH,
  writeSearch,
} from "@/web/stash-search/search-text";

/** As the game does it */
function finds(search: string, lines: string[]) {
  const terms = search.match(/"[^"]*"|\S+/g)!.map((s) => s.replaceAll('"', ""));
  return terms.every((term) => {
    const isWanted = !term.startsWith("!");
    const expression = new RegExp(isWanted ? term : term.slice(1), "i");
    return lines.some((line) => expression.test(line)) === isWanted;
  });
}

const fill = (text: string, value: number) =>
  text.replaceAll("#", String(value));

describe("atLeast", () => {
  it("takes the numbers from the minimum, and no others", () => {
    for (let min = 1; min <= 120; min++) {
      const expression = new RegExp(`^${atLeast(min, 999)}$`);
      for (let n = 0; n <= 999; n++) {
        expect(expression.test(String(n)), `${n} >= ${min}`).toBe(n >= min);
      }
    }
  });
});

describe("writeSearch", () => {
  const kinds = [WAYSTONES, ...TABLETS, VENDOR];
  const nameOf = (kind: string) =>
    kind === WAYSTONES ? "Waystone (Tier 15)" : kind;

  it.each(kinds)("finds each modifier of a %s and no other", (kind) => {
    const mods = modsOf(kind);
    for (const { text, max } of mods) {
      for (const min of max ? [null, Math.ceil(max * 0.75)] : [null]) {
        const search = writeSearch({
          kind,
          min: null,
          needsAll: false,
          wishes: [{ text, min, isWanted: true }],
        });
        const has = (line: string, value: number) =>
          finds(search, [nameOf(kind), fill(line, value)]);
        expect(has(text, max ?? 1), search).toBe(true);
        if (min) expect(has(text, min), search).toBe(true);
        if (min && min > 1) expect(has(text, min - 1), search).toBe(false);
        for (const other of mods) {
          if (other.text === text) continue;
          expect(
            has(other.text, other.max ?? 1),
            `${search}: ${other.text}`,
          ).toBe(false);
        }
      }
    }
  });

  const overseer = "Overseer Tablet";
  const quantity = "#% increased Quantity of Items dropped by Map Bosses";
  const rarity = "#% increased Rarity of Items dropped by Map Bosses";
  const search = (options: object) =>
    writeSearch({
      kind: overseer,
      min: 8,
      needsAll: false,
      wishes: [],
      ...options,
    });
  const tablet = (uses: number, ...lines: string[]) => [
    overseer,
    `${uses} uses remaining`,
    ...lines,
  ];

  it("asks for the uses left", () => {
    expect(finds(search({}), tablet(8))).toBe(true);
    expect(finds(search({}), tablet(10))).toBe(true);
    expect(finds(search({}), tablet(7))).toBe(false);
  });

  it("asks for all of the modifiers, or for any of them", () => {
    const wishes = [
      { text: quantity, min: 15, isWanted: true },
      { text: rarity, min: 45, isWanted: true },
    ];
    const one = tablet(10, fill(quantity, 16));
    const both = [...one, fill(rarity, 50)];
    expect(finds(search({ wishes }), one)).toBe(true);
    expect(finds(search({ wishes, needsAll: true }), one)).toBe(false);
    expect(finds(search({ wishes, needsAll: true }), both)).toBe(true);
    expect(search({ wishes, needsAll: true }).length).toBeLessThan(250);
  });

  it("leaves out what is not wanted, whatever its number is", () => {
    const wishes = [
      { text: "-#% maximum Player Resistances", min: 9, isWanted: false },
      { text: "Corrupted", min: null, isWanted: false },
    ];
    const text = writeSearch({
      kind: WAYSTONES,
      min: 14,
      needsAll: true,
      wishes,
    });
    const waystone = (tier: number, ...lines: string[]) =>
      finds(text, [`Waystone (Tier ${tier})`, ...lines]);
    expect(waystone(15)).toBe(true);
    expect(waystone(16, "Area has patches of Chilled Ground")).toBe(true);
    expect(waystone(13)).toBe(false);
    expect(waystone(15, "-3% maximum Player Resistances")).toBe(false);
    expect(waystone(15, "Corrupted")).toBe(false);
  });

  it("finds what a vendor sells, without the other lines of the item", () => {
    const text = writeSearch({
      kind: VENDOR,
      min: null,
      needsAll: false,
      wishes: VENDOR_USUAL.map((name) => ({
        text: name,
        min: null,
        isWanted: true,
      })),
    });
    expect(text.length).toBeLessThan(MAX_LENGTH);
    const plain = [
      "Rawhide Boots",
      "Evasion Rating: 11",
      "Requires Level 12, 20 Dex",
      "+5% to Maximum Fire Resistance",
      "+12 to Accuracy Rating",
      "7 Life Regeneration per second",
      "Minions have 10% increased maximum Life",
    ];
    expect(finds(text, plain)).toBe(false);
    for (const line of [
      "10% increased Movement Speed",
      "+22 to maximum Life",
      "+9% to Lightning Resistance",
    ]) {
      expect(finds(text, [...plain, line]), line).toBe(true);
    }
  });

  it("searches for nothing in a vendor if nothing is chosen", () => {
    const empty = { min: null, needsAll: false, wishes: [] };
    expect(writeSearch({ kind: VENDOR, ...empty })).toBe("");
  });
});
