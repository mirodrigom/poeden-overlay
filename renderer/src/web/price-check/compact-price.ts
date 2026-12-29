import type { DivineRates } from "../services/services";

export interface Amount {
  amount: number;
  currency: "chaos" | "divine" | "exalted";
}

/** First the easiest one to read, then the same price in another currency */
export function inCurrencies(divines: number, rates: DivineRates): Amount[] {
  const divine: Amount = { amount: divines, currency: "divine" };
  const [currency, rate] =
    rates.exalted != null && rates.exalted > 0
      ? (["exalted", rates.exalted] as const)
      : (["chaos", rates.chaos] as const);
  if (!rate) return [divine];

  const other: Amount = { amount: divines * rate, currency };
  if (divines >= 1) return [divine, other];
  // "0 divine" says nothing.
  return divines >= 0.1 ? [other, divine] : [other];
}
