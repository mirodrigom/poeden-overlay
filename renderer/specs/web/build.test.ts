import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ItemCategory } from "@/parser";
import { Host } from "@/web/background/IPC";
import {
  compareWithBuild,
  judge,
  rankSlots,
  slotsFor,
  type Preview,
} from "@/web/build/compare";

const preview = (over: Partial<Preview> = {}): Preview => ({
  slot: "Ring 1",
  item: "New",
  replaces: "Old",
  delta: {},
  requirementsShort: [],
  othersShort: [],
  notCounted: [],
  ...over,
});
const HIT = { TotalDPS: 1000, CombinedDPS: 1000, TotalDotDPS: 0 };
const verdictOf = (delta: Preview["delta"], now: object = HIT) =>
  judge(now, preview({ delta })).verdict;

describe("slotsFor", () => {
  const gear = (...ids: number[]) =>
    ids.map((itemId, i) => ({ slot: `Ring ${i + 1}`, itemId }));
  it("looks at both rings, or at the empty place if there is one", () => {
    expect(slotsFor(ItemCategory.Ring, "Ruby Ring", gear(1, 2))).toEqual([
      "Ring 1",
      "Ring 2",
    ]);
    expect(slotsFor(ItemCategory.Ring, "Ruby Ring", gear(1, 0))).toEqual([
      "Ring 2",
    ]);
  });
  it("uses the names of Path of Building", () => {
    expect(slotsFor(ItemCategory.BodyArmour, "", [])).toEqual(["Body Armour"]);
    expect(slotsFor(ItemCategory.Quiver, "", [])).toEqual(["Weapon 2"]);
    expect(slotsFor(ItemCategory.Flask, "Ultimate Mana Flask", [])).toEqual([
      "Flask 2",
    ]);
    expect(slotsFor(ItemCategory.Currency, "Divine Orb", [])).toEqual([]);
  });
});

describe("judge", () => {
  it("decides with the damage and the effective life", () => {
    const more = { CombinedDPS: { from: 1000, to: 1100 } };
    const less = { TotalEHP: { from: 5000, to: 4000 } };
    expect(verdictOf(more)).toBe("better");
    expect(verdictOf(less)).toBe("worse");
    expect(verdictOf({ ...more, ...less })).toBe("trade_off");
    expect(verdictOf({ TotalEHP: { from: 5000, to: 5010 } })).toBe("similar");
  });
  it("adds the damage over time when it is apart", () => {
    const now = { TotalDPS: 100, CombinedDPS: 100, TotalDotDPS: 900 };
    const { damage } = judge(
      now,
      preview({ delta: { TotalDotDPS: { from: 900, to: 1400 } } }),
    );
    expect(damage).toMatchObject({ from: 1000, to: 1500 });
  });
  it("sees when the skill can no longer be used", () => {
    const now = { TotalDPS: 100, CombinedDPS: 100, TotalDotDPS: 900 };
    const { damage } = judge(
      now,
      preview({
        delta: {
          CombinedDPS: { from: 100, to: 0 },
          TotalDotDPS: { from: 900, to: 0 },
        },
      }),
    );
    expect(damage?.to).toBe(0);
  });
  it("does not decide for a build of minions", () => {
    const now = { ...HIT, "Minion.CombinedDPS": 50_000 };
    expect(verdictOf({ TotalEHP: { from: 1, to: 2 } }, now)).toBe("unclear");
  });
  it("knows the item that is already there", () => {
    expect(judge(HIT, preview({ replaces: "New" })).verdict).toBe("equipped");
  });
  it("puts the best place first", () => {
    const at = (slot: string, to: number) =>
      judge(HIT, preview({ slot, delta: { TotalEHP: { from: 1000, to } } }));
    const slots = rankSlots([at("Ring 1", 900), at("Ring 2", 1200)]);
    expect(slots.map(({ slot }) => slot)).toEqual(["Ring 2", "Ring 1"]);
  });
});

describe("compareWithBuild", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });
  const sword = {
    category: ItemCategory.OneHandedSword,
    info: { refName: "Shortsword" },
  };
  function answer(replies: Record<string, (args: never) => object>) {
    // The one of the tests has no connection.
    Object.assign(Host, {
      pob: async (tool: string, _port: number, args: object) =>
        new Response(JSON.stringify(replies[tool](args as never))),
    });
  }
  const ok = (data: object) => () => ({ status: "ok", data });
  const base = {
    get_character: ok({ name: "Mine", level: 90, game: "poe2" }),
    get_items: ok({ slots: [] }),
    get_stats: ok({ stats: HIT }),
  };

  it("leaves out the place where it cannot go", async () => {
    answer({
      ...base,
      preview_item: ({ slot }: { slot: string }) =>
        slot === "Weapon 2"
          ? { status: "refused", message: "slot is not active" }
          : { status: "ok", data: preview({ slot }) },
    });
    const { build, slots } = await compareWithBuild(sword, "text", 7315);
    expect(build).toEqual({ name: "Mine", level: 90 });
    expect(slots.map(({ slot }) => slot)).toEqual(["Weapon 1"]);
  });

  it("says why it could not", async () => {
    const reasonOf = (replies: object) => {
      answer({ ...base, ...replies });
      return compareWithBuild(sword, "text", 7315).catch((e) => e.reason);
    };
    const refuse = (message: string) => () => ({ status: "refused", message });
    expect(
      await reasonOf({ get_character: () => ({ status: "unavailable" }) }),
    ).toBe("unavailable");
    expect(
      await reasonOf({ get_character: refuse("no build is loaded") }),
    ).toBe("no_build");
    expect(
      await reasonOf({
        get_character: ok({ name: "Old", level: 90, game: "poe1" }),
      }),
    ).toBe("other_game");
    expect(
      await reasonOf({ preview_item: refuse("could not parse the item") }),
    ).toBe("not_understood");
  });
});
