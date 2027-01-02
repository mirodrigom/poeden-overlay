import type { MinPrice } from "../screen-prices/prices";
import type { RumourStars } from "../rumours/rumours";
import type { PanelTab } from "../panel/tabs";

export interface Widget {
  wmId: number;
  wmType: string;
  wmTitle: string;
  wmWants: "show" | "hide";
  wmZorder: number | "exclusive" | null;
  wmFlags: Array<WellKnownFlag | string>;
}

export interface WidgetSpec {
  type: string;
  instances: "single" | "multi";
  trNameKey?: string;
  initInstance?: () => Widget;
  defaultInstances?: () => Widget[];
}

export type WellKnownFlag =
  | "uninitialized"
  | "menu::skip"
  | "has-browser"
  | "invisible-on-blur"
  | "hide-on-blur"
  | "hide-on-focus"
  | "ignore-ui-visibility";

export interface Anchor {
  pos: string;
  x: number;
  y: number;
}

export interface PanelWidget extends Widget {
  /** Top left corner, in % of the window */
  anchor: Pick<Anchor, "x" | "y">;
  tab: PanelTab;
  /** Shown over the game while this key is down */
  cheatSheetKey: string | null;
  /** `url` of the image in use */
  cheatSheet: string | null;
}

export interface PriceCheckWidget extends Widget {
  hotkey: string | null;
  hotkeyHold: string;
  hotkeyLocked: string | null;
  showSeller: false | "account" | "ign";
  searchStatRange: number;
  showRateLimitState: boolean;
  apiLatencySeconds: number;
  collapseListings: "api" | "app";
  smartInitialSearch: boolean;
  lockedInitialSearch: boolean;
  activateStockFilter: boolean;
  showCursor: boolean;
  requestPricePrediction: boolean;
  /** Shows the official trade site next to the stats of rare items */
  tradeInOverlay: boolean;
  defaultAllSelected: boolean;
  itemHoverTooltip: "off" | "keybind" | "always";
  alwaysShowTier: boolean;
  coreCurrency: "exalted" | "chaos";
  currencyVolume: "none" | "value" | "item" | "both";
  defaultCurrency: string | null;
  listingType: "online" | "any" | "available" | "securable" | "onlineleague";
  initialDelay: number;
  savedAugments: {
    [key: string]: Array<string | null>;
  };
  showItemCheck: boolean;
}

export type ServicesWidget = Widget;

export interface WhispersWidget extends Widget {
  /** Opens it without the panel */
  hotkey: string | null;
}

export type TempleWidget = Widget;

export interface ExpeditionWidget extends Widget {
  /** Reads what can have a price on the screen */
  hotkey: string | null;
  /** What costs less has no price over it. */
  minPrices: { ritual: MinPrice; stash: MinPrice };
  /** What the player thinks of the islands */
  rumourStars: RumourStars;
}

export interface DelveGridWidget extends Widget {
  toggleKey: string | null;
}

export interface ImageStripWidget extends Widget {
  images: Array<{
    id: number;
    url: string;
  }>;
}
