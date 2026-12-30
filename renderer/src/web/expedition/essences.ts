import { FROM_CORRUPTION, TIERED } from "@ipc/essences";

const TIERS = ["Lesser ", "", "Greater ", "Perfect "];

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * What a Vaal Orb does to an imprisoned monster. The game does not publish the
 * chances. The community wiki has approximate ones
 * (https://www.poe2wiki.net/wiki/Corrupted, 2026-12-30), without saying from
 * how many tries, and the corruptions
 * that players sent us do not fit all of them, so both count. The wiki does as
 * much as `WIKI_WEIGHT` corruptions.
 */
const WIKI = { add: 0.25, reroll: 0.35, upgrade: 0.01, same: 0.39 };
const WIKI_WEIGHT = 10;
/**
 * One that did two things counts once, for the less usual of them. Nobody can
 * send a picture of a monster that is released, so these only say how the
 * other results compare, and `same` is the one of the wiki.
 */
const SEEN = { add: 3, reroll: 1, upgrade: 2 };

const chanceOf = (result: keyof typeof SEEN) => {
  const changed = 1 - WIKI.same;
  const weight = changed * WIKI_WEIGHT;
  return (
    (changed * (WIKI[result] * WIKI_WEIGHT + SEEN[result])) /
    (weight + sum(Object.values(SEEN)))
  );
};

type PriceOf = (name: string) => number | undefined;

export interface EssenceAdvice {
  essences: Array<{ name: string | null; value: number | null }>;
  /** Of the ones with a price. All the values are in divines. */
  total: number;
  /** `null` if it is corrupted already, or without all the prices */
  corrupting: {
    add: number;
    reroll: number;
    upgrade: number;
    cost: number;
    /** On average, without the cost of the orb */
    gain: number;
    /** From 0 to 1, of ending with more than now, the orb included */
    betterChance: number;
    /** On average, when it ends with more and when it does not */
    whenBetter: number;
    whenWorse: number;
    /** The best essence that one of them can become by going up a tier */
    best: { name: string; gain: number } | null;
  } | null;
  /** What adding one with an Exalted Orb gives, without the cost of the orb */
  exalting: number | null;
}

export const CHANCES = {
  add: chanceOf("add"),
  reroll: chanceOf("reroll"),
  upgrade: chanceOf("upgrade"),
  /** The monster is released with the same essences, or nothing happens. */
  same: WIKI.same,
};

/** Position in `TIERS`, or -1 for the ones that only have one tier */
function tierOf(name: string): number {
  return TIERS.findIndex((prefix) =>
    TIERED.some((essence) => name === `${prefix}Essence of ${essence}`),
  );
}

const mean = (values: number[]) =>
  values.length ? sum(values) / values.length : null;

/** The essences of a tier with a price: any of them can come out. */
function pricesOf(tier: number, priceOf: PriceOf) {
  const names =
    tier < 0
      ? FROM_CORRUPTION.map((name) => `Essence of ${name}`)
      : TIERED.map((name) => `${TIERS[tier]}Essence of ${name}`);
  return names.flatMap((name) => {
    const value = priceOf(name);
    return value == null ? [] : [{ name, value }];
  });
}

/** What an essence can be after going up a tier */
function upgradesOf(name: string, tier: number, priceOf: PriceOf) {
  if (tier < 0) return [];
  // After the last tier, it is one of the four of the corruption.
  if (tier === TIERS.length - 1) return pricesOf(-1, priceOf);
  const better = TIERS[tier + 1] + name.slice(TIERS[tier].length);
  const value = priceOf(better);
  return value == null ? [] : [{ name: better, value }];
}

interface Result {
  chance: number;
  /** What the monster has after it, minus what it had */
  change: number;
}

/** With the same chance for each one */
const share = (chance: number, changes: number[]): Result[] =>
  changes.map((change) => ({ chance: chance / changes.length, change }));

/** More than this many combinations are put together in groups. */
const MAX_COMBINATIONS = 4000;

/** All that the monster can have when every essence changes */
function combine(options: number[][]): number[] {
  let sums = [0];
  for (const values of options) {
    sums = sums.flatMap((a) => values.map((b) => a + b));
    if (sums.length <= MAX_COMBINATIONS) continue;
    sums.sort((a, b) => a - b);
    const size = Math.ceil(sums.length / MAX_COMBINATIONS);
    const groups: number[] = [];
    // The last one can be smaller, which hardly changes the result.
    for (let i = 0; i < sums.length; i += size) {
      groups.push(mean(sums.slice(i, i + size))!);
    }
    sums = groups;
  }
  return sums;
}

export function adviseEssences(
  names: ReadonlyArray<string | null>,
  isCorrupted: boolean,
  priceOf: PriceOf,
): EssenceAdvice {
  const essences = names.map((name) => ({
    name,
    value: (name && priceOf(name)) || null,
  }));
  const advice: EssenceAdvice = {
    essences,
    total: sum(essences.map(({ value }) => value ?? 0)),
    corrupting: null,
    exalting: null,
  };
  if (isCorrupted) return advice;

  const tiers = names.map((name) => (name ? tierOf(name) : -1));
  const common = tiers.filter((tier) => tier >= 0);
  // The new one is at least as good as the worst that the monster has.
  const added = pricesOf(common.length ? Math.min(...common) : 2, priceOf).map(
    ({ value }) => value,
  );
  const exalted = priceOf("Exalted Orb");
  if (added.length && exalted != null) {
    advice.exalting = mean(added)! - exalted;
  }

  const cost = priceOf("Vaal Orb");
  const isComplete = essences.every(({ value }) => value !== null);
  if (!added.length || cost == null || !isComplete) return advice;

  const { total } = advice;
  const rerolled = combine(
    tiers.map((tier) => pricesOf(tier, priceOf).map(({ value }) => value)),
  ).map((value) => value - total);
  const upgrades = essences.map(({ name, value }, i) =>
    upgradesOf(name!, tiers[i], priceOf).map((next) => ({
      name: next.name,
      gain: next.value - value!,
    })),
  );
  const upgraded = upgrades.flatMap((options) =>
    share(
      1 / upgrades.length,
      options.length ? options.map(({ gain }) => gain) : [0],
    ),
  );
  const results: Result[] = [
    ...share(CHANCES.add, added),
    ...share(CHANCES.reroll, rerolled),
    ...upgraded.map(({ chance, change }) => ({
      chance: chance * CHANCES.upgrade,
      change,
    })),
    { chance: CHANCES.same, change: 0 },
  ].map(({ chance, change }) => ({ chance, change: change - cost }));

  const average = (list: Result[]) => {
    const chance = sum(list.map((result) => result.chance));
    const change = sum(list.map((result) => result.chance * result.change));
    return { chance, change: chance ? change / chance : 0 };
  };
  const better = average(results.filter(({ change }) => change > 0));
  const worse = average(results.filter(({ change }) => change <= 0));
  const [best] = upgrades.flat().sort((a, b) => b.gain - a.gain);
  advice.corrupting = {
    add: mean(added)!,
    reroll: mean(rerolled)!,
    upgrade: average(upgraded).change,
    cost,
    gain: average(results).change,
    betterChance: better.chance,
    whenBetter: better.change,
    whenWorse: worse.change,
    best: best?.gain > 0 ? best : null,
  };
  return advice;
}
