import type { ItemFilters, StatFilter } from "../filters/interfaces";
import { ParsedItem, ItemCategory } from "@/parser";
import { poeWebApi } from "@/web/Config";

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

/**
 * Opens the official trade site with the search filled in, for the player to
 * see there. Listings are not read from here: GGG does not allow other
 * programs to use the endpoints of that site.
 */
export function tradeSiteLink(
  page: "search" | "exchange",
  league: string,
  query: object,
): string {
  const q = encodeURIComponent(JSON.stringify(query));
  return `https://${poeWebApi()}/trade2/${page}/poe2/${encodeURIComponent(league)}?q=${q}`;
}
