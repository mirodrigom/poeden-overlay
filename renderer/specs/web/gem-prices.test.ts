import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { gemOf, gemSearch } from "@/web/expedition/gem-prices";
import { RECIPES } from "@/web/expedition/recipes";

describe("gems of Expedition", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("knows which rewards are gems, and their level", () => {
    expect(gemOf("Conductive Runes (Level 20)")).toEqual({
      name: "Conductive Runes",
      level: 20,
    });
    expect(gemOf("Concussive Runes")).toEqual({
      name: "Concussive Runes",
      level: null,
    });
    expect(gemOf("Verisium Pile")).toBeNull();
    expect(gemOf("Orb of Annulment")).toBeNull();
    expect(gemOf("Thaumaturgic Flux (Level 20)")).toBeNull();
  });

  it("knows all the rewards of level 20", () => {
    const rewards = RECIPES.map(({ reward }) => reward).filter(
      (reward) => /\(Level 20\)$/.test(reward) && !/Flux|Uncut/.test(reward),
    );
    expect(rewards.length).toBeGreaterThan(5);
    expect(rewards.filter((reward) => !gemOf(reward))).toEqual([]);
  });

  it("searches for the level of the reward", () => {
    const { query } = gemSearch({ name: "Repulsion", level: 20 });
    expect(query.type).toBe("Repulsion");
    expect(query.filters.misc_filters.filters.gem_level).toEqual({ min: 20 });
    expect(
      gemSearch({ name: "Concussive Runes", level: null }).query.filters
        .misc_filters.filters,
    ).not.toHaveProperty("gem_level");
  });
});
