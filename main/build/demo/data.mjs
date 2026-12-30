/**
 * Invented data for the screenshots and for the check on Windows. The names of
 * the sellers, the prices and the reputations are not real.
 */
const LEAGUE = 'Runes of Aldur'
const RATES = { exalted: 180, chaos: 24 }

export const DEMO_KEY = `poeden_${'demo'.repeat(11).slice(0, 43)}`

const POE1_CHAOS = 150

export const leagues = [
  ...[LEAGUE, 'Standard'].map((name) => ({ name, realm: 'poe2' })),
  ...['Mirage', 'Standard'].map((name) => ({ name, realm: 'poe1' }))
]

const price = (name, divineValue, change7d, extra = {}) => ({
  name,
  variant: null,
  baseType: null,
  corrupted: false,
  divineValue,
  exaltedValue: divineValue * RATES.exalted,
  chaosValue: divineValue * RATES.chaos,
  change7d,
  detailsId: name.toLowerCase().replaceAll(' ', '-'),
  ...extra
})

const poe1Currency = [
  price('Divine Orb', 1, 2, { chaosValue: POE1_CHAOS, exaltedValue: null }),
  price('Exalted Orb', 0.1, 0, { chaosValue: POE1_CHAOS / 10, exaltedValue: null })
]

export const pricesOf = (realm, category) => (realm === 'poe1' ? { currency: poe1Currency } : prices)[category] ?? []

const prices = {
  currency: [
    price('Divine Orb', 1, 4),
    price('Exalted Orb', 1 / RATES.exalted, -2),
    price('Chaos Orb', 1 / RATES.chaos, 1),
    price('Vaal Orb', 0.01, 0),
    price('Orb of Chance', 0.03, 2),
    price('Orb of Alchemy', 0.004, 0)
  ],
  essences: [
    price('Greater Essence of Command', 0.004, 1),
    price('Greater Essence of the Body', 0.05, 1),
    price('Greater Essence of Enhancement', 0.02, 1),
    price('Greater Essence of Ruin', 0.006, 1),
    price('Greater Essence of Abrasion', 0.01, 1),
    price('Greater Essence of Haste', 0.3, 1),
    price('Perfect Essence of Command', 0.2, 1),
    price('Perfect Essence of the Body', 0.5, 1),
    price('Perfect Essence of Enhancement', 0.3, 1),
    price('Perfect Essence of Ruin', 0.2, 1),
    price('Perfect Essence of Abrasion', 0.3, 1),
    price('Perfect Essence of Haste', 1.2, 1),
    price('Essence of Horror', 1.5, 1)
  ],
  expedition: [
    price("Olroth's Saga", 0.42, 3),
    price('Thaumaturgic Flux (Level 19)', 0.0096, 1)
  ],
  verisium: [
    price('Sovereign Alloy', 1.3, 6),
    price('Mystic Alloy', 0.21, 2),
    price('Prismatic Alloy', 0.09, -3),
    price('Swift Alloy', 0.012, 0),
    price('Runic Alloy', 0.002, 0)
  ],
  uniqueArmours: [
    price('The Eternal Spark', 0.35, 12, { baseType: 'Crystal Focus' })
  ]
}

