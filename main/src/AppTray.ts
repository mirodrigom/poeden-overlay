import path from "path";
import { app, Tray, Menu, shell, nativeImage } from "electron";
import type { ServerEvents } from "./server";
import type { AppUpdater } from "./AppUpdater";
import type { PanelWindow } from "./windowing/PanelWindow";

/** Opens the panel at the start: it was open before a restart. */
export const OPEN_PANEL_ARG = "--open-panel";

export class AppTray {
  private tray: Tray;
  serverPort = 0;
  private updater?: AppUpdater;

  constructor(
    server: ServerEvents,
    private panel: PanelWindow,
  ) {
    let trayImage = nativeImage.createFromPath(
      path.join(
        __dirname,
        process.env.STATIC!,
        process.platform === "win32" ? "icon.ico" : "icon.png",
      ),
    );

    if (process.platform === "darwin") {
      // Mac image size needs to be smaller, or else it looks huge. Size
      // guideline is from https://iconhandbook.co.uk/reference/chart/osx/
      trayImage = trayImage.resize({ width: 22, height: 22 });
    }

    this.tray = new Tray(trayImage);
    this.tray.setToolTip(`PoEden Overlay v${app.getVersion()}`);
    // On Mac, a click already opens the menu.
    if (process.platform !== "darwin") {
      this.tray.on("click", () => {
        this.panel.open();
      });
    }
    this.rebuildMenu();

    server.onEventAnyClient("CLIENT->MAIN::user-action", ({ action }) => {
      if (action === "quit") {
        app.quit();
      } else if (action === "restart") {
        // These two run from a temporary copy, which goes away with the app.
        const execPath =
          process.env.APPIMAGE ?? process.env.PORTABLE_EXECUTABLE_FILE;
        app.relaunch({
          ...(execPath && { execPath }),
          args: [
            ...process.argv.slice(1).filter((arg) => arg !== OPEN_PANEL_ARG),
            ...(this.panel.isOpen ? [OPEN_PANEL_ARG] : []),
          ],
        });
        app.quit();
      }
    });
  }

  watchUpdates(updater: AppUpdater) {
    this.updater = updater;
    let version = "";
    updater.onChange = (info) => {
      // Not at every step of the download: it would close an open menu.
      const found = info.state === "update-available" ? info.version : "";
      if (found === version) return;
      version = found;
      this.rebuildMenu();
    };
  }

  rebuildMenu() {
    const update = this.updater?.info;
    const contextMenu = Menu.buildFromTemplate([
      ...(update?.state === "update-available"
        ? [
            {
              label: `Update to ${update.version}`,
              click: () => {
                this.updater!.update();
              },
            },
            { type: "separator" as const },
          ]
        : []),
      {
        label: "Open PoEden",
        click: () => {
          this.panel.open();
        },
      },
      {
        label: "Open in Browser",
        click: () => {
          shell.openExternal(`http://localhost:${this.serverPort}`);
        },
      },
      { type: "separator" },
      {
        label: "Open config folder",
        click: () => {
          shell.openPath(path.join(app.getPath("userData"), "apt-data"));
        },
      },
      {
        label: "Quit",
        click: () => {
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(contextMenu);
  }
}
