import { STAT_BY_MATCH_STR } from "@/assets/data";

export interface MapCheckConfig {
  profile: number;
  showNewStats: boolean;
  selectedStats: MapCheckStat[];
}

export interface MapCheckStat {
  matcher: string;
  decision: string;
}

export enum StatTag {
  Outdated = 1,
  HeistExclusive,
  UberMapExclusive,
}

export interface StatMatcher {
  matchStr: string;
  /** Name of the stat in English */
  ref?: string;
  tag?: StatTag;
}

/**
 * What most builds suffer, until the player decides about each one. They are
 * the names in English of the stats, so they work in any language.
 */
export const DEFAULT_DECISIONS: Readonly<Record<string, "d" | "w">> = {
  "#% maximum Player Resistances": "d",
  "Monster Damage Penetrates #% Elemental Resistances": "d",
  "Players have #% less Recovery Rate of Life and Energy Shield": "d",
  "Players and their Minions deal no damage for 3 out of every 10 seconds": "d",
  "#% increased Monster Damage": "w",
  "Monsters deal #% of Damage as Extra Chaos": "w",
  "Monsters deal #% of Damage as Extra Cold": "w",
  "Monsters deal #% of Damage as Extra Fire": "w",
  "Monsters deal #% of Damage as Extra Lightning": "w",
  "Monsters have #% increased Critical Hit Chance": "w",
  "Monsters have #% Critical Damage Bonus": "w",
  "Monsters have #% increased Attack, Cast and Movement Speed": "w",
  "Monsters fire # additional Projectiles": "w",
  "Area has patches of Mana Siphoning Ground": "w",
  "Area has patches of Shocked Ground": "w",
  "Players are periodically Cursed with Elemental Weakness": "w",
  "Players are periodically Cursed with Temporal Chains": "w",
  "Players are periodically Cursed with Enfeeble": "w",
};

/** What the player chose for a modifier. If nothing, what it has by default. */
export function decisionOf(
  selectedStats: readonly MapCheckStat[],
  { matchStr, ref }: Pick<StatMatcher, "matchStr" | "ref">,
  profileName: number,
): string {
  const entry = selectedStats.find(({ matcher }) => matcher === matchStr);
  const chosen = entry?.decision[profileName - 1] ?? "-";
  return chosen === "-" ? (DEFAULT_DECISIONS[ref ?? ""] ?? "-") : chosen;
}

export function decisionHasColor(decisionSet: string, profileName: number) {
  // Three profiles stored as "---"
  // -: undefined
  // d: deadly mod
  // w: warning
  // g: good mod
  // s: marked as seen
  const idx = profileName - 1;
  return decisionSet[idx] !== "-" && decisionSet[idx] !== "s";
}

export function nextDecision(current: string): string {
  switch (current) {
    case "d":
      return "w";
    case "w":
      return "g";
    case "g":
      return "s";
  }
  return "d";
}

export function decisionCreate(
  value: string,
  profileName: number,
  updateSet = "---",
) {
  const idx = profileName - 1;
  const split = updateSet.split("");
  split[idx] = value;
  return split.join("");
}

export function isOutdated(profileName: number, stat: MapCheckStat): boolean {
  return (
    decisionHasColor(stat.decision, profileName) &&
    STAT_BY_MATCH_STR(stat.matcher) == null
  );
}
