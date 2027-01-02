import { promises as fs } from "fs";
import path from "path";
import { setTimeout as sleep } from "node:timers/promises";
import { app, type BrowserWindow, type Rectangle } from "electron";
import type { KWinBridge } from "./KWinBridge";

/** To follow the panel when the player moves it. It is a cheap look. */
const LOOK_MS = 150;
const REFRESH_MS = 2000;
const CAPTURE_TIMEOUT_MS = 3000;

/** The part of the page with what the player pinned, also if there is more */
const VISIBLE_AREA = `(() => {
  const boxes = [...document.querySelectorAll('[data-pinned]')]
    .map((e) => e.getBoundingClientRect())
    .filter((b) => b.width && b.height);
  if (!boxes.length) return null;
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.left))));
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.top))));
  const right = Math.min(innerWidth, Math.ceil(Math.max(...boxes.map((b) => b.right))));
  const bottom = Math.min(innerHeight, Math.ceil(Math.max(...boxes.map((b) => b.bottom))));
  if (right <= x || bottom <= y) return null;
  const b = document.querySelector("[data-clickable-in-game]")?.getBoundingClientRect();
  return {
    x, y, width: right - x, height: bottom - y, pageWidth: innerWidth, pageHeight: innerHeight,
    clickable: b?.width ? { x: b.left, y: b.top, width: b.width, height: b.height } : null,
  };
})()`;

type VisibleArea = Rectangle & {
  pageWidth: number;
  pageHeight: number;
  /** The rest lets the clicks go to the game. */
  clickable: Rectangle | null;
};

/**
 * On Wayland no window of an X11 app can be over a fullscreen game that has
 * the focus. So KWin itself shows a picture of what the player pinned, and the
 * overlay waits below the game. A click on the picture of the panel opens it.
 */
export class PinnedView {
  private run = 0;
  private shownAt = "";
  private area: VisibleArea | null = null;
  private last: Buffer | null = null;
  private readonly file = path.join(
    app.getPath("userData"),
    "apt-data",
    "kwin",
    "pinned.png",
  );

  constructor(
    private readonly window: BrowserWindow,
    private readonly kwin: KWinBridge,
    /** Where the game is, in the pixels of KWin */
    private readonly game: () => Rectangle,
    private readonly onError: (e: unknown) => void,
  ) {}

  /** KWin hides it by itself while the overlay is open. */
  show() {
    this.place().catch(this.onError);
    this.start();
  }

  /** From 0 to 1 over the clickable part, to pixels of the page */
  toPage({ x, y }: { x: number; y: number }) {
    const part = this.area?.clickable;
    if (!part) return null;
    return {
      x: Math.round(part.x + x * part.width),
      y: Math.round(part.y + y * part.height),
    };
  }

  /** Again from the start, to draw soon what just changed */
  private async start() {
    const run = ++this.run;
    let seen = "";
    let drawn = "";
    let drawnAt = 0;
    const look = async () => {
      const area: VisibleArea | null =
        await this.window.webContents.executeJavaScript(VISIBLE_AREA);
      if (run !== this.run) return;
      const now = JSON.stringify(area);
      // While it moves, it waits for the last place.
      const isStill = now === seen;
      seen = now;
      if (!isStill) return;
      if (now === drawn && Date.now() - drawnAt < REFRESH_MS) return;
      if (await this.draw(run, area)) {
        drawn = now;
        drawnAt = Date.now();
      }
    };
    while (run === this.run && !this.window.isDestroyed()) {
      await sleep(LOOK_MS);
      if (run === this.run) await look().catch(this.onError);
    }
  }

  stop() {
    this.run++;
    this.last = null;
    this.area = null;
    this.hide();
    fs.rm(this.file, { force: true }).catch(this.onError);
  }

  /** False if it could not */
  private async draw(run: number, area: VisibleArea | null) {
    if (!area) {
      this.area = null;
      this.hide();
      return true;
    }
    // Before KWin gives the window the size of the game, all is out of place.
    const game = this.game();
    const ratio = area.pageWidth / area.pageHeight / (game.width / game.height);
    if (Math.abs(ratio - 1) > 0.02) return false;
    const { x, y, width, height } = area;
    const image = await Promise.race([
      this.window.webContents.capturePage({ x, y, width, height }),
      sleep(CAPTURE_TIMEOUT_MS, null),
    ]);
    if (run !== this.run || !image || image.isEmpty()) return false;

    const pixels = image.toBitmap();
    if (!this.last?.equals(pixels)) {
      this.last = pixels;
      // KWin reads it by itself, so it never finds half of one.
      await fs.writeFile(`${this.file}.new`, image.toPNG(), { mode: 0o600 });
      await fs.rename(`${this.file}.new`, this.file);
    }
    if (run !== this.run) return false;
    this.area = area;
    await this.place();
    return true;
  }

  private async place() {
    const { area } = this;
    if (!area) return;
    const game = this.game();
    // The page and KWin can have different scales.
    const kx = game.width / area.pageWidth;
    const ky = game.height / area.pageHeight;
    const onScreen = ({ x, y, width, height }: Rectangle) => ({
      x: Math.round(game.x + x * kx),
      y: Math.round(game.y + y * ky),
      width: Math.round(width * kx),
      height: Math.round(height * ky),
    });
    const place = onScreen(area);
    const clickable = area.clickable && onScreen(area.clickable);
    const key = JSON.stringify([place, clickable]);
    if (key === this.shownAt) return;
    this.shownAt = key;
    await this.kwin.showPicture(this.file, place, clickable);
  }

  private hide() {
    if (!this.shownAt) return;
    this.shownAt = "";
    this.kwin.hidePicture().catch(this.onError);
  }
}
