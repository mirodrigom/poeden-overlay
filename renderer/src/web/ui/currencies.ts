/** By the tag that the trade site gives them */
export const CURRENCIES = {
  chaos: { icon: "/images/chaos.png", name: "Chaos Orb" },
  divine: { icon: "/images/divine.png", name: "Divine Orb" },
  exalted: { icon: "/images/exa.png", name: "Exalted Orb" },
};

export type CommonCurrency = keyof typeof CURRENCIES;
