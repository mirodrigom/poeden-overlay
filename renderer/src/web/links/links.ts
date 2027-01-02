import type { Game } from "../Config";

/** Pages of the community. They open in the browser of the player. */
interface Link {
  /** Also the key of its description, `links.about_<id>` */
  id: string;
  name: string;
  url: Partial<Record<Game, string>>;
}

export const LINK_GROUPS: Array<{ id: string; icon: string; links: Link[] }> = [
  {
    id: "prices",
    icon: "fa-coins",
    links: [
      {
        id: "ninja_economy",
        name: "poe.ninja",
        url: {
          poe1: "https://poe.ninja/poe1/economy",
          poe2: "https://poe.ninja/poe2/economy",
        },
      },
      {
        id: "scout",
        name: "poe2scout",
        url: { poe2: "https://poe2scout.com" },
      },
      {
        id: "trade",
        name: "Path of Exile Trade",
        url: {
          poe1: "https://www.pathofexile.com/trade",
          poe2: "https://www.pathofexile.com/trade2",
        },
      },
    ],
  },
  {
    id: "builds",
    icon: "fa-user-shield",
    links: [
      {
        id: "ninja_builds",
        name: "poe.ninja Builds",
        url: {
          poe1: "https://poe.ninja/poe1/builds",
          poe2: "https://poe.ninja/poe2/builds",
        },
      },
      {
        id: "maxroll",
        name: "Maxroll",
        url: {
          poe1: "https://maxroll.gg/poe",
          poe2: "https://maxroll.gg/poe2",
        },
      },
      {
        id: "mobalytics",
        name: "Mobalytics",
        url: {
          poe1: "https://mobalytics.gg/poe",
          poe2: "https://mobalytics.gg/poe-2",
        },
      },
      {
        id: "planner",
        name: "PoE Planner",
        url: {
          poe1: "https://poeplanner.com",
          poe2: "https://poeplanner.com",
        },
      },
    ],
  },
  {
    id: "items",
    icon: "fa-hammer",
    links: [
      {
        id: "craft",
        name: "Craft of Exile",
        url: {
          poe1: "https://www.craftofexile.com/?game=poe1",
          poe2: "https://www.craftofexile.com/?game=poe2",
        },
      },
      {
        id: "filterblade",
        name: "FilterBlade",
        url: {
          poe1: "https://www.filterblade.xyz/?game=Poe1",
          poe2: "https://www.filterblade.xyz/?game=Poe2",
        },
      },
      {
        id: "regex",
        name: "Path of Exile Regex",
        url: { poe1: "https://poe.re", poe2: "https://poe2.re" },
      },
    ],
  },
  {
    id: "learn",
    icon: "fa-book-open",
    links: [
      {
        id: "wiki",
        name: "Path of Exile Wiki",
        url: {
          poe1: "https://www.poewiki.net",
          poe2: "https://www.poe2wiki.net",
        },
      },
      {
        id: "db",
        name: "PoEDB",
        url: {
          poe1: "https://poedb.tw/us/",
          poe2: "https://poe2db.tw/us/",
        },
      },
      {
        id: "lab",
        name: "PoELab",
        url: { poe1: "https://www.poelab.com" },
      },
      {
        id: "patches",
        name: "Patch Notes",
        url: {
          poe1: "https://www.pathofexile.com/forum/view-forum/366",
          poe2: "https://www.pathofexile.com/forum/view-forum/2212",
        },
      },
      {
        id: "reddit",
        name: "Reddit",
        url: {
          poe1: "https://www.reddit.com/r/pathofexile/",
          poe2: "https://www.reddit.com/r/PathOfExile2/",
        },
      },
    ],
  },
];

/** The ones that exist for a game */
export function linksOf(game: Game) {
  return LINK_GROUPS.map(({ links, ...group }) => ({
    ...group,
    links: links.flatMap(({ id, name, url }) => {
      const address = url[game];
      return address ? [{ id, name, url: address }] : [];
    }),
  }));
}
