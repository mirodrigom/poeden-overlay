import type { ParsedItem } from "@/poe1/parser";
import { ItemCategory, ItemRarity } from "@/poe1/parser";
import { ARMOUR, WEAPON } from "@/poe1/parser/meta";
import { poeden } from "@/web/background/Poeden";
import type { PoedenPrice } from "@/web/background/Prices";
import { getUniqueVariant, isValuableBasetype } from "./price-check/variant";

export interface Poe1Row extends PoedenPrice {
  itemLevel: number | null;
  links: number | null;
}

export interface Poe1Price {
  /** in divines */
  primaryValue: number;
  change7d: number;
  url: string;
  fetchedAt?: string | null;
}

interface Category {
  key: string;
  /** page on poe.ninja */
  url: string;
}

const category = (key: string, url: string): Category => ({ key, url });

/** The rest of the stackable items are in the first two. */
const STACKABLE: Array<[RegExp, Category]> = [
  [/Essence of |^Remnant of Corruption$/, category("essence", "essences")],
  [/ Oil$/, category("oil", "oils")],
  [/ Fossil$/, category("fossil", "fossils")],
  [/ Resonator$/, category("resonator", "resonators")],
  [/^Omen /, category("omen", "omens")],
  [/Tattoo/, category("tattoo", "tattoos")],
  [/^Vial of/, category("vial", "vials")],
  [/Delirium Orb$/, category("deliriumOrb", "delirium-orbs")],
  [/Astrolabe/, category("astrolabe", "astrolabes")],
  [/^Runegraft/, category("runegraft", "runegrafts")],
  [/^Allflame Ember/, category("allflameEmber", "allflame-embers")],
  [/Ducat/, category("ducat", "ducats")],
  [
    /Enshrouding Crystal/,
    category("enshroudingCrystal", "enshrouding-crystals"),
  ],
];
const CURRENCY = [
  category("currency", "currency"),
  category("fragment", "fragments"),
];

/** Where PoEden can have the price of an item. Empty if it has none. */
export function categoriesOf(item: ParsedItem): Category[] {
  const kind = item.category;
  if (item.isUnidentified && !item.info.unique) return [];
  switch (item.info.namespace) {
    case "GEM":
      return item.imbuedGem ? [] : [category("skillGem", "skill-gems")];
    case "DIVINATION_CARD":
      return [category("divinationCard", "divination-cards")];
    case "CAPTURED_BEAST":
      return [category("beast", "beasts")];
  }
  if (item.rarity === ItemRarity.Unique) {
    if (!kind || item.isFoulborn) return [];
    if (WEAPON.has(kind)) return [category("uniqueWeapon", "unique-weapons")];
    if (ARMOUR.has(kind) || kind === ItemCategory.Quiver) {
      return [
        // Quivers are with the armour in some lists and with the rings in others.
        category("uniqueArmour", "unique-armours"),
        ...(kind === ItemCategory.Quiver
          ? [category("uniqueAccessory", "unique-accessories")]
          : []),
      ];
    }
    switch (kind) {
      case ItemCategory.Amulet:
      case ItemCategory.Ring:
      case ItemCategory.Belt:
      case ItemCategory.Trinket:
        return [category("uniqueAccessory", "unique-accessories")];
      case ItemCategory.Flask:
        return [category("uniqueFlask", "unique-flasks")];
      case ItemCategory.Jewel:
      case ItemCategory.AbyssJewel:
      case ItemCategory.ClusterJewel:
        return [category("uniqueJewel", "unique-jewels")];
      case ItemCategory.Map:
        return [category("uniqueMap", "unique-maps")];
      case ItemCategory.SanctumRelic:
        return [category("uniqueRelic", "unique-relics")];
      case ItemCategory.Tincture:
        return [category("uniqueTincture", "unique-tinctures")];
    }
    return [];
  }
  if (isValuableBasetype(item)) {
    return item.influences.length > 1
      ? []
      : [category("baseType", "base-types")];
  }
  if (kind === ItemCategory.Invitation) {
    return [category("invitation", "invitations")];
  }
  // The rest has rolls, so its name does not say its price.
  if (item.info.craftable || !item.stackSize) return [];
  const name = item.info.refName;
  const own = STACKABLE.find(([pattern]) => pattern.test(name));
  return own ? [own[1]] : CURRENCY;
}

