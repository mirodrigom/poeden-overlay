<div align="center">

<img src="./main/build/icons/128x128.png" width="96" alt="">

# PoEden Overlay

**Know what an item is worth, if it is good for you and what to take, without leaving Path of Exile.**

[![Windows installer](https://img.shields.io/badge/Windows-Installer-0078D4?style=for-the-badge)](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-windows-setup.exe)
[![Windows portable](https://img.shields.io/badge/Windows-Portable-5C2D91?style=for-the-badge)](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-windows-portable.exe)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-E95420?style=for-the-badge&logo=linux&logoColor=white)](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-linux-x86_64.AppImage)

[![Latest release](https://img.shields.io/github/v/release/mirodrigom/poeden-overlay?color=c8963e&label=latest)](https://github.com/mirodrigom/poeden-overlay/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/mirodrigom/poeden-overlay/total?color=c8963e)](https://github.com/mirodrigom/poeden-overlay/releases)
[![Build](https://github.com/mirodrigom/poeden-overlay/actions/workflows/main.yml/badge.svg?branch=main)](https://github.com/mirodrigom/poeden-overlay/actions/workflows/main.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

**Is it safe?** The code is open and GitHub builds every file from it. The [notes of each release](https://github.com/mirodrigom/poeden-overlay/releases/latest) link to the VirusTotal reports of its files.

**Something fails?** [Report it](https://github.com/mirodrigom/poeden-overlay/issues/new?template=bug.yml) · **An idea?** [Suggest it](https://github.com/mirodrigom/poeden-overlay/issues/new?template=idea.yml)

[What it does](#what-it-does) · [By game](#everything-by-game) · [Requirements](#requirements) · [Install](#install) · [Troubleshooting](#troubleshooting) · [Report a problem](#report-a-problem) · [How it works](#how-it-works) · [poeden.com](https://poeden.com)

</div>

## What it does

### Know what it is worth

`Ctrl + D` over an item. Currency and uniques show their price at once. For a rare, choose the modifiers that matter and see what others ask for.

| A unique | A rare |
| --- | --- |
| <img src="./docs/images/price-unique.png" width="350" alt="A unique focus with its price, the change over 7 days and how to get it."> | <img src="./docs/images/price-rare.png" width="350" alt="A rare bow with the stats to search for and the listings found."> |

### Know if it is good for you

`Ctrl + Q` over a waystone marks what can kill you. Over equipment, it says what changes in your build, with the numbers of Path of Building through [PoB Redux](https://pobredux.com).

| A waystone | A ring, against your build |
| --- | --- |
| <img src="./docs/images/waystone.png" width="350" alt="A waystone with two dangerous modifiers in red and one to be careful with in orange."> | <img src="./docs/images/build.png" width="350" alt="A ring that is better than the one of the build, with the change in life and resistances."> |

### One key for what is on the screen

`Ctrl + E` reads the screen and says what is worth taking.

| A tab of the stash | The rewards of a Ritual |
| --- | --- |
| <img src="./docs/images/stash.png" width="350" alt="The value of a currency tab, its most valuable stacks and how it changed."> | <img src="./docs/images/ritual.png" width="350" alt="The Ritual rewards that are worth something, with their prices."> |

| The recipes of a remnant | Island Rumours |
| --- | --- |
| <img src="./docs/images/expedition.png" width="350" alt="The most valuable recipes of an Expedition remnant, with their runes."> | <img src="./docs/images/rumours.png" width="350" alt="Three island rumours with stars, and the best one marked."> |

| Essences: corrupt them or not? |
| --- |
| <img src="./docs/images/essences.png" width="350" alt="What the essences of a monster are worth, and what corrupting them can give."> |

### Hire a carry, or sell yours

The services of [PoEden](https://poeden.com) without leaving the game, with the reputation of each seller. A green dot means that they are playing now: press **Contact carry** and they see it over their game.

<img src="./docs/images/services.png" width="720" alt="The services panel, with the most popular carries, their offers and prices.">

If you are the seller, one click accepts and invites:

<img src="./docs/images/request.png" width="384" alt="A request for a service over the game, with buttons to accept, say that you are busy or mute.">

`Alt + C` shows only who contacted you and who you contacted, without the panel:

<img src="./docs/images/whispers.png" width="304" alt="The list of whispers, with buttons to invite, whisper, and say that you traded.">

### Your Vaal Temple, read from the screen

**Read screen** copies your rooms and cards, and the planner says which to play and where.

<img src="./docs/images/temple.png" width="720" alt="The temple planner with 18 tiles read from the Temple Console.">

### See your wealth grow

Each tab that you read with `Ctrl + E` is added to the chart. It is saved only on your computer.

<img src="./docs/images/wealth.png" width="720" alt="A chart of what the tabs of the stash were worth during the week.">

### Searches, written for you

Choose what you want in a vendor item, a tablet or a waystone, and it writes the text for the search box of the game.

<img src="./docs/images/vendors.png" width="720" alt="Modifiers to look for in a vendor, and the search that they make.">

### Good pages, at hand

<img src="./docs/images/links.png" width="720" alt="Links to pages of the community, such as poe.ninja, Maxroll and Craft of Exile.">

The services, sellers, builds and prices in these images are made up.

## Everything, by game

| | | PoE 1 | PoE 2 |
| --- | --- | :---: | :---: |
| 💰 **Item prices** | `Ctrl + D` over an item. Currency and uniques show their price; for the rest, you choose the modifiers and see the listings of the trade site | ✅ | ✅ |
| ⚔️ **Services** | Carries, ascendancies and leveling from PoEden. It writes the message for the seller and you send it | ✅ | ✅ |
| 🏛️ **Vaal Temple** | Which cards to play and where. **Read screen** copies your temple from the console | — | ✅ |
| 💥 **Expedition** | `Ctrl + E` shows what each recipe of the remnants on the screen is worth | — | ✅ |
| 💎 **Essences** (experimental) | `Ctrl + E` shows what the essences of an imprisoned monster are worth, and if corrupting them pays | — | ✅ |
| 🩸 **Ritual** | `Ctrl + E` marks the rewards that are worth something. You choose from what price on the overlay itself | — | ✅ |
| 📦 **Value of the stash** | `Ctrl + E` with a special tab open (currency, essences, runes…) shows what it is worth | — | ✅ |
| 📈 **Wealth** | How much your tabs are worth over time. It is saved only on your computer | — | ✅ |
| 🛡️ **Is it good for me?** | `Ctrl + Q` over a waystone marks its dangerous modifiers. Over equipment, it compares it with your build, through [PoB Redux](https://pobredux.com) | — | ✅ |
| 🏝️ **Island Rumours** | `Ctrl + E` on Uncharted Waters says which island each rumour is about and which one is best. In English | — | ✅ |
| 🧭 **Tablets, waystones and vendors** | You choose the modifiers and it writes the search for the stash or the vendor. In English | — | ✅ |
| 🔗 **Links** | Good pages of the community, such as poe.ninja, Craft of Exile and the wiki. They open in your browser | ✅ | ✅ |
| 🔎 **Stash searches** | Your saved searches, with one key | ✅ | ✅ |
| 🗺️ **Cheat sheets** | Your own images, while you hold a key | ✅ | ✅ |
| 💬 **Chat commands** | `/hideout` and others, with one key | ✅ | ✅ |

`Shift + Space` opens the panel. Choose the game and the league at the top.

The items of Path of Exile 1 are read with the game in English, Russian, Korean or Traditional Chinese.

Without the game, click the icon in the system tray, or open the app again: the same panel opens in a window. It closes when you go to the game.

## Requirements

| | Windows | Linux |
| --- | --- | --- |
| **System** | Windows 10 or 11, 64-bit | x86-64, with X11 or XWayland. The builds are made and tested on Ubuntu 22.04 |
| **Game** | Windowed Fullscreen | Windowed Fullscreen, with Proton or Wine. For the game on native Wayland, KDE Plasma |
| **Disk** | About 400 MB | About 130 MB |
| **Also** | Internet, and a free [PoEden](https://poeden.com) account | The same |

**Read screen** needs Windows, or KDE with the game on Wayland. Elsewhere you copy the temple by hand. **Expedition**, **Ritual**, **Essences**, **Island Rumours** and **Value of the stash** need Windows, or KDE with Spectacle; elsewhere you can only enter the remnants of Expedition, by hand.

## Install

1. Download the file for your system:

   | File | For |
   | --- | --- |
   | [Installer](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-windows-setup.exe) | Windows |
   | [Portable](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-windows-portable.exe) | Windows, without installing. It keeps its settings in `%APPDATA%`, not next to the file |
   | [AppImage](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/PoEden-Overlay-linux-x86_64.AppImage) | Linux. Make it executable: `chmod +x PoEden-Overlay-linux-x86_64.AppImage`. The first time, it adds a launcher to the menu and the desktop |

2. Open it. The files are not signed, so Windows shows "Windows protected your PC" the first time: choose **More info** and **Run anyway**. [`SHA256SUMS.txt`](https://github.com/mirodrigom/poeden-overlay/releases/latest/download/SHA256SUMS.txt) has the checksums.
3. Create an API key in your [PoEden settings](https://poeden.com/settings) and paste it in the overlay.
4. Put the game in **Windowed Fullscreen**: nothing can be drawn over exclusive fullscreen. If the game runs as administrator, the overlay has to as well.

The app looks for a new version on GitHub every time it starts. If there is one, it tells you: choose **Update now**, and it downloads it, installs it and opens again. The portable version takes you to the download instead.

## Troubleshooting

### The game minimizes when I open the overlay

The game is in exclusive **Fullscreen**. The overlay takes the focus when it opens, and in that mode the game minimizes when it loses it.

1. In the game, open the graphics options and set the display mode to **Windowed Fullscreen**.
2. Close the game and open it again, to check that the change was saved.

If it goes back to **Fullscreen** (Path of Exile 2, on Windows), you can change it by hand. The overlay never reads or changes this file:

1. Close the game completely. It can write its settings when it closes, and replace your changes.
2. Open `Documents\My Games\Path of Exile 2\poe2_production_Config.ini` and make a copy of it.
3. Change these two lines, which are in the `[DISPLAY]` section, and save:

   ```ini
   borderless_windowed_fullscreen=true
   fullscreen=false
   ```

4. Open the game.

If you use the NVIDIA App or GeForce Experience, check that it does not optimize the game automatically: its optimized profile can turn **Fullscreen** on again.

### The price check closes when I move the mouse

This is intended. `Ctrl + D` opens a quick view, which closes when you release `Ctrl` and move the mouse away.

- **To use the window:** hold `Ctrl` until the mouse is over it.
- **To keep it open:** press `Ctrl + Alt + D` instead.

These are the default keys. If the game minimizes when the mouse reaches the window, see the section above.

## Report a problem

Reports are how this gets fixed. You need a GitHub account and about two minutes:

1. **[Search the open issues](https://github.com/mirodrigom/poeden-overlay/issues)**. If yours is there, add a comment with your system instead of a new one.
2. **Pick a form:**

   [![Something fails](https://img.shields.io/badge/🐞_Something_fails-Report_it-d73a4a?style=for-the-badge)](https://github.com/mirodrigom/poeden-overlay/issues/new?template=bug.yml)
   [![An idea](https://img.shields.io/badge/💡_An_idea-Suggest_it-2ea043?style=for-the-badge)](https://github.com/mirodrigom/poeden-overlay/issues/new?template=idea.yml)

3. **Fill it in.** From the overlay, **Settings → Report a bug** opens it with your version, system and logs. What helps most depends on the problem:

   | Problem | Include |
   | --- | --- |
   | It does not open, or a key does nothing | The logs: **Settings → Advanced** |
   | An item is read wrong, or its price | The text of the item: `Ctrl + C` over it in the game, then paste it |
   | **Read screen** gets the temple wrong | A full screenshot of the Temple Console, without cropping |
   | Anything else | What you did, what happened and what you expected, in that order |

   The form also asks for the version (**Settings → About**) and your system. One problem per issue, please.

> [!WARNING]
> Issues are public. Never paste your API key or the cookies of the trade site.

A security problem goes in a [private report](https://github.com/mirodrigom/poeden-overlay/security/advisories/new). For listings, accounts or vouches, use the **Feedback** button of [poeden.com](https://poeden.com). To send code, read [CONTRIBUTING.md](./CONTRIBUTING.md).

## How it works

<img src="./docs/images/how-it-works.svg" alt="The game and the overlay run on your computer. Prices, services and the temple planner use poeden.com. Price checks go straight from your computer to the GGG trade site.">

- **PoEden** gets your API key and what you ask for: a league, a category, or the message for a seller. It never gets your trade listings or your session of the trade site.
- **The trade site** is asked from your computer, only when you press **Search** or put the mouse over it, or when you press **See price**. Checking an item does not ask it anything. The overlay follows the limits that the site announces in each answer and waits when it has to.
- **The trade cache** answers the same search again for 15 minutes without asking the site. It also counts as the same if only the order or the stats that are off change. **↻** asks again.

## What it does and does not do

- **Listings come from the trade site's internal endpoints (`/api/trade` for Path of Exile 1, `/api/trade2` for 2)**, as in Awakened PoE Trade and Exiled Exchange 2. [GGG's developer policy](https://www.pathofexile.com/developer/docs) does not allow using endpoints that it does not document, so using this is at your own risk.
- Only the three routes that a price check needs are reachable; `main/specs/rules.test.mjs` checks this. PoEden's servers never receive the listings or your session.
- One key press or click does one thing in the game. No message to another player is sent for you. Only chat commands are, such as `/hideout`, or `/invite` when you accept a request: one for each press or click.
- It takes one picture of the screen for each key press, and only then. The picture is read on your computer and is not kept.
- It does not read the game's memory or its configuration. It reads `Client.txt` only if you turn that on.
- The API key stays in the main process, encrypted with the system keyring. Without a keyring, it is kept only until you close the app.

## Native Wayland games on KDE

With `PROTON_ENABLE_WAYLAND=1`, for example to use HDR, X11 apps cannot see the game. On KDE Plasma the overlay then loads a small script in KWin that reports which window is active and where the game is. It is removed when you quit.

The overlay key, the price check, the chat commands and the stash searches work. The first time, KDE asks for permission to control the keyboard: the overlay uses it to copy the item under your cursor. Stash tab scrolling needs the game on X11, and widgets are hidden while you play. If the overlay is killed, the keys can stay taken until you open it again.

## Settings

They live in the same panel, by section, and every change applies at once.

<img src="./docs/images/settings.png" width="720" alt="The settings of the panel, on the section for keys.">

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

`npm run screenshots` in `main` makes the images of this page again, with the invented data of `main/build/demo`. Build the renderer first. Run it before each release, as the images also show the version.

### Releases

1. Write what changed under "Unreleased" in [CHANGELOG.md](./CHANGELOG.md) and merge it to `main`.
2. In `main`, run `npm run release -- 0.2.0`. It sets the version, commits, tags and pushes.

GitHub Actions then builds the three files and publishes them. Before that, it installs the app on Windows and tries it over a fake game: hotkeys, price check, screen reading and chat. It also checks that an older version updates itself to the new one. If something fails, nothing is published. The same check runs in every pull request.

## Credits

Fork of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2), itself a fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade), which also gives the item data of [Path of Exile 1](./renderer/src/poe1/README.md). MIT, see [LICENSE](./LICENSE). The `docs/` folder (except `docs/images`) and `DEVELOPING.md` are theirs and describe the original app.

The recognition of Ritual rewards, stash tabs and island rumours, and the modifiers of tablets and waystones, come from [poe2pricer](https://github.com/meshkov/poe2pricer) and [poe2-ritual-checker](https://github.com/Dev-Jahn/poe2-ritual-checker), both MIT: see [main/data/NOTICE.md](./main/data/NOTICE.md).

Do not send changes from here to Exiled Exchange 2: its AI policy does not accept code written with these tools.

Game artwork, such as the item icons in the services list, is property of Grinding Gear Games.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
