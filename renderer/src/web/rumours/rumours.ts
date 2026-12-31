/** An island of the atlas, by what its rumour says */
export interface Island {
  name: string;
  /** Text of `rumours` in app_i18n that says what it has */
  about: string;
  /**
   * How much it is worth visiting, from 1 to 5. It is an estimate of PoEden, so
   * the player can change it.
   */
  stars: number;
  /** What its boss can drop. Its price is shown, not how likely it is. */
  drops?: string[];
}

export const MAX_STARS = 5;

// The islands of each text are from the data of the game. What the bosses drop is
// from the community wiki (poe2wiki.net).
export const ISLANDS: Record<string, Island> = {
  "Fallen stars...": {
    name: "Moor of Fallen Skies",
    about: "runes",
    stars: 5,
  },
  "Crazed Chieftain...": {
    name: "The Jade Isles",
    about: "manoki",
    stars: 5,
    drops: [
      "Rakiata's Flow",
      "Kaom's Madness",
      "Tasalio's Rhythm",
      "Tawhoa's Tending",
    ],
  },
  "Origin of the fall...": {
    name: "Obscure Island",
    about: "olroth",
    stars: 5,
    drops: [
      "Uhtred's Exodus",
      "Uhtred's Augury",
      "Uhtred's Omen",
      "Olroth's Reliquary Key",
      "Shattered Triskelion",
    ],
  },
  "End of the circle...": {
    name: "Sprawling Jungle",
    about: "medved",
    stars: 4,
    drops: ["Vorana's Siege"],
  },
  "Stardrinker...": {
    name: "Secluded Temple",
    about: "uhtred",
    stars: 4,
    drops: ["Uhtred's Rite", "Uhtred's Constellation"],
  },
  "Cold as ice...": { name: "Frigid Bluffs", about: "relics", stars: 4 },
  "Nothin' to drink...": { name: "Stagnant Basin", about: "oil", stars: 4 },
  "Sulphite!": { name: "Scorched Cay", about: "rarity", stars: 4 },
  "Endless cliffs...": {
    name: "Craggy Peninsula",
    about: "exiles",
    stars: 4,
  },
  "The last to fall...": {
    name: "Mournful Cliffside",
    about: "vorana",
    stars: 3,
    drops: ["Medved's Felling"],
  },
  "Unknown ruins...": { name: "Exhumed Ruins", about: "reveal", stars: 3 },
  "Reflective waters...": {
    name: "The Fractured Lake",
    about: "mirror",
    stars: 3,
  },
  "All that glitters...": { name: "Castaway", about: "gold_only", stars: 3 },
  "Somethin' fishy...": { name: "Barren Atoll", about: "gold", stars: 2 },
  "Bleak and awful...": {
    name: "Bleached Shoals",
    about: "strongboxes",
    stars: 2,
  },
  "Warm but risky...": {
    name: "Grazed Prairie",
    about: "experience_or_spirits",
    stars: 2,
  },
  "Wild roaming free...": {
    name: "Lush Isle",
    about: "experience_or_spirits",
    stars: 2,
  },
  "Almost paradise.": {
    name: "Untainted Paradise",
    about: "experience",
    stars: 2,
  },
  "A good fellow...": { name: "Moment of Zen", about: "seer", stars: 2 },
  "It's dry at least...": {
    name: "Sloughed Gully",
    about: "danger",
    stars: 1,
  },
};

/** By the text of the rumour. Only the ones that the player changed. */
export type RumourStars = Record<string, number>;

export interface RatedRumour {
  /** `null` if it was not recognized */
  text: string | null;
  island: Island | null;
  stars: number;
  /** The most valuable thing that its boss can drop, in divines */
  drop: { name: string; value: number } | null;
  /** No other one on the panel has more stars. */
  isBest: boolean;
}

export function rateRumours(
  texts: ReadonlyArray<string | null>,
  own: RumourStars,
  priceOf: (name: string) => number | undefined,
): RatedRumour[] {
  const rated = texts.map((text) => {
    const island = (text !== null && ISLANDS[text]) || null;
    const [drop = null] = (island?.drops ?? [])
      .map((name) => ({ name, value: priceOf(name) ?? 0 }))
      .filter(({ value }) => value > 0)
      .sort((a, b) => b.value - a.value);
    return {
      text,
      island,
      stars: island ? (own[text!] ?? island.stars) : 0,
      drop,
    };
  });
  const known = rated.filter(({ island }) => island);
  const most = Math.max(...known.map(({ stars }) => stars));
  const isDifferent = known.some(({ stars }) => stars < most);
  return rated.map((rumour) => ({
    ...rumour,
    isBest: isDifferent && rumour.island !== null && rumour.stars === most,
  }));
}

/** The same star again puts back the estimate of PoEden. */
export function chooseStars(own: RumourStars, text: string, stars: number) {
  if (own[text] === stars || (ISLANDS[text].stars === stars && !own[text])) {
    Reflect.deleteProperty(own, text);
  } else {
    own[text] = stars;
  }
}
