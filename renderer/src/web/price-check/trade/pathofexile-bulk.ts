import { tradeTag } from "./common";
import { ItemFilters } from "../filters/interfaces";
import { ParsedItem } from "@/parser";

interface TradeRequest {
  engine: "new";
  query: {
    status: { option: "online" | "onlineleague" | "any" };
    have: string[];
    want: string[];
    minimum?: number;
    fulfillable?: null;
  };
  sort: { have: "asc" };
}

export function createTradeRequest(
  filters: ItemFilters,
  item: ParsedItem,
  have: string[],
): TradeRequest {
  if (
    filters.trade.listingType === "securable" ||
    filters.trade.listingType === "available"
  ) {
    console.error(
      "securable and available are not supported for bulk, you shouldn't ever see this",
    );
    filters.trade.listingType = "online";
  }
  return {
    engine: "new",
    query: {
      have,
      want: [tradeTag(item)!],
      status: {
        option: filters.trade.listingType,
      },
      minimum:
        filters.stackSize && !filters.stackSize.disabled
          ? filters.stackSize.value
          : undefined,
      // fulfillable: null
    },
    sort: { have: "asc" },
  };
}
