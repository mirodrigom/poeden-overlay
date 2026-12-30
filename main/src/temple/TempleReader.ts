import type { TempleReadResult } from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { GameWindow } from "../windowing/GameWindow";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import { captureActiveWindow, captureFromDesktop } from "../windowing/capture";
import { readTempleConsole, type Picture } from "./recognize";

/**
 * Reads the Temple Console when the player asks for it. The picture is not kept
 * after reading it, and it never leaves the computer.
 */
export class TempleReader {
  private isBusy = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
  ) {
    this.server.onEventAnyClient("OVERLAY->MAIN::read-temple", () => {
      if (this.isBusy) return;
      this.isBusy = true;
      this.read()
        .catch((e): TempleReadResult => {
          this.logger.write(`error [Temple] ${(e as Error).message}`);
          return { status: "capture-failed" };
        })
        .then((payload) => {
          this.isBusy = false;
          this.server.sendEventTo("broadcast", {
            name: "MAIN->OVERLAY::temple-reading",
            payload,
          });
        });
    });
  }

  private async read(): Promise<TempleReadResult> {
    const picture = await this.capture();
    if (!picture) return { status: "unavailable" };
    const reading = readTempleConsole(picture);
    return reading ? { status: "ok", ...reading } : { status: "not-found" };
  }

  private async capture(): Promise<Picture | null> {
    if (process.platform === "win32") {
      return await this.overlay.withOverlayAside(() =>
        captureFromDesktop(this.poeWindow),
      );
    }
    if (!this.overlay.canShowGameAlone) return null;
    return await this.overlay.withGameAlone(captureActiveWindow);
  }
}
