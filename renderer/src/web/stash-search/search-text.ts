/**
 * Writes the text for the search box of the stash: terms separated by spaces,
 * each one an expression that has to be in a line of the item. With "!", it
 * must not be in any of them. The texts of the items are in English.
 * The list of modifiers and the rules come from poe2pricer (MIT), see
 * main/data/NOTICE.md.
 */
import data from "./stash-mods.json";

const mods: {
  waystones: StashMod[];
  kinds: string[];
  implicits: string[];
  /** Without a kind, any tablet can have it. */
  tablets: Array<StashMod & { kind?: string }>;
} = data;

/** The search box of the game does not take more. */
export const MAX_LENGTH = 250;
export const TABLETS = mods.kinds;
export const WAYSTONES = "Waystone";
/** What a vendor sells, for the campaign */
export const VENDOR = "Vendor";
const MAX_TIER = 16;

export interface StashMod {
  /** With "#" instead of the number */
  text: string;
  max?: number;
}

export interface Wish {
  text: string;
  isWanted: boolean;
  min: number | null;
}

export interface Search {
  /** One of the tablets, the waystones, or the vendors */
  kind: string;
  /** Uses left, or tier of the waystone */
  min: number | null;
  /** All the wanted modifiers, or one of them is enough */
  needsAll: boolean;
  wishes: Wish[];
}

const CORRUPTED: StashMod = { text: "Corrupted" };
const TOTALS: StashMod[] = [
  { text: "Item Rarity: +#%", max: 999 },
  { text: "Pack Size: +#%", max: 999 },
  { text: "Monster Rarity: +#%", max: 999 },
  { text: "Monster Effectiveness: +#%", max: 999 },
  { text: "Waystone Drop Chance: +#%", max: 999 },
];

const WAYSTONE_MODS = [...TOTALS, ...mods.waystones, CORRUPTED];
/** Lines that an expression must not find by mistake */
const WAYSTONE_LINES = [
  ...WAYSTONE_MODS.map(({ text }) => text),
  "Waystone (Tier #)",
  "Revives Available: #",
  "Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.",
];
const TABLET_LINES = [
  ...mods.tablets.map(({ text }) => text),
  ...mods.kinds,
  ...mods.implicits,
  "Tablet: Item Level #",
  "# uses remaining",
  "Can be used in a personal Map Device to add modifiers to a Map.",
];

/** With the highest that they can have by the end of the campaign, or more */
const VENDOR_MODS: StashMod[] = [
  { text: "#% increased Movement Speed", max: 35 },
  { text: "+# to maximum Life", max: 250 },
  { text: "+# to maximum Energy Shield", max: 150 },
  { text: "+# to maximum Mana", max: 250 },
  { text: "+# to Spirit", max: 100 },
  { text: "+#% to Fire Resistance", max: 45 },
  { text: "+#% to Cold Resistance", max: 45 },
  { text: "+#% to Lightning Resistance", max: 45 },
  { text: "+#% to Chaos Resistance", max: 27 },
  { text: "+#% to all Elemental Resistances", max: 18 },
  { text: "+# to Level of all Melee Skills", max: 9 },
  { text: "+# to Level of all Projectile Skills", max: 9 },
  { text: "+# to Level of all Spell Skills", max: 9 },
  { text: "+# to Level of all Minion Skills", max: 9 },
  { text: "+# to Level of all Fire Spell Skills", max: 9 },
  { text: "+# to Level of all Cold Spell Skills", max: 9 },
  { text: "+# to Level of all Lightning Spell Skills", max: 9 },
  { text: "+# to Level of all Chaos Spell Skills", max: 9 },
  { text: "+# to Level of all Physical Spell Skills", max: 9 },
  { text: "#% increased Physical Damage", max: 179 },
  { text: "Adds # to # Physical Damage" },
  { text: "Adds # to # Fire Damage" },
  { text: "Adds # to # Cold Damage" },
  { text: "Adds # to # Lightning Damage" },
  { text: "#% increased Spell Damage", max: 220 },
  { text: "#% increased Attack Speed", max: 30 },
  { text: "#% increased Cast Speed", max: 60 },
  { text: "#% increased Rarity of Items found", max: 50 },
  { text: "+# to Strength", max: 40 },
  { text: "+# to Dexterity", max: 40 },
  { text: "+# to Intelligence", max: 40 },
];
/** What almost any character looks for */
export const VENDOR_USUAL = VENDOR_MODS.slice(0, 2)
  .concat(VENDOR_MODS.slice(5, 8))
  .map(({ text }) => text);
