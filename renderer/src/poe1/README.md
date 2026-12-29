# Path of Exile 1

How to read an item of the first game and search for it. Loaded only when the player chooses that game.

`data`, `parser`, `price-check/filters`, `price-check/trade-request.ts` and `public/data/poe1` come from [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade) 3.30.103 (commit `038ff623`, MIT, © Alexander Drozdov and contributors). The changes are:

- The trade filters use `listingType`, like the ones of the second game.
- Nothing here calls the trade site or poe.ninja: `trade/listings.ts` makes the searches, and the prices come from PoEden (`prices.ts`).

For a new league, copy `items.ndjson`, `stats.ndjson` and `client_strings.js` of each language from their latest version.
