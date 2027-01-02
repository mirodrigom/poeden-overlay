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
    price('Orb of Alchemy', 0.004, 0),
    price('Orb of Annulment', 0.8, 6),
    price('Perfect Exalted Orb', 2.1, -4),
    price('Omen of Light', 9.5, 11),
    price('Omen of Whittling', 3.2, 5)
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
  ],
  uniqueAccessories: [
    price("Uhtred's Omen", 0.9, 2, { baseType: 'Stellar Amulet' }),
    price("Kaom's Madness", 1.6, -3, { baseType: 'Ring' })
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
  seller: { region: seller[0], presence: seller[1] % 11 ? (seller[1] % 2 ? 'site' : 'overlay') : 'today', vouches: seller[1], positive: seller[1], negative: seller[2] },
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

export const RING = `Item Class: Rings
Rarity: Rare
Blood Coil
Sapphire Ring
--------
Requires: Level 40
--------
Item Level: 75
--------
{ Implicit Modifier — Elemental, Cold, Resistance }
+28(20-30)% to Cold Resistance (implicit)
--------
{ Prefix Modifier "Virile" (Tier: 3) — Life }
+95(85-99) to maximum Life
{ Suffix Modifier "of the Salamander" (Tier: 7) — Elemental, Fire, Resistance }
+14(11-15)% to Fire Resistance
`

export const WAYSTONE = `Item Class: Waystones
Rarity: Rare
Blighted Journey
Waystone (Tier 15)
--------
Item Level: 79
--------
{ Prefix Modifier "A" (Tier: 1) }
Monsters have 50% increased Stun Buildup
{ Prefix Modifier "A" (Tier: 1) }
Monster Damage Penetrates 15% Elemental Resistances
{ Prefix Modifier "A" (Tier: 1) }
Monsters deal 20% of Damage as Extra Fire
{ Suffix Modifier "of A" (Tier: 1) }
-10% maximum Player Resistances
--------
Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.
`

const change = (from, to) => ({ from, to })
/** What PoB Redux answers about the build that is open in it */
export const pobAnswers = {
  get_character: { name: 'Demo Sorceress', level: 84, game: 'poe2' },
  get_items: { slots: [{ slot: 'Ring 1', itemId: 1 }, { slot: 'Ring 2', itemId: 0 }] },
  get_stats: { stats: { TotalDPS: 48200, CombinedDPS: 48200, TotalDotDPS: 0 } },
  preview_item: {
    slot: 'Ring 2',
    item: 'Blood Coil, Sapphire Ring',
    replaces: null,
    delta: {
      TotalEHP: change(9140, 10420),
      Life: change(1985, 2080),
      FireResist: change(61, 75),
      ColdResist: change(47, 75)
    },
    requirementsShort: [],
    othersShort: [],
    notCounted: []
  }
}

/** What the tabs were worth during the last week */
export const stashReadings = [41, 44, 43.5, 52, 58, 57, 63, 66].flatMap((value, i) => {
  const at = Date.now() - (8 - i) * 21 * 3_600_000
  return [{ at, tab: 'Currency', value }, { at: at + 60_000, tab: 'Essence', value: 6 + i / 2 }]
})

const box = (x, y) => ({ x, y, width: 0.03, height: 0.045 })
const reading = (over) => ({ status: 'ok', remnants: [], book: [], ...over })
/** What the main process would read on the screen, in the order of the pictures */
export const readings = {
  stash: reading({
    stash: {
      tab: 'Currency',
      isPartlyHidden: false,
      items: [['Divine Orb', 52], ['Exalted Orb', 1240], ['Chaos Orb', 96], ['Orb of Annulment', 4], ['Perfect Exalted Orb', 2]]
        .map(([name, count], i) => ({ name, count, box: box(0.05 + i * 0.05, 0.3) }))
    }
  }),
  ritual: reading({
    ritual: {
      isPartlyHidden: false,
      box: { x: 0.3, y: 0.25, width: 0.25, height: 0.4 },
      items: [['Omen of Light', 1], ['Omen of Whittling', 1], ['Perfect Exalted Orb', 1], ['Chaos Orb', 9], ['Exalted Orb', 14]]
        .map(([name, count], i) => ({ name, count, isUnique: false, box: box(0.32 + i * 0.045, 0.3 + (i % 3) * 0.1) }))
    }
  }),
  expedition: reading({
    remnants: [{ slots: 6, runes: [{ slot: 1, rune: 'Adaptive' }], uncertain: [], box: { x: 0.4, y: 0.3, width: 0.2, height: 0.05 } }]
  }),
  essences: reading({
    essences: { names: ['Greater Essence of the Body', 'Greater Essence of Haste', 'Greater Essence of Ruin'], isCorrupted: false, box: { x: 0.5, y: 0.3, height: 0.12 } }
  }),
  rumours: reading({
    rumours: {
      lines: ['Crazed Chieftain...', 'Sulphite!', "It's dry at least..."].map((text, i) => ({ text, y: 0.3 + i * 0.04 })),
      box: { x: 0.4, y: 0.25, width: 0.2, height: 0.3 }
    }
  })
}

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

/** What a seller sees: one request that waits, and the services they posted */
export const received = [{
  id: 'demo-request',
  service: 'The Arbiter of Ash',
  price: { amount: 2, currency: 'divine' },
  realm: 'poe2',
  league: LEAGUE,
  answer: null,
  ageSeconds: 12,
  buyer: { character: 'DemoBuyer', vouches: 9, positive: 9, negative: 0 }
}]
export const ownServices = [
  { id: 'demo-own-1', title: 'The Arbiter of Ash', price: { amount: 2, currency: 'divine' }, realm: 'poe2', league: LEAGUE, hidden: null },
  { id: 'demo-own-2', title: 'Xesht, We That Are One', price: { amount: 95, currency: 'exalted' }, realm: 'poe2', league: LEAGUE, hidden: 'expired' }
]

const minutesAgo = (minutes) => Date.now() - minutes * 60_000
/** Who the player has something open with */
export const contacts = {
  received: [
    { id: 'c1', player: 'StormMonkey', character: 'StormMonkey', about: 'The Arbiter of Ash', confirmed: false, whisperedAt: minutesAgo(3) },
    { id: 'c2', player: 'DemoBuyer#0000', character: null, about: 'The Arbiter of Ash', confirmed: false, whisperedAt: minutesAgo(140) }
  ],
  sent: [
    { id: 'c3', player: 'DemoSeller#0000', about: 'Trial of Chaos', message: '@DemoSeller Service: Trial of Chaos (PoEden)', state: 'accepted', canRate: true, whisperedAt: minutesAgo(25) }
  ]
}
