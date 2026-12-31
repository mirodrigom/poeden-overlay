import path from "path";
import type { ExpeditionReadResult } from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { Picture } from "../temple/recognize";
import { captureActiveWindow, captureFromDesktop } from "../windowing/capture";
import type { GameWindow } from "../windowing/GameWindow";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import { FinderThread } from "./FinderThread";

/**
 * Finds what can have a price on the screen (the stash, the rewards of a Ritual,
 * essences, remnants) when the player presses the key. The picture
 * is not kept after reading it, and it never leaves the computer.
 */
export class ExpeditionReader {
  private isBusy = false;
  private finder = new FinderThread(
    path.join(__dirname, process.env.RECOGNITION!),
  );

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
  ) {}

  /** Does nothing if it is still working on the last time. */
  async read() {
    if (this.isBusy) return;
    this.isBusy = true;
    try {
      const start = Date.now();
      // Meanwhile, it loads what it needs.
      this.finder.start();
      const picture = await this.capture().catch(this.toFailure);
      // The player went to another window in the meantime.
      if (!this.poeWindow.isActive) return;
      if ("status" in picture) {
        this.send(picture);
        this.overlay.assertOverlayActive();
        return;
      }

      this.send({ status: "reading" });
      this.overlay.assertOverlayActive();
      const captured = Date.now();
      const result = await this.finder
        .find(picture, (box) => {
          if (this.overlay.isInteractable)
            this.send({ status: "reading", box });
        })
        .catch(this.toFailure);
      const seconds = (from: number, to: number) =>
        ((to - from) / 1000).toFixed(1);
      this.logger.write(
        `info [Expedition] Captured in ${seconds(start, captured)} s, read in ${seconds(captured, Date.now())} s`,
      );
      // The player closed it before it ended.
      if (this.overlay.isInteractable) this.send(result);
    } finally {
      this.isBusy = false;
    }
  }

  private send(payload: ExpeditionReadResult) {
    this.server.sendEventTo("broadcast", {
      name: "MAIN->OVERLAY::expedition-reading",
      payload,
    });
  }

  private toFailure = (e: unknown): ExpeditionReadResult => {
    this.logger.write(`error [Expedition] ${(e as Error).message}`);
    // There is no screenshot tool of KDE.
    const { code, syscall } = e as NodeJS.ErrnoException;
    const isMissing = code === "ENOENT" && !!syscall?.startsWith("spawn");
    return { status: isMissing ? "unavailable" : "capture-failed" };
  };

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
