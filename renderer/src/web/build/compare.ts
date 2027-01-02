/**
 * Compares an item with the one of the build that is open in PoB Redux. The
 * numbers are those of Path of Building; here they only get an order and a
 * verdict.
 */
import { ItemCategory } from "@/parser";
import { Host } from "@/web/background/IPC";

export type Verdict =
  | "better"
  | "worse"
  /** More damage and less defence, or the other way round */
  | "trade_off"
  | "similar"
  | "equipped"
  /** Minions deal the damage, and the comparison does not have it. */
  | "unclear";

export interface StatChange {
  stat: string;
  from: number;
  to: number;
}

interface MissingAttribute {
  slot: string;
  item: string | null;
  attribute: string;
  required: number;
  have: number;
}

/** What `preview_item` answers */
export interface Preview {
  slot: string;
  item: string;
  replaces: string | null;
  delta: Record<string, { from: number; to: number }>;
  /** What the item needs and the character does not have, such as "Str 121" */
  requirementsShort: string[];
  /** Other items that could not be used any more */
  othersShort: MissingAttribute[];
  /** Lines of the item that Path of Building does not understand */
  notCounted: string[];
}

export type BuildStats = Partial<Record<(typeof DAMAGE_STATS)[number], number>>;

export interface SlotResult extends Omit<Preview, "delta" | "item"> {
  verdict: Verdict;
  damage: StatChange | null;
  changes: StatChange[];
}

export interface Comparison {
  build: { name: string; level: number };
  /** The best one first */
  slots: SlotResult[];
}

export type BuildFailure =
  | "unavailable"
  | "no_build"
  | "other_game"
  | "not_equipment"
  | "not_understood";

export class BuildError extends Error {
  constructor(
    public readonly reason: BuildFailure,
    message = "",
  ) {
    super(message);
  }
}

const DAMAGE_STATS = [
  "TotalDPS",
  "CombinedDPS",
  "TotalDotDPS",
  "Minion.CombinedDPS",
] as const;

/** In the order of the card. The ones with a limit are in `RESISTANCES`. */
const OTHER_STATS = [
  "TotalEHP",
  "Life",
  "EnergyShield",
  "Mana",
  "Spirit",
  "FireResist",
  "ColdResist",
  "LightningResist",
  "ChaosResist",
  "Armour",
  "Evasion",
  "EffectiveMovementSpeedMod",
  "Str",
  "Dex",
  "Int",
];
export const RESISTANCES = new Set([
  "FireResist",
  "ColdResist",
  "LightningResist",
  "ChaosResist",
]);

/** A smaller change does not make an item better or worse. */
const NOTABLE = 0.01;
const MAX_SLOTS = 2;

const WEAPON_2 = new Set<ItemCategory | undefined>([
  ItemCategory.Quiver,
  ItemCategory.Focus,
  ItemCategory.Buckler,
  ItemCategory.TowerShield,
  ItemCategory.Targe,
  ItemCategory.CrestShield,
]);
const ONE_HANDED = new Set<ItemCategory | undefined>([
  ItemCategory.Claw,
  ItemCategory.Dagger,
  ItemCategory.OneHandedAxe,
  ItemCategory.OneHandedMace,
  ItemCategory.OneHandedSword,
]);
const ONE_WEAPON = new Set<ItemCategory | undefined>([
  ItemCategory.Bow,
  ItemCategory.Crossbow,
  ItemCategory.Flail,
  ItemCategory.Sceptre,
  ItemCategory.Spear,
  ItemCategory.Staff,
  ItemCategory.Talisman,
  ItemCategory.TwoHandedAxe,
  ItemCategory.TwoHandedMace,
  ItemCategory.TwoHandedSword,
  ItemCategory.Wand,
  ItemCategory.Warstaff,
]);
const SAME_NAME = new Set<ItemCategory | undefined>([
  ItemCategory.Amulet,
  ItemCategory.Belt,
  ItemCategory.BodyArmour,
  ItemCategory.Boots,
  ItemCategory.Gloves,
  ItemCategory.Helmet,
]);
/** There are several of them, with a number. */
const NUMBERED = new Set<ItemCategory | undefined>([
  ItemCategory.Charm,
  ItemCategory.Jewel,
  ItemCategory.Ring,
]);

interface Gear {
  slot: string;
  itemId: number;
}

export function canCompare(category: ItemCategory | undefined): boolean {
  return (
    category === ItemCategory.Flask ||
    [WEAPON_2, ONE_HANDED, ONE_WEAPON, SAME_NAME, NUMBERED].some((group) =>
      group.has(category),
    )
  );
}

/** Where the item could go, with the names of Path of Building */
export function slotsFor(
  category: ItemCategory | undefined,
  refName: string,
  gear: readonly Gear[],
): string[] {
  if (SAME_NAME.has(category)) return [category!];
  if (WEAPON_2.has(category)) return ["Weapon 2"];
  if (ONE_HANDED.has(category)) return ["Weapon 1", "Weapon 2"];
  if (ONE_WEAPON.has(category)) return ["Weapon 1"];
  if (category === ItemCategory.Flask) {
    return [refName.includes("Mana") ? "Flask 2" : "Flask 1"];
  }
  if (!NUMBERED.has(category)) return [];
  const own = gear.filter(({ slot }) => slot.startsWith(`${category} `));
  // Nobody takes one off while there is an empty place.
  const empty = own.find(({ itemId }) => !itemId);
  return empty ? [empty.slot] : own.map(({ slot }) => slot);
}

