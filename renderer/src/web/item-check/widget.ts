import type { Widget } from "../overlay/widgets.js";
import type { MapCheckConfig } from "../map-check/common.js";

export const ITEM_CHECK_KEY = "Ctrl + Q";
/** The one that PoB Redux uses, unless the player changes it */
export const POB_PORT = 7315;

export interface ItemCheckWidget extends Widget {
  hotkey: string | null;
  wikiKey: string | null;
  poedbKey: string | null;
  craftOfExileKey: string | null;
  filterBladeKey: string | null;
  stashSearchKey: string | null;
  samePricedKey: string | null;
  samePricedType: "price" | "both";
  maps: MapCheckConfig;
  build: {
    /** Compare the equipment with the build open in PoB Redux */
    isOn: boolean;
    port: number;
  };
}
