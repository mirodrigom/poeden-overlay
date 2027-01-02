"use strict";

import { app, systemPreferences } from "electron";
import { uIOhook } from "uiohook-napi";
import os from "node:os";
import path from "node:path";
import { startServer, eventPipe, server } from "./server";
import { Logger } from "./RemoteLogger";
import { GameWindow } from "./windowing/GameWindow";
import { OverlayWindow } from "./windowing/OverlayWindow";
import { Shortcuts } from "./shortcuts/Shortcuts";
import { AppUpdater } from "./AppUpdater";
import { AppTray, OPEN_PANEL_ARG } from "./AppTray";
import { PanelWindow } from "./windowing/PanelWindow";
import { OverlayVisibility } from "./windowing/OverlayVisibility";
import { GameLogWatcher } from "./host-files/GameLogWatcher";
import { PoedenApi } from "./poeden";
import { TradeApi } from "./trade";
import { PobApi } from "./pob";
import { PobApp, takeWantedBuild } from "./pob-app";
import { StashHistoryStore } from "./host-files/StashHistoryStore";
import { installExtension, VUEJS_DEVTOOLS } from "electron-devtools-installer";
import { FileWriter } from "./host-files/FileWriter";
import { ExpeditionReader } from "./expedition/ExpeditionReader";
import { TempleReader } from "./temple/TempleReader";
import { installLauncher } from "./linux-launcher";
import { catchListenerErrors } from "./input-hook";

// After an update on Linux, this copy starts while the old one still closes.
const waitUntil =
  Date.now() + (process.env.APPIMAGE_SILENT_INSTALL ? 15_000 : 0);
const isUpdated = Boolean(process.env.APPIMAGE_SILENT_INSTALL);
while (!app.requestSingleInstanceLock({ isUpdated })) {
  if (Date.now() >= waitUntil) {
    app.exit();
    break;
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
}
delete process.env.APPIMAGE_SILENT_INSTALL;

// The one of the installer: Windows shows no notifications without it.
app.setAppUserModelId("com.poeden.overlay");

if (process.platform !== "darwin") {
  app.disableHardwareAcceleration();
}
app.enableSandbox();
let tray: AppTray;

(async () => {
  if (process.platform === "darwin") {
    async function ensureAccessibilityPermission(): Promise<boolean> {
      if (systemPreferences.isTrustedAccessibilityClient(false)) return true;

      // Trigger the system prompt
      systemPreferences.isTrustedAccessibilityClient(true);

      const maxWaitTime = 15000; // 15 seconds
      const startTime = Date.now();

      return await new Promise((resolve) => {
        const interval = setInterval(() => {
          if (systemPreferences.isTrustedAccessibilityClient(false)) {
            clearInterval(interval);
            resolve(true);
          }

          // Stop waiting if time runs out
          if (Date.now() - startTime > maxWaitTime) {
            clearInterval(interval);
            resolve(false);
          }
        }, 1000);
      });
    }
    const hasPermission = await ensureAccessibilityPermission();
    if (!hasPermission) {
      console.warn("Accessibility permission not granted, exiting");
      app.quit();
      return;
    }
    console.log("Accessibility permission granted, starting app");
  }

  app.on("ready", async () => {
    const logger = new Logger(eventPipe);
    const poeWindow = new GameWindow();
    const panel = new PanelWindow(poeWindow);
    tray = new AppTray(eventPipe, panel);
    // Opening the app again, for example from its icon
    app.on("second-instance", (_e, _argv, _dir, data) => {
      // This one only waits for the app to close.
      if ((data as { isUpdated?: boolean } | null)?.isUpdated) return;
      panel.open();
    });
    if (process.argv.includes("--no-overlay")) {
      // Then the panel is the only window, and closing it must not quit.
      app.on("window-all-closed", () => {});
    }
    const appUpdater = new AppUpdater(eventPipe, logger);
    tray.watchUpdates(appUpdater);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _poedenApi = new PoedenApi(server, logger);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _tradeApi = new TradeApi(server, logger);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _pobApi = new PobApi(server, logger);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _pobApp = new PobApp(server, logger);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _stashHistory = new StashHistoryStore(server, logger);
    const fileWriter = new FileWriter(eventPipe, logger);
    const gameLogWatcher = new GameLogWatcher(eventPipe, logger, fileWriter);

    if (process.env.VITE_DEV_SERVER_URL) {
      try {
        await installExtension(VUEJS_DEVTOOLS);
        logger.write("info Vue Devtools installed");
      } catch (error) {
        logger.write(`error installing Vue Devtools: ${error}`);
        console.log(`error installing Vue Devtools: ${error}`);
      }
    }
    process.addListener("uncaughtException", (err) => {
      logger.write(`error [uncaughtException] ${err.message}, ${err.stack}`);
    });
    process.addListener("unhandledRejection", (reason) => {
      logger.write(`error [unhandledRejection] ${(reason as Error).stack}`);
    });

    if (process.platform === "linux" && process.env.APPIMAGE) {
      try {
        const desktop = app.getPath("desktop");
        const files = installLauncher({
          appImage: process.env.APPIMAGE,
          icon: path.join(__dirname, process.env.STATIC!, "icon-256.png"),
          dataHome:
            process.env.XDG_DATA_HOME ||
            path.join(app.getPath("home"), ".local/share"),
          // Without a desktop folder, some systems answer with the home.
          desktop: desktop === app.getPath("home") ? undefined : desktop,
          stateFile: path.join(app.getPath("userData"), "launcher"),
        });
        for (const file of files) logger.write(`info Launcher: ${file}`);
      } catch (error) {
        logger.write(`error installing the launcher: ${error}`);
      }
    }

    setTimeout(
      async () => {
        const overlay = new OverlayWindow(eventPipe, logger, poeWindow);
        // eslint-disable-next-line no-new
        new OverlayVisibility(eventPipe, overlay);
        // eslint-disable-next-line no-new
        new TempleReader(eventPipe, logger, overlay, poeWindow);
        const shortcuts = await Shortcuts.create(
          logger,
          overlay,
          poeWindow,
          eventPipe,
          new ExpeditionReader(eventPipe, logger, overlay, poeWindow),
        );
        eventPipe.onEventAnyClient(
          "CLIENT->MAIN::update-host-config",
          (cfg) => {
            overlay.updateOpts(
              cfg.overlayKey,
              cfg.windowTitle,
              cfg.hideOverlayOnBlur,
            );
            shortcuts.updateActions(
              cfg.shortcuts,
              cfg.stashScroll,
              cfg.logKeys,
              cfg.restoreClipboard,
              cfg.language,
            );
            shortcuts.updateDelay(cfg.initialDelay);
            gameLogWatcher.restart(cfg.clientLog ?? "", cfg.readClientLog);
            appUpdater.checkAtStartup();
            fileWriter.restart(cfg.libraryAlpha, cfg.libraryOutputPath);
          },
        );
        catchListenerErrors(uIOhook, (message) => {
          logger.write(message);
        });
        uIOhook.start();
        console.log("uIOhook started");
        const port = await startServer(
          appUpdater,
          logger,
          () => overlay.trackedTitle,
        );
        // TODO: move up (currently crashes)
        logger.write(`info ${os.type()} ${os.release} / v${app.getVersion()}`);
        overlay.loadAppPage(port);
        tray.serverPort = port;
        panel.setPort(port);
        if (await takeWantedBuild()) panel.open("build");
        else if (process.argv.includes(OPEN_PANEL_ARG)) panel.open();
      },
      // fixes(linux): window is black instead of transparent
      process.platform === "linux" ? 1000 : 0,
    );
  });
})();
