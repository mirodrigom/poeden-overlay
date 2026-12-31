/**
 * What the modifiers of the tablets are worth, from the listings of the trade
 * site. The player asks for each search with a click.
 */
import { shallowRef } from "vue";
import {
  STAT_BY_MATCH_STR_V2,
  STAT_BY_REF_V2,
  type Stat,
  type StatGroup,
} from "@/assets/data";
import { ItemCategory } from "@/parser";
import {
  runSearch,
  type Listing,
  type SearchControl,
} from "../price-check/trade/listings";
import { toDivines, type MinPrice } from "../screen-prices/prices";
import { isCommonCurrency } from "../ui/currencies";
import { modsOf, type Search, type Wish } from "./search-text";

type Rates = Parameters<typeof toDivines>[1];

interface Range {
  min?: number;
  max?: number;
}

/**
 * How the trade site calls a modifier. Some have a different one in each
 * tablet, and some have two and it cannot be known which one the item has.
 */
export function tradeStatOf(shown: string, kind: string) {
  const text = shown.replace("+#", "#");
  const found = STAT_BY_MATCH_STR_V2(text);
  if (!found) return null;
  const stats = "stats" in found ? statsFor(found, kind) : [found];
  const ids = stats.flatMap((stat) => stat.trade.ids?.explicit ?? []);
  if (!ids.length) return null;
  const [stat] = stats;
  const matcher = stat.matchers.find(({ string }) => string === text);
  // For "30% reduced", the site has -30% increased.
  const isInverted = Boolean(matcher?.negate) !== Boolean(stat.trade.inverted);
  return { ids: [...new Set(ids)], isInverted };
}

function statsFor({ resolve, stats }: StatGroup, kind: string): Stat[] {
  if (resolve.strat !== "select") return stats;
  const own = resolve.test.findIndex(
    (name) => name === kind || name === ItemCategory.Tablet,
  );
  const index = own === -1 ? resolve.test.indexOf(null) : own;
  return index === -1 ? [] : [stats[index]];
}

function usesStat() {
  const stat = STAT_BY_REF_V2("# uses remaining");
  return stat && "trade" in stat ? stat.trade.ids.pseudo[0] : undefined;
}

/** A search of the trade site for the tablets that the text would find */
export function tradeSearch(
  { kind, min, needsAll, wishes }: Search,
  minExalted?: number,
) {
  const filterOf = ({ text, min: lowest, isWanted }: Wish) => {
    const stat = tradeStatOf(text, kind);
    if (!stat) return [];
    const value: Range =
      !lowest || !isWanted || !text.includes("#")
        ? {}
        : stat.isInverted
          ? { max: -lowest }
          : { min: lowest };
    return [stat.ids.map((id) => ({ id, value }))];
  };
  const wanted = wishes.filter((wish) => wish.isWanted).flatMap(filterOf);
  const unwanted = wishes.filter((wish) => !wish.isWanted).flatMap(filterOf);
  // Groups where one is enough
  const oneOf = needsAll
    ? wanted.filter(({ length }) => length > 1)
    : wanted.length
      ? [wanted.flat()]
      : [];
  const uses = min ? usesStat() : undefined;
  const required = [
    ...(uses ? [{ id: uses, value: { min } }] : []),
    ...(needsAll ? wanted.filter(({ length }) => length === 1).flat() : []),
  ];
  return {
    query: {
      status: { option: "securable" },
      type: kind,
      stats: [
        { type: "and", filters: required },
        ...oneOf.map((filters) => ({
          type: "count",
          value: { min: 1 },
          filters,
        })),
        ...(unwanted.length ? [{ type: "not", filters: unwanted.flat() }] : []),
      ],
      filters: {
        // Uniques have other modifiers.
        type_filters: { filters: { rarity: { option: "nonunique" } } },
        trade_filters: {
          filters: {
            collapse: { option: "true" },
            // Without a currency, it is the value in exalted orbs.
            ...(minExalted ? { price: { min: minExalted } } : {}),
          },
        },
      },
    },
    sort: { price: "asc" },
  };
}

/** "an additional Shrine" and "2 additional Shrines" are the same modifier. */
const simplify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[+-]?\d+(\.\d+)?|\ban?\b/g, "#")
    .replace(/\+#/g, "#")
    .replace(/ies\b/g, "y")
    .replace(/(x|s)es\b/g, "$1")
    .replace(/s\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** How many of the listings have each modifier */
export function countMods(kind: string, listed: readonly Listing[]) {
  const names = modsOf(kind).map(({ text }) => [text, simplify(text)] as const);
  const counts = new Map<string, number>();
  for (const { mods } of listed) {
    const own = new Set(mods.map(({ text }) => simplify(text)));
    for (const [text, name] of names) {
      if (own.has(name)) counts.set(text, (counts.get(text) ?? 0) + 1);
    }
  }
  return counts;
}

/** Of the cheapest one, in divines */
export function lowestPrice(listed: readonly Listing[], rates: Rates) {
  const prices = listed.flatMap(({ price }) => {
    if (!price || !isCommonCurrency(price.currency)) return [];
    const { amount, currency } = price;
    return toDivines({ amount, currency }, rates) ?? [];
  });
  return prices.length ? Math.min(...prices) : null;
}

export interface FoundPrice {
  /** In divines. `null` if nobody sells one */
  value: number | null;
  total: number;
}

export interface Expensive {
  /** The listings that were looked at */
  seen: number;
  counts: Map<string, number>;
}

/** Until the overlay closes, so going to another tab does not lose them */
export const prices = shallowRef(new Map<string, FoundPrice>());
export const expensive = shallowRef(new Map<string, Expensive>());

export const priceKey = (
  league: string,
  { kind, min, needsAll, wishes }: Search,
) =>
  JSON.stringify([
    league,
    kind,
    min,
    wishes.length > 1 && needsAll,
    wishes.map((wish) => [wish.text, wish.min, wish.isWanted]).sort(),
  ]);

/** The search with only this modifier */
export const onlyWith = (search: Search, text: string): Search => ({
  ...search,
  needsAll: true,
  wishes: [
    search.wishes.find((wish) => wish.text === text && wish.isWanted) ?? {
      text,
      min: null,
      isWanted: true,
    },
  ],
});

export async function findPrice(
  league: string,
  search: Search,
  rates: Rates,
  control: SearchControl,
) {
  const { total, listed } = await runSearch(
    "poe2",
    league,
    tradeSearch(search),
    control,
  );
  const value = lowestPrice(listed, rates);
  prices.value = new Map(prices.value).set(priceKey(league, search), {
    value,
    total,
  });
}

export const expensiveKey = (league: string, kind: string, from: MinPrice) =>
  JSON.stringify([league, kind, from.amount, from.currency]);

/** What the cheapest tablets from this price on have */
export async function findExpensive(
  league: string,
  kind: string,
  from: MinPrice,
  rates: Rates,
  control: SearchControl,
) {
  const divines = toDivines(from, rates);
  const minExalted =
    from.currency === "exalted"
      ? from.amount
      : divines !== null && rates.exalted
        ? Math.round(divines * rates.exalted * 10) / 10
        : null;
  if (!minExalted) return;
  const { listed } = await runSearch(
    "poe2",
    league,
    tradeSearch({ kind, min: null, needsAll: true, wishes: [] }, minExalted),
    control,
  );
  const found = { seen: listed.length, counts: countMods(kind, listed) };
  expensive.value = new Map(expensive.value).set(
    expensiveKey(league, kind, from),
    found,
  );
}
