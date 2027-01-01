import type { Game } from "../Config";
import type { DivineRates } from "../services/services";

export interface Amount {
  amount: number;
  currency: "chaos" | "divine" | "exalted";
}

/** First the easiest one to read, then the same price in another currency */
export function inCurrencies(
  divines: number,
  { chaos, exalted }: DivineRates,
  game: Game = "poe2",
): Amount[] {
  const divine: Amount = { amount: divines, currency: "divine" };
  const [currency, rate] =
    game === "poe2" && exalted
      ? (["exalted", exalted] as const)
      : (["chaos", chaos] as const);
  if (!rate) return [divine];

  const other: Amount = { amount: divines * rate, currency };
  if (divines >= 1) return [divine, other];
  // "0 divine" says nothing.
  return divines >= 0.1 ? [other, divine] : [other];
}

/** In whole minutes, at least one. Undefined if it is not known. */
export function priceAge(
  fetchedAt: string | null | undefined,
  now = Date.now(),
): number | undefined {
  const at = Date.parse(fetchedAt ?? "");
  if (Number.isNaN(at)) return undefined;
  return Math.max(1, Math.floor((now - at) / 60_000));
}
