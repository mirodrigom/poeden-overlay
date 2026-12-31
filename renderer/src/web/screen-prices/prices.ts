import type { StashOnScreen } from "@ipc/types";
import type { CommonCurrency } from "../ui/currencies";

/** The cheapest thing that is worth showing */
export interface MinPrice {
  amount: number;
  currency: CommonCurrency;
}

export const DEFAULT_MIN: Readonly<MinPrice> = { amount: 5, currency: "chaos" };

type Rates = Partial<Record<"chaos" | "exalted", number>>;

type Item = StashOnScreen["items"][number] & { options?: string[] };

export interface PricedItem<T extends Item = Item> {
  item: T;
  /**
   * Of all the stack, in divines. `null` if there is no price for it. It is of
   * one if its number could not be read.
   */
  value: number | null;
  isShown: boolean;
}

export function toDivines(
  { amount, currency }: MinPrice,
  rates: Rates,
): number | null {
  if (currency === "divine") return amount;
  const rate = rates[currency];
  return rate ? amount / rate : null;
}

/**
 * What is worth at least the minimum. Something without a price or whose
 * number is not known is shown too: it could be expensive.
 */
export function priceItems<T extends Item>(
  items: readonly T[],
  priceOf: (item: T) => number | undefined,
  min: MinPrice,
  rates: Rates,
): Array<PricedItem<T>> {
  const lowest = toDivines(min, rates) ?? 0;
  return items.map((item) => {
    const isKnown = item.name !== null || !!item.options?.length;
    const price = isKnown ? priceOf(item) : undefined;
    const value = price === undefined ? null : price * (item.count ?? 1);
    return {
      item,
      value,
      isShown: value === null || item.count === null || value >= lowest,
    };
  });
}

export interface Total {
  /** In divines */
  value: number;
  /** Items that are not in it, because of their price or their number */
  missing: number;
}

export function sumUp(items: readonly PricedItem[]): Total {
  let value = 0;
  let missing = 0;
  for (const { item, value: worth } of items) {
    if (worth === null || item.count === null) missing++;
    else value += worth;
  }
  return { value, missing };
}

export interface RankedItem {
  name: string;
  value: number;
  /** How many of them there are */
  count: number;
  /** The ones that it can be. The value is that of the best one. */
  options?: string[];
}

/**
 * The most valuable ones, with the repeated ones together, by what all of them
 * are worth.
 */
export function rankItems(
  items: readonly PricedItem[],
  limit: number,
): RankedItem[] {
  const byName = new Map<string, RankedItem>();
  for (const { item, value, isShown } of items) {
    const name = item.name ?? item.options?.join(", ");
    if (!isShown || value === null || item.count === null || !name) continue;
    const known = byName.get(name);
    if (known) {
      known.value += value;
      known.count += item.count;
    } else {
      byName.set(name, {
        name,
        value,
        count: item.count,
        ...(item.name === null && { options: item.options }),
      });
    }
  }
  return [...byName.values()].sort((a, b) => b.value - a.value).slice(0, limit);
}
