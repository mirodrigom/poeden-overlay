# Changelog

Notes for the next release go under "Unreleased". `npm run release` gives them a version.

## Unreleased

- **Clipboard**: after checking an item with `Ctrl + D`, what you had copied is always put back. Before, the text of the item stayed, unless you turned on an option.

## 0.4.0 (2026-12-30)

- **Game that minimizes**: the panel explains, once, what to do if the game minimizes when you open the overlay: set it to Windowed Fullscreen. The overlay does not read the settings of the game, so everyone sees it.
- **Game in another language**: the price check explains it, and one button changes the overlay to the language of the game and checks the item again. Path of Exile 1 also tells you, before it only said that the item could not be read.
- **Items that cannot be read**: their text no longer goes out of the window.
- **Help**: the README has a Troubleshooting section.
- **Expedition prices** (Path of Exile 2): `Ctrl + E` shows what the recipes are worth, in divine, chaos or exalted orbs. With the **Runeshape Combinations** book open, the price is beside each recipe. With it closed, the recipes are under each remnant on the screen, also the ones that you have not discovered, and the most valuable remnant is marked. If the screen cannot be read, you enter the remnant by hand. The key is in **Settings > Keys**.
- **Essences, experimental** (Path of Exile 2, in English): `Ctrl + E` over a monster imprisoned by essences shows what each one is worth, and if it is worth using a Vaal Orb on it: how probable it is to end up with something better, and by how much. The chances are approximate: the game does not publish them.
- **KDE on Wayland**: the overlay no longer opens behind the game when the game was already running, and it can read the screen while Spectacle is open.

## 0.3.0 (2026-12-29)

- **Item prices in Path of Exile 1**: `Ctrl + D` works in both games. The game has to be in English, Russian, Korean or Traditional Chinese.
- **Exchange rate in Path of Exile 1**: it shows even when PoEden has no price for the Divine Orb itself.
- **Without the game**: click the icon in the system tray, or open the app again, and the panel opens in a window. It closes when you go to the game.
- **Services**: they refresh every time you open the panel on that tab. On the other tabs, they are not asked for.

## 0.2.0 (2026-12-29)

- **Updates**: the overlay looks for a new version when it starts and tells you. If you accept, it downloads it, installs it and opens again. From 0.1.0 you have to download this version by hand, once. The panel shows your version at the top.
- **Launcher on Linux**: the first time, the AppImage adds itself to the applications menu and the desktop.
- **Icon**: larger.

## 0.1.0 (2026-12-29)

First release, for Windows and Linux.

- **Prices**: `Ctrl + D` over an item. Currency and uniques show their price, and the rest the listings of the trade site. The same search is not asked again for 15 minutes.
- **Services**: carries, ascendancies and leveling from PoEden. Contacting a seller writes the message in the game chat, and you send it.
- **Vaal Temple**: the PoEden planner over the game. **Read screen** copies your temple and your cards from the Temple Console, on Windows and on KDE with the game on Wayland.
- **Search and cheat sheets**: saved stash searches, and your own images while you hold a key.
- **Path of Exile 1 or 2**: choose the game at the top of the panel, and it changes the league, the services and the exchange rates. For now, item prices and the temple are only for Path of Exile 2.
- **Settings**: in the panel, by section. Every change applies at once.