/** Other lines of the same items */
const VENDOR_LINES = [
  ...VENDOR_MODS.map(({ text }) => text),
  "+#% to Maximum Fire Resistance",
  "+#% to Maximum Cold Resistance",
  "+#% to Maximum Lightning Resistance",
  "+#% to Fire and Cold Resistances",
  "+# to Accuracy Rating",
  "+# to Armour",
  "+# to Evasion Rating",
  "+# to all Attributes",
  "+# to Stun Threshold",
  "+# to Level of all Skills",
  "Adds # to # Physical Damage to Attacks",
  "Adds # to # Fire damage to Attacks",
  "Adds # to # Cold damage to Attacks",
  "Adds # to # Lightning damage to Attacks",
  "#% increased Elemental Damage with Attacks",
  "#% increased Fire Damage",
  "#% increased Cold Damage",
  "#% increased Lightning Damage",
  "#% increased Chaos Damage",
  "#% increased Spell Physical Damage",
  "#% increased Critical Hit Chance",
  "#% increased Critical Hit Chance for Spells",
  "#% increased Armour",
  "#% increased Evasion Rating",
  "#% increased Energy Shield",
  "#% increased Mana Regeneration Rate",
  "#% increased Light Radius",
  "#% increased Projectile Speed",
  "#% increased Attribute Requirements",
  "#% reduced Attribute Requirements",
  "# Life Regeneration per second",
  "Gain # Life per Enemy Killed",
  "Gain # Mana per Enemy Killed",
  "Leeches #% of Physical Damage as Life",
  "Leeches #% of Physical Damage as Mana",
  "Minions deal #% increased Damage",
  "Minions have #% increased maximum Life",
  "Physical Damage: #-#",
  "Fire Damage: #-#",
  "Attacks per Second: #",
  "Critical Hit Chance: #%",
  "Energy Shield: #",
  "Evasion Rating: #",
  "Armour: #",
  "Requires Level #, # Str",
  "Requires Level #, # Dex, # Int",
  "Item Level: #",
];

/** What an item of this kind can have, its own modifiers first */
export function modsOf(kind: string): StashMod[] {
  if (kind === WAYSTONES) return WAYSTONE_MODS;
  if (kind === VENDOR) return VENDOR_MODS;
  const own = mods.tablets.filter((mod) => mod.kind === kind);
  return [...own, ...mods.tablets.filter((mod) => !mod.kind)];
}

export function writeSearch({ kind, min, needsAll, wishes }: Search): string {
  const isWaystone = kind === WAYSTONES;
  const isVendor = kind === VENDOR;
  const lines = isWaystone
    ? WAYSTONE_LINES
    : isVendor
      ? VENDOR_LINES
      : TABLET_LINES;
  const max = new Map(modsOf(kind).map((mod) => [mod.text, mod.max]));
  const find = ({ text, isWanted, min: lowest }: Wish) =>
    findLine(text, isWanted ? lowest : null, max.get(text), lines);

  const terms = isWaystone
    ? [
        min
          ? `Tier ${atLeast(Math.min(min, MAX_TIER), MAX_TIER)}\\)`
          : "Waystone \\(",
      ]
    : isVendor
      ? []
      : [kind];
  if (!isWaystone && !isVendor && min) terms.push(`^${atLeast(min, 99)} use`);
  const wanted = wishes.filter((wish) => wish.isWanted).map(find);
  if (needsAll) terms.push(...wanted);
  else if (wanted.length) terms.push(wanted.join("|"));
  const unwanted = wishes.filter((wish) => !wish.isWanted).map(find);
  if (unwanted.length) terms.push(`!${unwanted.join("|")}`);
  return terms
    .map((term) => (/[ |]/.test(term) ? `"${term}"` : term))
    .join(" ");
}

