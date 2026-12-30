import { describe, expect, it } from "vitest";
import { SPECIAL, TIERED } from "@ipc/essences";
import { CHANCES, adviseEssences } from "@/web/expedition/essences";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const COMMAND = "Greater Essence of Command";
const BODY = "Greater Essence of the Body";

/** Greater ones are worth 1, Perfect ones 5 and the special ones 20. */
function prices(changes: Record<string, number | undefined> = {}) {
  const all: Record<string, number | undefined> = {
    "Vaal Orb": 0.1,
    "Exalted Orb": 0.02,
  };
  for (const name of TIERED) {
    all[`Greater Essence of ${name}`] = 1;
    all[`Perfect Essence of ${name}`] = 5;
  }
  for (const name of SPECIAL) all[`Essence of ${name}`] = 20;
  Object.assign(all, changes);
  return (name: string) => all[name];
}

describe("adviseEssences", () => {
  it("adds up what the monster has", () => {
    const { total, essences } = adviseEssences(
      [COMMAND, BODY],
      false,
      prices({ [BODY]: 3 }),
    );
    expect(total).toBe(4);
    expect(essences[1]).toEqual({ name: BODY, value: 3 });
  });

  it("says what each result gives", () => {
    const { corrupting, exalting } = adviseEssences(
      [COMMAND, BODY],
      false,
      prices(),
    );
    expect(corrupting).toMatchObject({ add: 1, reroll: 0, upgrade: 4 });
    const gain = CHANCES.add + CHANCES.upgrade * 4 - 0.1;
    expect(sum(Object.values(CHANCES))).toBeCloseTo(1);
    expect(corrupting!.gain).toBeCloseTo(gain);
    expect(exalting).toBeCloseTo(0.98);
  });

  it("says how probable it is to end with more, and how much", () => {
    const { corrupting } = adviseEssences([COMMAND, BODY], false, prices());
    // With all of them at the same price, changing them only costs the orb.
    const chance = CHANCES.add + CHANCES.upgrade;
    expect(corrupting!.betterChance).toBeCloseTo(chance);
    expect(corrupting!.whenBetter).toBeCloseTo(
      (CHANCES.add * 0.9 + CHANCES.upgrade * 3.9) / chance,
    );
    expect(corrupting!.whenWorse).toBeCloseTo(-0.1);
  });

  it("counts the changes to something better", () => {
    // One of the 19 is worth more, and the monster has a cheap one.
    const { corrupting } = adviseEssences(
      [COMMAND],
      false,
      prices({ [BODY]: 30 }),
    );
    const chance = CHANCES.add + CHANCES.upgrade + CHANCES.reroll / 19;
    expect(corrupting!.betterChance).toBeCloseTo(chance);
  });

  it("names the best one that a Perfect one can become", () => {
    const names = ["Perfect Essence of Ruin", "Perfect Essence of the Body"];
    const { corrupting } = adviseEssences(
      names,
      false,
      prices({ "Essence of Insanity": 50 }),
    );
    expect(corrupting!.best).toEqual({ name: "Essence of Insanity", gain: 45 });
  });

  it("does not expect the ones that corrupting does not give", () => {
    const { corrupting } = adviseEssences(
      ["Perfect Essence of Ruin"],
      false,
      prices({ "Essence of the Breach": 500, "Essence of the Abyss": 500 }),
    );
    expect(corrupting!.upgrade).toBeCloseTo(15);
    expect(corrupting!.best!.gain).toBe(15);
  });

  it("works with as many as the game shows", () => {
    const names = TIERED.slice(0, 5).map(
      (name) => `Greater Essence of ${name}`,
    );
    const { corrupting } = adviseEssences(names, false, prices({ [BODY]: 20 }));
    // Each one is worth 2 on average, instead of 1.
    expect(corrupting!.reroll).toBeCloseTo(5, 1);
  });

  it("does not advise to lose an expensive one", () => {
    const { corrupting } = adviseEssences(
      [COMMAND, BODY],
      false,
      prices({ [BODY]: 30 }),
    );
    expect(corrupting!.reroll).toBeLessThan(-25);
    expect(corrupting!.gain).toBeLessThan(0);
  });

  it("takes the new one from the lowest tier of the monster", () => {
    const names = ["Perfect Essence of the Mind", COMMAND];
    const { corrupting } = adviseEssences(names, false, prices());
    expect(corrupting!.add).toBe(1);
    // To one of the special ones, and to a Perfect one
    expect(corrupting!.upgrade).toBeCloseTo((15 + 4) / 2);
  });

  it("does not advise on a corrupted one, or without all the prices", () => {
    const corrupted = adviseEssences([COMMAND], true, prices());
    expect(corrupted).toMatchObject({ total: 1, corrupting: null });
    expect(corrupted.exalting).toBeNull();
    const unread = adviseEssences([COMMAND, null], false, prices());
    expect(unread.corrupting).toBeNull();
    const without = prices({ [BODY]: undefined });
    expect(adviseEssences([BODY], false, without).corrupting).toBeNull();
  });
});
