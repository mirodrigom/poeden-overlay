import type { ItemFilters, StatFilter } from "../filters/interfaces";
import { ParsedItem, ItemCategory } from "@/parser";
import { poeWebApi, type Game } from "@/web/Config";

export function apiToSatisfySearch(
  item: ParsedItem,
  stats: StatFilter[],
  filters: ItemFilters,
): "trade" | "bulk" {
  if (stats.some((s) => !s.disabled)) {
    return "trade";
  }

  if (filters.stackSize) {
    if (
      item.category === ItemCategory.DivinationCard ||
      item.category === ItemCategory.Map
    ) {
      return filters.stackSize.disabled ? "trade" : "bulk";
    }
  }

  return tradeTag(item) != null ? "bulk" : "trade";
}

export function tradeTag(item: ParsedItem): string | undefined {
  return item.info.tradeTag;
}

/** The same search on the official trade site */
export function tradeSiteLink(
  page: "search" | "exchange",
  league: string,
  query: object,
  game: Game = "poe2",
): string {
  const q = encodeURIComponent(JSON.stringify(query));
  const site = game === "poe1" ? `trade/${page}` : `trade2/${page}/poe2`;
  return `https://${poeWebApi()}/${site}/${encodeURIComponent(league)}?q=${q}`;
}

/**
 * After signing in, the site forgets the search and can end in the trade of
 * the other game. Tells when to open the search again; one per opened link.
 */
export function createSearchKeeper(game: Game = "poe2") {
  const other = game === "poe1" ? /^\/trade2(\/|$)/ : /^\/trade(\/|$)/;
  let isSigningIn = false;
  let wasReopened = false;
  return function shouldReopen(url: string): boolean {
    const { hostname, pathname } = new URL(url);
    // Steam and the others that can sign in
    if (!/(^|\.)pathofexile\.(com|tw)$/.test(hostname)) return false;
    if (/^\/(login|account)(\/|$)/.test(pathname)) {
      isSigningIn = true;
      wasReopened = false;
      return false;
    }
    if (wasReopened || !(isSigningIn || other.test(pathname))) return false;
    isSigningIn = false;
    wasReopened = true;
    return true;
  };
}
