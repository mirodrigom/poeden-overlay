import type {
  ExpeditionReadResult,
  RemnantOnScreen,
} from "../../../ipc/types.ts";
import { loadItems, type ItemPictures } from "../screen-prices/items.ts";
import { findRitual, gridBox, readRitual } from "../screen-prices/ritual.ts";
import {
  findRumours,
  loadRumours,
  readRumours,
  rumoursBox,
} from "../screen-prices/rumours.ts";
import {
  findTab,
  loadWindows,
  readStash,
  tabBox,
} from "../screen-prices/stash.ts";
import type { Picture } from "../temple/recognize.ts";
import { readBook } from "./book.ts";
import { readEssences } from "./essences.ts";
import { Pixels } from "./pixels.ts";
import { findRemnants } from "./recognize.ts";

type Box = RemnantOnScreen["box"];

/** Reads what has a price in the pictures of the game. */
export class ScreenFinder {
  private windows: ReturnType<typeof loadWindows>;
  private pictures: Promise<ItemPictures>;
  private rumours: ReturnType<typeof loadRumours>;

  constructor(dir: string) {
    this.windows = loadWindows(dir);
    this.pictures = loadItems(dir);
    this.rumours = loadRumours(dir);
    // They are awaited later, and there it can be handled.
    this.windows.catch(() => {});
    this.pictures.catch(() => {});
    this.rumours.catch(() => {});
  }

  /** `onFound` says where the window is, before reading what it has. */
  async find(
    picture: Picture,
    onFound: (box: Box) => void,
  ): Promise<ExpeditionReadResult> {
    const nothing = { status: "ok" as const, remnants: [], book: [] };
    const pixels = new Pixels(picture);
    const windows = await this.windows;
    const tab = findTab(windows, pixels);
    if (tab) {
      onFound(tabBox(windows, pixels, tab));
      const stash = readStash(windows, await this.pictures, pixels, tab);
      return { ...nothing, stash };
    }
    const grid = findRitual(windows.ritual, pixels);
    if (grid) {
      onFound(gridBox(pixels, grid));
      const pictures = await this.pictures;
      const ritual = readRitual(pictures, windows.glyphs, pixels, grid);
      return { ...nothing, ritual };
    }
    const rumours = await this.rumours;
    const panel = findRumours(rumours, pixels);
    if (panel) {
      onFound(rumoursBox(pixels, panel));
      return { ...nothing, rumours: readRumours(rumours, pixels, panel) };
    }
    const essences = readEssences(pixels);
    if (essences) return { ...nothing, essences };
    const book = readBook(pixels);
    // The book covers part of the remnants, so their slots cannot be counted.
    const remnants = book.length ? [] : findRemnants(pixels);
    return book.length || remnants.length
      ? { status: "ok", remnants, book }
      : { status: "not-found" };
  }
}
