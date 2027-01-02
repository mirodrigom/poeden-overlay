import type { MapCheckStat } from "./common";

/** Came marked from the program for Path of Exile 1. They are not in the 2. */
const POE1_ONLY = new Set([
  "Monsters reflect #% of Physical Damage",
  "Monsters reflect #% of Elemental Damage",
  "Area contains two Unique Bosses",
]);

/**
 * Removes the choices that nobody made: they came with the first versions.
 * By name, and not all the unknown ones, because those of a player who changed
 * the language are also unknown.
 */
export function withoutOldDefaults(
  selectedStats: readonly MapCheckStat[],
): MapCheckStat[] {
  const kept = selectedStats.filter(({ matcher }) => !POE1_ONLY.has(matcher));
  const isUntouched = selectedStats.length - kept.length === POE1_ONLY.size;
  if (!isUntouched) return kept;
  // It came in the same list, as a warning. Now it is dangerous by default.
  return kept.filter(
    ({ matcher, decision }) =>
      matcher !== "#% maximum Player Resistances" || decision !== "w--",
  );
}