/** The row for this item: its links, level and variant all have a price. */
export function pickRow(
  item: ParsedItem,
  rows: Poe1Row[],
): Poe1Row | undefined {
  let found = rows.filter(
    (row) => row.name === item.info.refName && row.chaosValue > 0,
  );
  if (item.info.namespace === "GEM") {
    const variants = gemVariants(item);
    return variants
      .map((variant) => found.find((row) => row.variant === variant))
      .find(Boolean);
  }
  if (item.rarity === ItemRarity.Unique) {
    const base = item.uniqueBase?.refName;
    const links = item.sockets?.linked ?? null;
    const variant = getUniqueVariant(item);
    const isListed = (l: number | null) => found.some((r) => r.links === l);
    found = found.filter(
      (row) =>
        (!row.baseType || !base || row.baseType === base) &&
        row.links === (isListed(links) ? links : null),
    );
    // With variants that are not known here, any price could be a wrong one.
    const exact = found.filter((row) => row.variant === variant);
    if (exact.length || found.length > 1) found = exact;
    else if (found[0]?.variant) found = [];
    return found.sort((a, b) => a.chaosValue - b.chaosValue)[0];
  }
  if (isValuableBasetype(item)) {
    const level = Math.min(item.itemLevel ?? 0, 86);
    const influence = item.influences[0] ?? null;
    return found.find(
      (row) => row.itemLevel === level && row.variant === influence,
    );
  }
  return found.find((row) => !row.variant);
}

/** As poe.ninja writes it: "20/20", "21/23c", "4c". The closest one first */
function gemVariants(item: ParsedItem): string[] {
  const { gemLevel = 1, quality = 0 } = item;
  const corrupted = item.isCorrupted ? "c" : "";
  // Those that go up to 20 are listed as new or finished, nothing in between.
  const isShort = (item.info.gem?.maxLevel ?? 20) < 20;
  const level = isShort || gemLevel >= 20 ? gemLevel : 1;
  // The vendor recipe takes it to 20
  const shown = quality >= 16 && quality <= 20 ? 20 : quality;
  const plain = `${level}${corrupted}`;
  if (!shown) return [plain];
  const full = `${level}/${shown}${corrupted}`;
  return isShort ? [full, plain] : [full];
}

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { rows: Poe1Row[]; at: number }>();

/**
 * Asked for by name: some categories have thousands of rows, more than PoEden
 * gives at once.
 */
async function loadRows(league: string, key: string, name: string) {
  const id = JSON.stringify([league, key, name]);
  const saved = cache.get(id);
  if (saved && Date.now() - saved.at < CACHE_MS) return saved.rows;
  const { prices, fetchedAt } = await poeden<{
    prices: Poe1Row[];
    fetchedAt?: string | null;
  }>("prices", {
    realm: "poe1",
    league,
    category: key,
    q: name,
    limit: 1000,
  });
  const rows = prices.map((price) => ({ ...price, fetchedAt }));
  cache.set(id, { rows, at: Date.now() });
  return rows;
}

/** `chaosRate`: chaos orbs in one divine, for rows that round their divines */
export async function findPrice(
  item: ParsedItem,
  league: string,
  chaosRate?: number,
): Promise<Poe1Price | undefined> {
  for (const { key, url } of categoriesOf(item)) {
    const row = pickRow(item, await loadRows(league, key, item.info.refName));
    const divines =
      row && (chaosRate ? row.chaosValue / chaosRate : row.divineValue);
    if (!divines) continue;
    return {
      primaryValue: divines,
      change7d: row.change7d,
      fetchedAt: row.fetchedAt,
      url: `https://poe.ninja/poe1/economy/${leagueToUrl(league)}/${url}/${row.detailsId}`,
    };
  }
}

function leagueToUrl(league: string): string {
  const name = league.replace(/^Hardcore (?=.)/, "");
  const slug = name.toLowerCase().replaceAll(" ", "");
  return name === league ? slug : `${slug}hc`;
}
