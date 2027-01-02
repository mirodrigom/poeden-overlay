# Changelog

Notes for the next release go under "Unreleased". `npm run release` gives them a version.

## Unreleased

## 0.6.0 (2027-01-02)

- **Requests between overlays**: in **Services**, a green dot marks the sellers who are playing with the overlay open. Press **Contact carry** and they see it over their game, with a sound. They accept with one click, which invites you to their party, or say that they are busy, and you see the answer. If nobody answers in 5 minutes, you can whisper.
- **Only sellers who are online** (**Services**): a red dot and **Not available** mark the ones who are not, until they open the overlay or PoEden. The list refreshes every minute.
- **Most popular** (**Services**): it counts the deals that the seller accepted or confirmed, and not every click. Before, it was **Most searched**.
- **Region**: in **Services**, the region of a seller is in green when it is yours, and in red when it is not. Yours is the one of your PoEden account.
- **Your whispers**: next to the panel, as in PoEden, who contacted you and who you contacted. `Alt + C` opens them alone, without the panel. Invite them, write to them, and say if you traded or not, each with one click. The flag reports a player to PoEden.
- **Latest version for services**: to contact sellers, or to appear as online, the overlay has to be the latest version. If it is not, it says so in red, with a button to update.
- **Pin the panel on Linux with the game on Wayland**: the pin beside the X also works there. The panel stays over the game when you click outside, and a click on it uses it again. While you play, what it shows renews itself every 2 seconds.
- **Closing a pinned panel**: the X closes it and takes the pin away. The pin alone does not close it.
- **Holding the overlay key on Linux with the game on Wayland**: it opens or closes the overlay once. Before, it opened and closed many times.
- **Your services**: the new **Requests** tab has what you were asked, what you asked for and what you have posted, and says if something is hidden because you have to renew it. **Do not disturb** stops the requests and hides that you are online.
- **Is it good for me?** (Path of Exile 2): `Ctrl + Q` over an item. Over a waystone, it marks the modifiers that are dangerous, with the worst first. Some come marked, and you change each one with a click. Over equipment, it compares it with your build. `Ctrl + D` is still the price.
- **Compare with my build** (Path of Exile 2, in English): how your damage, effective life and resistances would change with the item, with the numbers of Path of Building. It needs PoB Redux, a free program of another author, open on the same computer. **Settings > My build** downloads its last version on Windows and Linux. Opened from the overlay, it connects by itself. The installer for Windows also asks if you want it. It is off until you turn it on, and it never changes your build.
- **Report a bug**: in **Settings**, you write what happened and it opens the form of GitHub already filled, with the version, your system and the log without your personal folders. You see it before sending it, and you need a GitHub account.
- **Links**: a new tab with good pages of the community for the game that you play: poe.ninja, Craft of Exile, Maxroll, FilterBlade, PoEDB, the wiki and others. They open in your browser.
- **Wealth** (Path of Exile 2): each tab of the stash that you read with `Ctrl + E` is saved on your computer, and the new **Wealth** tab shows how what you have changes.
- **7-day change**: the lists of the stash and Ritual show how the price of each thing changed this week.
- **Value of the stash** (Path of Exile 2): it reads how many there are of the things with a bright picture, such as Perfect Essences. Before, many had “× ?”, and some counted as one.
- **Vendors** (Path of Exile 2, in English): in **Search**, choose what you want, such as movement speed, life or resistances, and it writes the search for the vendor.
- **Items that were missing** (Path of Exile 2): 37 items that the game added in its last patches, such as Bat Idol, and the uniques with a Runeforged or Runemastered base. Before, those uniques were searched with their normal base. Bases and modifiers have names in more languages.
- **Overseer Tablets** (Path of Exile 2): the price check searches for additional Strongboxes, Shrines, Essences and Azmeri Spirits with the modifier that these tablets have. Before, it used the one of the other tablets.
- **Runes of an item** (Path of Exile 2): they are recognized when the item increases the effect of what is in its sockets.
- **Mageblood** (Path of Exile 2): with one Legacy chosen and two repeated, the search no longer finds the ones that repeat others.
- **Listings in other orbs** (Path of Exile 2): a price in Greater or Perfect orbs, or in others, is also converted to divine, chaos or exalted orbs.
- **All modifiers selected by default**: the option also works with waystones.
- **Settings > Waystones**: three modifiers of Path of Exile 1 that came marked as "outdated" are gone. What you chose stays.
- **Linux**: chat commands such as `/hideout` wait for the chat to open. Before, the text could go to the game.
- **Small game windows, or a large text size**: the texts at the top of the panel no longer cover each other, and more tabs fit on the left.
- **Errors reading the keyboard or the mouse**: they no longer close the overlay, and the log says what happened.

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