const relative = ({ from, to }: { from: number; to: number }) => {
  if (from === to) return 0;
  return from === 0 ? Math.sign(to) : (to - from) / Math.abs(from);
};

function damageChange(now: BuildStats, { delta }: Preview): StatChange | null {
  const hit = now.TotalDPS ?? 0;
  const dot = now.TotalDotDPS ?? 0;
  const combined = now.CombinedDPS ?? 0;
  const after = (stat: string, before: number) => delta[stat]?.to ?? before;
  // With some skills, CombinedDPS does not have the damage over time.
  if (combined >= (hit + dot) * (1 - NOTABLE)) {
    if (!combined && !delta.CombinedDPS) return null;
    return {
      stat: "damage",
      from: combined,
      to: after("CombinedDPS", combined),
    };
  }
  // The skill can no longer be used.
  const isLost = !delta.TotalDPS && delta.CombinedDPS?.to === 0;
  return {
    stat: "damage",
    from: hit + dot,
    to: (isLost ? 0 : after("TotalDPS", hit)) + after("TotalDotDPS", dot),
  };
}

export function judge(now: BuildStats, preview: Preview): SlotResult {
  const { delta, item, ...rest } = preview;
  const damage = damageChange(now, preview);
  const own = Math.max(
    now.CombinedDPS ?? 0,
    (now.TotalDPS ?? 0) + (now.TotalDotDPS ?? 0),
  );
  const changes = OTHER_STATS.filter(
    (stat) => delta[stat] && delta[stat].from !== delta[stat].to,
  ).map((stat) => ({ stat, ...delta[stat] }));

  const notable = [
    damage ? relative(damage) : 0,
    delta.TotalEHP ? relative(delta.TotalEHP) : 0,
  ].filter((change) => Math.abs(change) >= NOTABLE);
  const isBetter = notable.some((change) => change > 0);
  const isWorse = notable.some((change) => change < 0);

  let verdict: Verdict = "similar";
  if (preview.replaces === item && !Object.keys(delta).length) {
    verdict = "equipped";
  } else if ((now["Minion.CombinedDPS"] ?? 0) > own) verdict = "unclear";
  else if (isBetter && isWorse) verdict = "trade_off";
  else if (isBetter) verdict = "better";
  else if (isWorse) verdict = "worse";

  return {
    ...rest,
    verdict,
    damage: damage && damage.from !== damage.to ? damage : null,
    changes,
  };
}

const score = ({ damage, changes }: SlotResult) => {
  const ehp = changes.find(({ stat }) => stat === "TotalEHP");
  return (damage ? relative(damage) : 0) + (ehp ? relative(ehp) : 0);
};

export const rankSlots = (slots: readonly SlotResult[]) =>
  [...slots].sort((a, b) => score(b) - score(a)).slice(0, MAX_SLOTS);

type Answer =
  | { status: "ok"; data: unknown }
  | { status: "refused"; message: string }
  | { status: "unavailable" };

async function ask<T>(tool: string, port: number, args: object = {}) {
  const response = await Host.pob(tool, port, args);
  const answer = (await response.json()) as Answer;
  if (answer.status === "unavailable") throw new BuildError("unavailable");
  if (answer.status === "refused") {
    const isEmpty = answer.message.includes("no build is loaded");
    throw new BuildError(
      isEmpty ? "no_build" : "not_understood",
      answer.message,
    );
  }
  return answer.data as T;
}

export async function openBuild(port: number): Promise<Comparison["build"]> {
  const { name, level, game } = await ask<{
    name: string;
    level: number;
    game: string;
  }>("get_character", port);
  if (game !== "poe2") throw new BuildError("other_game");
  return { name, level };
}

/** `text` is the one of the game, in English. */
export async function compareWithBuild(
  item: { category?: ItemCategory; info: { refName: string } },
  text: string,
  port: number,
): Promise<Comparison> {
  if (!canCompare(item.category)) throw new BuildError("not_equipment");
  const build = await openBuild(port);
  const { slots: gear } = await ask<{ slots: Gear[] }>("get_items", port);
  const { stats } = await ask<{ stats: BuildStats }>("get_stats", port, {
    fields: DAMAGE_STATS,
  });

  const results: SlotResult[] = [];
  let refusal: BuildError | null = null;
  for (const slot of slotsFor(item.category, item.info.refName, gear)) {
    try {
      const preview = await ask<Preview>("preview_item", port, {
        item_text: text,
        slot,
      });
      results.push(judge(stats, preview));
    } catch (e) {
      // It can go in one of them and not in the other, as beside a bow.
      if (!(e instanceof BuildError) || e.reason !== "not_understood") throw e;
      refusal ??= e;
    }
  }
  if (!results.length) throw refusal ?? new BuildError("not_understood");
  return {
    build,
    slots: rankSlots(results),
  };
}
