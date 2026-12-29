import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { nativeImage } from "electron";
import type { TempleReadResult } from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { GameWindow } from "../windowing/GameWindow";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import { readTempleConsole, type Picture } from "./recognize";

const CAPTURE_TIMEOUT_MS = 10_000;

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

function captureFromDesktop(poeWindow: GameWindow): Picture {
  const { width, height } = poeWindow.bounds;
  const data = poeWindow.screenshot();
  if (!data.length || data.length !== width * height * 4) {
    throw new Error("The capture does not have the size of the game");
  }
  return { data, width, height, channels: 4, isBgr: true };
}

/** With the screenshot tool of KDE, which has permission to do it. */
async function captureActiveWindow(): Promise<Picture> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "poeden-temple-"));
  try {
    const file = path.join(dir, "game.png");
    // The libraries inside the AppImage are not for the programs of the system.
    const { LD_LIBRARY_PATH: _, ...env } = process.env;
    await promisify(execFile)(
      "spectacle",
      ["--background", "--nonotify", "--activewindow", "--output", file],
      { env, timeout: CAPTURE_TIMEOUT_MS },
    );
    const image = nativeImage.createFromBuffer(await fs.readFile(file));
    if (image.isEmpty()) throw new Error("The capture is empty");
    return {
      data: image.toBitmap(),
      ...image.getSize(),
      channels: 4,
      isBgr: true,
    };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