/** The numbers from `min` to `max`, which has at most 3 digits */
export function atLeast(min: number, max: number): string {
  const digits = String(min);
  const options: string[] = [];
  const free = (count: number) => "\\d".repeat(count);
  const from = (digit: number) => (digit === 9 ? "9" : `[${digit}-9]`);
  // 45: 4[5-9], and then [5-9]\d
  for (let i = digits.length - 1; i >= 0; i--) {
    const isLast = i === digits.length - 1;
    const digit = Number(digits[i]) + (isLast ? 0 : 1);
    if (digit > 9) continue;
    options.push(
      digits.slice(0, i) +
        (digit === 0 ? "\\d" : from(digit)) +
        free(digits.length - 1 - i),
    );
  }
  for (let count = digits.length + 1; count <= String(max).length; count++) {
    options.push(free(count));
  }
  return options.length === 1 ? options[0] : `(${options.join("|")})`;
}

const cache = new Map<string, string>();

/** The shortest expression that only finds this line */
function findLine(
  text: string,
  min: number | null,
  max: number | undefined,
  lines: string[],
): string {
  const key = JSON.stringify([text, min, lines[0]]);
  const known = cache.get(key);
  if (known) return known;
  const [before, after = ""] = text.split("#");
  const hasNumber = text.includes("#");
  const number = min && hasNumber ? atLeast(min, max ?? 999) : null;
  const options = [];
  const shortest = lines === VENDOR_LINES ? MIN_VENDOR_PART : MIN_PART;
  if (number) {
    for (const part of partsOf(before, shortest))
      options.push(`${part}.*${number}`);
    for (const part of partsOf(after, shortest))
      options.push(`${number}.*${part}`);
  } else {
    options.push(...partsOf(before, shortest), ...partsOf(after, shortest));
  }
  if (hasNumber) {
    // "# additional Essences" is almost the same as "an additional Essence".
    const digits = number ?? "\\d+";
    for (let end = 1; end <= after.length; end++) {
      const right = after.slice(0, end);
      if (!right.endsWith(" ")) options.push(digits + escape(right));
    }
    for (let start = 0; start < before.length; start++) {
      const left = before.slice(start);
      if (!left.startsWith(" ")) options.push(escape(left) + digits);
    }
  }
  const whole = `^${text
    .split("#")
    .map(escape)
    .join(number ?? "\\d+")}$`;
  const found =
    options
      .sort((a, b) => a.length - b.length)
      .find((option) => isOnly(option, text, min, max, lines)) ?? whole;
  cache.set(key, found);
  return found;
}

/** Shorter ones could be in the name of an item. */
const MIN_PART = 5;
/** Vendors also have gems, and their descriptions have many more words. */
const MIN_VENDOR_PART = 9;

function partsOf(text: string, minimum: number): string[] {
  const parts: string[] = [];
  for (let start = 0; start < text.length; start++) {
    for (let end = start + minimum; end <= text.length; end++) {
      const part = text.slice(start, end);
      if (/^ | $|\d/.test(part)) continue;
      // Names of items could have only one letter beside a space.
      if (/(^|[^a-z])[a-z]? | [a-z]?([^a-z]|$)/i.test(part)) continue;
      // With only one of them, the game writes the word without the "s".
      if (/[a-z]s$/.test(part) && !/^[a-z]/.test(text.slice(end))) continue;
      parts.push(escape(part));
    }
  }
  return parts;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function isOnly(
  option: string,
  text: string,
  min: number | null,
  max: number | undefined,
  lines: string[],
) {
  const expression = new RegExp(option, "i");
  const finds = (line: string, value: number) =>
    expression.test(line.replaceAll("#", String(value)));
  const lowest = min ?? 1;
  if (!finds(text, lowest) || !finds(text, Math.max(lowest, max ?? 1))) {
    return false;
  }
  if (min && text.includes("#") && finds(text, min - 1)) return false;
  return lines.every(
    (line) =>
      line === text ||
      (!finds(line, lowest) && !finds(line, Math.max(lowest, max ?? 1))),
  );
}
