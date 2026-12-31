import { AppConfig } from "../Config";

/** By the tag that the trade site gives them */
export const CURRENCIES = {
  chaos: { icon: "/images/chaos.png", name: "Chaos Orb" },
  divine: { icon: "/images/divine.png", name: "Divine Orb" },
  exalted: { icon: "/images/exa.png", name: "Exalted Orb" },
};

export type CommonCurrency = keyof typeof CURRENCIES;

export const isCommonCurrency = (tag: string): tag is CommonCurrency =>
  Object.hasOwn(CURRENCIES, tag);

/** The same orbs are drawn differently in each game. */
export function currencyIcon(currency: CommonCurrency): string {
  return AppConfig().game === "poe1"
    ? `/images/poe1/${currency}.webp`
    : CURRENCIES[currency].icon;
}
