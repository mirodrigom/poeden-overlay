# PoEden Overlay

Overlay for Path of Exile 2, on Windows and Linux (Proton/Wine).

- **Prices**: point at an item and press the hotkey. Currency and uniques show their price, from poe.ninja through PoEden. The rest show the listings of the trade site: choose the stats and search again.
- **Services**: carries, ascendancies, leveling and the rest of what PoEden lists. Contacting a seller writes the message in the game chat, and you press Enter to send it.
- **Vaal Temple**: the PoEden temple planner over the game. With your temple and the cards on offer, it says which to play and where. **Read screen** copies them from the Temple Console: it takes one capture when you click, reads it on your computer and deletes it. For now this needs KDE with the game on Wayland; otherwise, copy them by hand.

<img src="./docs/images/services.png" width="448" alt="Services grouped in sections such as Pinnacle bosses and Ascendancy, each with its icon, price, reviews and a Contact button. One shows the message written in the game chat.">

| Unique | Rare |
| --- | --- |
| <img src="./docs/images/price-unique.png" width="400" alt="A unique amulet with its price and the change over 7 days."> | <img src="./docs/images/price-rare.png" width="400" alt="A rare ring with the stats to search for."> |

The services and prices in these images are made up.

You need a PoEden API key. Create it in your PoEden settings and paste it in the overlay settings.

## What it does and does not do

- **Listings come from the trade site's internal endpoints (`/api/trade2`)**, as in Awakened PoE Trade and Exiled Exchange 2. [GGG's developer policy](https://www.pathofexile.com/developer/docs) does not allow using endpoints that it does not document, so using this is at your own risk.
- It searches once for each item you check or each time you press **Search**, from your computer, and waits when the site asks to. Only the three routes that a price check needs are reachable; `main/specs/rules.test.mjs` checks this. PoEden's servers never receive the listings or your session.
- One key press or click does one thing in the game. No message is sent for you.
- It does not read the game's memory or its configuration. It reads `Client.txt` only if you turn that on.
- The API key stays in the main process, encrypted with the system keyring. Without a keyring, it is kept only until you close the app.

## Native Wayland games on KDE

With `PROTON_ENABLE_WAYLAND=1`, for example to use HDR, X11 apps cannot see the game. On KDE Plasma the overlay then loads a small script in KWin that reports which window is active and where the game is. It is removed when you quit.

The overlay key, the price check, the chat commands and the stash searches work. The first time, KDE asks for permission to control the keyboard: the overlay uses it to copy the item under your cursor. Stash tab scrolling needs the game on X11, and widgets are hidden while you play. If the overlay is killed, the keys can stay taken until you open it again.

## Development

Needs Node 22.18 or newer.

```shell
cd renderer && npm ci && npm run dev
# in another shell
cd main && npm ci && npm run dev
```

`POEDEN_URL=http://localhost:2020` points it at a local PoEden.

| | renderer | main |
| --- | --- | --- |
| Tests | `npx vitest run` | `npm test` |
| Types | `npm run check-types` | `npm run check-types` |
| Build | `npm run build` | `npm run build`, then `npm run package` |

## Credits

Fork of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2), itself a fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade). MIT, see [LICENSE](./LICENSE). The `docs/` folder (except `docs/images`) and `DEVELOPING.md` are theirs and describe the original app.

Do not send changes from here to Exiled Exchange 2: its AI policy does not accept code written with these tools.

Game artwork, such as the item icons in the services list, is property of Grinding Gear Games.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
