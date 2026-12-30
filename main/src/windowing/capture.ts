import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { nativeImage } from "electron";
import type { Picture } from "../temple/recognize";
import type { GameWindow } from "./GameWindow";

const CAPTURE_TIMEOUT_MS = 10_000;

/** For Windows. The overlay has to be out of the way. */
export function captureFromDesktop(poeWindow: GameWindow): Picture {
  const { width, height } = poeWindow.bounds;
  const data = poeWindow.screenshot();
  if (!data.length || data.length !== width * height * 4) {
    throw new Error("The capture does not have the size of the game");
  }
  return { data, width, height, channels: 4, isBgr: true };
}

/** With the screenshot tool of KDE, which has permission to do it. */
export async function captureActiveWindow(): Promise<Picture> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "poeden-screen-"));
  try {
    const file = path.join(dir, "game.png");
    // The libraries inside the AppImage are not for the programs of the system.
    const { LD_LIBRARY_PATH: _, ...env } = process.env;
    await promisify(execFile)(
      "spectacle",
      [
        "--background",
        "--nonotify",
        "--activewindow",
        // Otherwise, with its window open, it ends before the file is written.
        "--new-instance",
        "--output",
        file,
      ],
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
