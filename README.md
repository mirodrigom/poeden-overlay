# PoEden Overlay

Overlay for Path of Exile 2, on Windows and Linux (Proton/Wine).

- **Prices**: point at an item and press the hotkey. Currency and uniques show their price, from poe.ninja through PoEden. The rest show the listings of the trade site: choose the stats and search again.
- **Services**: carries, ascendancies, leveling and the rest of what PoEden lists. Contacting a seller writes the message in the game chat, and you press Enter to send it.
- **Vaal Temple**: the PoEden temple planner over the game. With your temple and the cards on offer, it says which to play and where. **Read screen** copies them from the Temple Console: it takes one capture when you click, reads it on your computer and does not keep it. This works on Windows, and on KDE with the game on Wayland; otherwise, copy them by hand.

## Screenshots

**Services**, with the message for the seller written in the game chat:

<img src="./docs/images/services.png" width="720" alt="Panel with the most searched services, their offers and prices. One offer shows the message for its seller.">

| Price of a unique | Listings of a rare |
| --- | --- |
| <img src="./docs/images/price-unique.png" width="350" alt="A unique focus with its price, the change over 7 days and how to get it."> | <img src="./docs/images/price-rare.png" width="350" alt="A rare bow with the stats to search for and the listings found."> |

**Vaal Temple**, after reading the screen:

<img src="./docs/images/temple.png" width="720" alt="The temple planner with 18 tiles read from the Temple Console.">

Settings live in the same panel, by section, and every change applies at once.

<img src="./docs/images/settings.png" width="720" alt="The settings of the panel, on the section for keys.">

The services, sellers and prices in these images are made up.

## Install

Download it from [Releases](https://github.com/mirodrigom/poeden-overlay/releases):

| File | For |
| --- | --- |
| `…-windows-setup.exe` | Windows, with an installer |
| `…-windows-portable.exe` | Windows, without installing. It keeps its settings in `%APPDATA%`, not next to the file |
| `…-linux-x86_64.AppImage` | Linux. Make it executable and open it |

The files are not signed, so Windows shows "Windows protected your PC" the first time: choose **More info** and **Run anyway**. The app does not update itself.

Run the game in **Windowed Fullscreen**. In exclusive fullscreen nothing can be drawn over it. If the game runs as administrator, the overlay has to as well.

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

### Screenshots

`npm run screenshots` in `main` makes the images of this page again, with the invented data of `main/build/demo`. Build the renderer first.

### Releases

1. Write what changed under "Unreleased" in [CHANGELOG.md](./CHANGELOG.md) and merge it to `main`.
2. In `main`, run `npm run release -- 0.2.0`. It sets the version, commits, tags and pushes.

GitHub Actions then builds the three files and publishes them. Before that, it installs the app on Windows and tries it over a fake game: hotkeys, price check, screen reading and chat. If something fails, nothing is published. The same check runs in every pull request.

## Credits

Fork of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2), itself a fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade). MIT, see [LICENSE](./LICENSE). The `docs/` folder (except `docs/images`) and `DEVELOPING.md` are theirs and describe the original app.

Do not send changes from here to Exiled Exchange 2: its AI policy does not accept code written with these tools.

Game artwork, such as the item icons in the services list, is property of Grinding Gear Games.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
