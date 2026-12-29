import { existsSync } from "fs";
import path from "path";
import { app, Notification, shell } from "electron";
import { autoUpdater } from "electron-updater";
import type { ServerEvents } from "./server";
import type { Logger } from "./RemoteLogger";
import type { UpdateInfo } from "../../ipc/types";

const DOWNLOADS_PAGE =
  "https://github.com/mirodrigom/poeden-overlay/releases/latest";

/**
 * Looks for a new version at every start and says so. Nothing is downloaded
 * until the player accepts; then it installs itself and opens again.
 */
export class AppUpdater {
  private _checkedAtStartup = false;
  private _info: UpdateInfo = { state: "initial" };
  private notified: string | null = null;
  // Without a reference, its click is lost when the memory is cleaned.
  private notification: Notification | null = null;

  /** For the tray, which has no page to listen to the events. */
  public onChange?: (info: UpdateInfo) => void;

  /** The portable version is one file that Windows keeps busy while it runs. */
  private readonly canInstall =
    !process.env.PORTABLE_EXECUTABLE_DIR && process.platform !== "darwin";

  get info() {
    return this._info;
  }

  private setInfo(info: UpdateInfo) {
    this._info = info;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::updater-state",
      payload: info,
    });
    this.onChange?.(info);
  }

  constructor(
    private server: ServerEvents,
    private logger: Logger,
  ) {
    setInterval(this.check, 16 * 60 * 60 * 1000);

    this.server.onEventAnyClient("CLIENT->MAIN::user-action", ({ action }) => {
      if (action === "check-for-update") {
        this.check();
      } else if (action === "update-and-restart") {
        this.update();
      }
    });

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;

    autoUpdater.on("checking-for-update", () => {
      this.setInfo({ state: "checking-for-update" });
    });
    autoUpdater.on("update-available", ({ version }) => {
      this.setInfo({
        state: "update-available",
        version,
        canInstall: this.canInstall,
      });
      this.notify(version);
    });
    autoUpdater.on("update-not-available", () => {
      this.setInfo({ state: "update-not-available", checkedAt: Date.now() });
    });
    autoUpdater.on("download-progress", ({ percent }) => {
      if (this._info.state !== "downloading") return;
      this.setInfo({ ...this._info, percent: Math.floor(percent) });
    });
    autoUpdater.on("error", (error) => {
      this.logger.write(`error [Updater] ${error.message}`);
      this.setInfo(
        this._info.state === "downloading"
          ? { state: "update-failed", version: this._info.version }
          : { state: "error", checkedAt: Date.now() },
      );
    });
  }

  checkAtStartup() {
    if (!this._checkedAtStartup) {
      this._checkedAtStartup = true;
      this.check();
    }
  }

  /** Downloads the version that was found, installs it and opens it. */
  update = async () => {
    const { _info: info } = this;
    if (info.state === "update-available" && !info.canInstall) {
      shell.openExternal(DOWNLOADS_PAGE);
      return;
    }
    if (info.state !== "update-available" && info.state !== "update-failed") {
      return;
    }
    this.setInfo({ state: "downloading", version: info.version, percent: 0 });
    try {
      await autoUpdater.downloadUpdate();
      this.logger.write(`info [Updater] Installing v${info.version}`);
      // Silent, and open again afterwards.
      autoUpdater.quitAndInstall(true, true);
    } catch {
      // handled by event
    }
  };

  private notify(version: string) {
    if (this.notified === version || !Notification.isSupported()) return;
    this.notified = version;
    this.notification = new Notification({
      title: `PoEden Overlay ${version} is available`,
      body: this.canInstall
        ? "Click here to update. The overlay closes and opens again by itself."
        : "Click here to open the downloads page.",
    });
    this.notification.on("click", this.update);
    this.notification.show();
  }

  private check = async () => {
    if (this._info.state === "downloading") return;
    // Only packaged builds know where updates come from.
    const hasSource =
      app.isPackaged &&
      existsSync(path.join(process.resourcesPath, "app-update.yml"));
    if (!hasSource) return;
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      // handled by event
    }
  };
}
