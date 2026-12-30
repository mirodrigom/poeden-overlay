import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  estimateGem,
  findRecipes,
  priceBook,
  sortOffers,
  toCurrency,
} from "@/web/expedition/remnants";
import { RECIPES } from "@/web/expedition/recipes";

const names = (slots: number, slot: number, rune: string) =>
  findRecipes(slots, [{ slot, rune }]).map(({ reward }) => reward);

describe("findRecipes", () => {
  // What the book of the game showed for three real remnants
  it("gives the recipe of a remnant with one", () => {
    expect(names(6, 6, "Power")).toEqual(["Olroth's Saga"]);
  });
  it("gives the discovered and the undiscovered ones", () => {
    const sizes = findRecipes(6, [{ slot: 2, rune: "Rebirth" }]).map(
      ({ runes }) => runes.length,
    );
    expect(sizes.sort()).toEqual([3, 3, 3, 3, 3, 4, 4, 5, 5, 6]);
    expect(names(6, 2, "Rebirth")).toContain("Orb of Alchemy");
  });
  it("gives the ones of 5 slots", () => {
    expect(names(5, 4, "Bloodletting")).toEqual(
      expect.arrayContaining(["Thaumaturgic Flux (Level 19)", "Orb of Chance"]),
    );
  });

  it("needs all the runes", () => {
    const runes = [
      { slot: 1, rune: "Celestial" },
      { slot: 4, rune: "Bloodletting" },
      { slot: 5, rune: "Rebirth" },
    ];
    expect(findRecipes(5, runes).map(({ reward }) => reward)).toEqual([
      "Orb of Chance",
    ]);
  });

  it("uses the level of the area", () => {
    const flux = (level?: number) =>
      findRecipes(3, [{ slot: 1, rune: "Earth" }], level)
        .map(({ reward }) => reward)
        .filter((reward) => reward.includes("Flux"));
    expect(flux()).toEqual(["Thaumaturgic Flux (Level 18)"]);
    expect(flux(60)).toEqual(["Thaumaturgic Flux (Level 14)"]);
  });

  it("agrees with the table of Exiled Exchange 2", () => {
    const file = new URL("../../public/data/remnants.json", import.meta.url);
    const { recipes, rewards } = JSON.parse(readFileSync(file, "utf8")) as {
      recipes: Record<string, number[]>;
      rewards: Array<{ refReward: string; id: string }>;
    };
    const missing: string[] = [];
    for (const [key, indexes] of Object.entries(recipes)) {
      const [rune, slot, slots] = key.split("|");
      const ours = RECIPES.filter(
        ({ runes }) => runes[+slot - 1] === rune && runes.length <= +slots,
      ).map(({ reward }) => reward);
      for (const i of indexes) {
        const { refReward } = rewards[i];
        // Two that it names in another way
        if (["Refutation", "Rune of Acrobatics"].includes(refReward)) continue;
        // It leaves out the level of some gems.
        const isOurs = ours.some((reward) => reward.startsWith(refReward));
        if (!isOurs) missing.push(`${key} ${refReward}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("estimateGem", () => {
  it("gives the level that the book leaves out", () => {
    expect(estimateGem("Uncut Spirit Gem")).toBe("Uncut Spirit Gem (Level 18)");
    expect(estimateGem("Uncut Skill Gem", 60)).toBe(
      "Uncut Skill Gem (Level 14)",
    );
  });
  it("leaves the other rewards as they are", () => {
    expect(estimateGem("Uncut Spirit Gem (Level 19)")).toBeNull();
    expect(estimateGem("Uncut Support Gem")).toBeNull();
    expect(estimateGem("Orb of Chance")).toBeNull();
  });
});

describe("sortOffers", () => {
  it("counts the units, and leaves the ones without a price at the end", () => {
    const recipe = (reward: string, count: number) => ({
      reward,
      count,
      runes: [],
    });
    const prices: Record<string, number> = { A: 1, B: 0.4 };
    const offers = sortOffers(
      [recipe("?", 1), recipe("A", 1), recipe("B", 3)],
      (reward) => prices[reward],
    );
    expect(offers.map(({ recipe }) => recipe.reward)).toEqual(["B", "A", "?"]);
    expect(offers[2].value).toBeNull();
  });
});

describe("toCurrency", () => {
  const rates = { chaos: 24, exalted: 180 };
  it("uses the most valuable orb that gives 1 or more", () => {
    expect(toCurrency(2, rates).currency).toBe("divine");
    expect(toCurrency(0.5, rates)).toEqual({ amount: 12, currency: "chaos" });
    expect(toCurrency(0.01, rates).currency).toBe("exalted");
  });
  it("uses the cheapest one for what is worth less", () => {
    expect(toCurrency(0.001, rates).currency).toBe("exalted");
    expect(toCurrency(0.001, { chaos: 500, exalted: 100 }).currency).toBe(
      "chaos",
    );
  });
  it("works without rates", () => {
    expect(toCurrency(0.1, {})).toEqual({ amount: 0.1, currency: "divine" });
  });
});

describe("priceBook", () => {
  const box = { x: 0, y: 0, width: 1, height: 1 };
  const priced = (rows: Array<Array<string | null>>) =>
    priceBook(
      rows.map((runes) => ({ runes, known: runes[0] ? 2 : undefined, box })),
      () => 1,
    ).map(({ offers }) => offers.map(({ recipe }) => recipe.reward));

  it("finds the recipe of each row", () => {
    expect(
      priced([
        ["Rage", "Vision", "Bloodletting", "Moon", "Time", "Wisdom"],
        ["Oath", "Cyclonic", "Momentum", "Moon", "Opulent", "Bloodletting"],
      ]),
    ).toEqual([["Medved's Saga"], ["Greater Regal Orb"]]);
  });

  it("says what an undiscovered one can be, by its size", () => {
    const [first, six, three] = priced([
      ["Adaptive", "Rebirth", "Prismatic"],
      Array(6).fill(null),
      Array(3).fill(null),
    ]);
    expect(first).toEqual(["Orb of Alchemy"]);
    expect(six).toEqual(["Sovereign Alloy"]);
    expect(three).toHaveLength(4);
    expect(three).not.toContain("Orb of Alchemy");
  });
});
