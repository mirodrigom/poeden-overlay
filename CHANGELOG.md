# Changelog

Notes for the next release go under "Unreleased". `npm run release` gives them a version.

## Unreleased

## 0.5.1 (2027-01-01)

- **Newer prices**: the overlay asks for prices every 10 minutes while you use it, instead of 31, and the card says how old each one is. The Currency Exchange of the game can still be different, as its ratio changes all the time.
- **Temple Planner** (Path of Exile 2): the link to see it on PoEden opens the temple that you have in the overlay, with its cards and medallions. Before, it opened the last one saved in your browser.
- **Modifiers that were not recognized** (Path of Exile 2): the price check knows the modifiers that the game added or changed in its last patches, such as the one of Cradle of Blood that says "Cannot be used more than once per second", and the corruptions of Headhunter. It also reads the ones that keep their sign, such as "Grenade Skills have +1 Cooldown Use".

## 0.5.0 (2026-12-31)

- **Clipboard**: after checking an item with `Ctrl + D`, what you had copied is always put back. Before, the text of the item stayed, unless you turned on an option.
- **Price check**: `Ctrl + D` no longer searches in the trade site by itself. You choose the modifiers first, and putting the mouse over **Search** is enough to search.
- **Listings**: after opening the overlay again, it no longer waits for the trade site when it does not have to.
- **Ritual** (Path of Exile 2): `Ctrl + E` with the rewards open shows the ones that are worth something. You change the minimum on the overlay itself. The ones that you kept for later are grey, and some only differ in their colour: it says which ones each can be, with their prices.
- **Value of the stash** (Path of Exile 2): `Ctrl + E` with a special tab open shows what each stack is worth and the total. The tabs that you read are added up until you close the overlay. It says when something covers part of the tab, and which numbers it could not read.
- **Expedition**: the gems that only come from Expedition have no price in poe.ninja. Now you can see what they cost with one click, which makes one search in the trade site. The recipe of 3 Greater Exalted Orbs also has its price now.
- **Island Rumours** (Path of Exile 2, in English): `Ctrl + E` with the Uncharted Waters panel open says which island each rumour is about, what it has and which one is best. You can change how good each one is.
- **Reading the screen** (`Ctrl + E`): it says that it is working while it reads, and pressing the key again does not start over.
- **Price of tablets** (Path of Exile 2): `Ctrl + D` over a magic or rare tablet searches for others with the same modifiers and uses when you put the mouse over **Search**. Before, it showed the price of the kind of tablet, without its modifiers.
- **Tablets and waystones** (Path of Exile 2, in English): in **Search**, choose the modifiers that you want and the ones that you do not, and it writes the search for the stash. You can save it and give it a key. For tablets, it also says which modifiers the expensive ones have and what each one is worth, with one search in the trade site for each click, and it can choose the valuable ones for you.
- **Pale Sovereign's Demand** (Path of Exile 2): the price check recognizes its 97 Affinities. It searches by the largest one that the jewel has, and you can add the others.
- **Uniques with unrevealed modifiers** (Path of Exile 2), such as Heart of the Well: the price check no longer shows the price of the revealed ones, which can be much lower. **Search** finds others that are also unrevealed.
- **Pictures of items** (Path of Exile 2): 352 items that had no picture now have one.
- **Search tab**: the lists of stash searches are no longer beside it. They are in **Settings > Stash searches**, with their keys.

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