const service = (title, category, amount, currency, contacts, seller, description, mapOwner = 'seller') => ({
  id: `${title}-${amount}-${currency}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  category,
  title,
  description,
  price: { amount, currency },
  mapOwner,
  contacts,
  seller: { region: seller[0], vouches: seller[1], positive: seller[1], negative: seller[2] },
  postedAt: Date.now() - 3_600_000
})

export const servicesOf = (realm) => realm === 'poe1' ? poe1Services : services

const services = [
  service('The Arbiter of Ash', 'boss-carries', 2, 'divine', 31, ['NA', 48, 1], 'You keep all drops. About 2 minutes.'),
  service('The Arbiter of Ash', 'boss-carries', 1.8, 'divine', 31, ['SA', 17, 0], 'Any class, you only have to stay alive.'),
  service('Xesht, We That Are One', 'boss-carries', 95, 'exalted', 22, ['SA', 12, 0], 'Fast, you only have to stay alive.', 'buyer'),
  service('The King in the Mists', 'boss-carries', 60, 'exalted', 14, ['EU', 26, 0], 'Bring your own invitation.', 'buyer'),
  service('4th Ascendancy (Trial of the Sekhemas)', 'leveling-mapping', 60, 'exalted', 19, ['EU', 33, 0], 'You can stay at the entrance.'),
  service('3rd Ascendancy (Trial of Chaos)', 'leveling-mapping', 25, 'exalted', 9, ['NA', 14, 0], 'Full run, any class.'),
  service('Campaign, acts 1 to 4', 'leveling-mapping', 1, 'divine', 7, ['SA', 21, 1], 'About 4 hours.'),
  service('The Trialmaster', 'boss-carries', 1.5, 'divine', 5, ['EU', 20, 1], 'Full run, any class.'),
  service('Uhtred, The Stardrinker', 'boss-carries', 40, 'exalted', 3, ['EU', 9, 0], '')
]

const poe1Services = [
  service('Pinnacle Abyssal Boss', 'boss-carries', 1, 'divine', 12, ['NA', 40, 1], 'You keep all drops.'),
  service('Pinnacle Abyssal Boss', 'boss-carries', 120, 'chaos', 12, ['EU', 11, 0], 'Fast.'),
  service('Challenge 24', 'challenges', 80, 'chaos', 4, ['SA', 18, 0], '')
]

/** What the game copies with Ctrl + C */
export const UNIQUE_ITEM = `Item Class: Foci
Rarity: Unique
The Eternal Spark
Crystal Focus
--------
Energy Shield: 44 (augmented)
--------
Requires: Level 26, 43 (augmented) Int
--------
Item Level: 81
--------
{ Unique Modifier — Defences }
56(50-70)% increased Energy Shield
{ Unique Modifier — Mana }
40% increased Mana Regeneration Rate while stationary
{ Unique Modifier — Elemental, Lightning, Resistance }
+26(20-30)% to Lightning Resistance
{ Unique Modifier — Elemental, Lightning, Resistance }
+5% to Maximum Lightning Resistance
{ Unique Modifier — Mana }
40% increased Mana Regeneration Rate
--------
A flash of blue, a stormcloud's kiss,
her motionless dance the pulse of bliss
`

export const RARE_ITEM = `Item Class: Bows
Rarity: Rare
Oblivion Strike
Rider Bow
--------
Physical Damage: 36-61
Elemental Damage: 27-36 (fire), 9-13 (cold), 5-82 (lightning)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Requires: Level 51, 103 (augmented) Dex
--------
Item Level: 80
--------
{ Prefix Modifier "Shocking" (Tier: 4) — Damage, Elemental, Lightning, Attack }
Adds 5(1-5) to 82(62-89) Lightning Damage
{ Prefix Modifier "Scorching" (Tier: 5) — Damage, Elemental, Fire, Attack }
Adds 27(20-30) to 36(31-46) Fire Damage
{ Prefix Modifier "Icy" (Tier: 8) — Damage, Elemental, Cold, Attack }
Adds 9(6-9) to 13(10-15) Cold Damage
{ Suffix Modifier "of Radiance" (Tier: 1) — Attack }
+57(41-60) to Accuracy Rating
15% increased Light Radius
`

const listing = (n, amount, currency, seller, minutes, isInstant) => ({
  id: String(n).padStart(64, '0'),
  listing: {
    indexed: new Date(Date.now() - minutes * 60_000).toISOString(),
    price: { amount, currency },
    account: { name: seller, online: {} },
    ...(isInstant ? { fee: 100 } : { whisper: `@${seller.split('#')[0]} Hi, I would like to buy your Rider Bow` })
  },
  item: {
    ilvl: 80 + (n % 3),
    explicitMods: [
      { description: 'Adds 6 to 84 [Lightning|Lightning] Damage', mods: [{ tier: 'P4' }] },
      { description: 'Adds 25 to 39 [Fire|Fire] Damage', mods: [{ tier: 'P5' }] },
      { description: '+52 to [Accuracy|Accuracy] Rating', mods: [{ tier: 'S1' }] }
    ]
  }
})

export const listings = [
  listing(1, 5, 'exalted', 'DemoSeller#0001', 12, true),
  listing(2, 6, 'exalted', 'DemoArcher#0002', 47, true),
  listing(3, 8, 'exalted', 'DemoRanger#0003', 130, false),
  listing(4, 10, 'exalted', 'DemoTrader#0004', 200, true),
  listing(5, 12, 'exalted', 'DemoHunter#0005', 610, false),
  listing(6, 15, 'exalted', 'DemoExile#0006', 1500, true),
  listing(7, 1, 'chaos', 'DemoMerchant#0007', 2900, true)
]
