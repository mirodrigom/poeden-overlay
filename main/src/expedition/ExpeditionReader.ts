import type { ExpeditionReadResult } from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { Picture } from "../temple/recognize";
import { captureActiveWindow, captureFromDesktop } from "../windowing/capture";
import type { GameWindow } from "../windowing/GameWindow";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import { readBook } from "./book";
import { readEssences } from "./essences";
import { Pixels } from "./pixels";
import { findRemnants } from "./recognize";

/**
 * Finds the remnants or the essences on the screen when the player presses the key. The picture
 * is not kept after reading it, and it never leaves the computer.
 */
export class ExpeditionReader {
  private isBusy = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
  ) {}

  async read() {
    if (this.isBusy) return;
    this.isBusy = true;
    try {
      const payload = await this.findOnScreen();
      // The player went to another window in the meantime.
      if (!this.poeWindow.isActive) return;
      this.server.sendEventTo("broadcast", {
        name: "MAIN->OVERLAY::expedition-reading",
        payload,
      });
      this.overlay.assertOverlayActive();
    } finally {
      this.isBusy = false;
    }
  }

  private async findOnScreen(): Promise<ExpeditionReadResult> {
    try {
      const pixels = new Pixels(await this.capture());
      const essences = readEssences(pixels);
      if (essences) return { status: "ok", remnants: [], book: [], essences };
      const book = readBook(pixels);
      // The book covers part of the remnants, so their slots cannot be counted.
      const remnants = book.length ? [] : findRemnants(pixels);
      return book.length || remnants.length
        ? { status: "ok", remnants, book }
        : { status: "not-found" };
    } catch (e) {
      this.logger.write(`error [Expedition] ${(e as Error).message}`);
      // There is no screenshot tool of KDE.
      const { code, syscall } = e as NodeJS.ErrnoException;
      const isMissing = code === "ENOENT" && !!syscall?.startsWith("spawn");
      return { status: isMissing ? "unavailable" : "capture-failed" };
    }
  }

  private async capture(): Promise<Picture> {
    if (process.platform === "win32") {
      return await this.overlay.withOverlayAside(() =>
        captureFromDesktop(this.poeWindow),
      );
    }
    // The key also works over the overlay when KWin controls the windows.
    if (this.overlay.canShowGameAlone) await this.overlay.focusGame();
    return await captureActiveWindow();
  }
}
