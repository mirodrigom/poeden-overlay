import path from "path";
import { app, BrowserWindow, dialog, shell, Menu } from "electron";
import {
  OverlayController,
  OVERLAY_WINDOW_OPTS,
} from "electron-overlay-window";
import type { ServerEvents } from "../server";
import type { Logger } from "../RemoteLogger";
import type { GameWindow } from "./GameWindow";
import { KWinBridge, type GameInfo } from "./KWinBridge";

/** Windows lose and gain the focus one after the other, not at once. */
const FOCUS_SETTLE_MS = 150;
const GAME_FOCUS_TIMEOUT_MS = 2000;

export class OverlayWindow {
  public isInteractable = false;
  public wasUsedRecently = true;
  private window?: BrowserWindow;
  private overlayKey: string = "Shift + Space";
  private isOverlayKeyUsed = false;
  private shouldShowOverlay = true;
  private hideOverlayOnBlur = false;
  private isTracking = false;
  /** Set only while the game runs natively on Wayland */
  private kwin?: KWinBridge;
  private focusTimer?: NodeJS.Timeout;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private poeWindow: GameWindow,
  ) {
    this.server.onEventAnyClient(
      "OVERLAY->MAIN::focus-game",
      this.assertGameActive,
    );
    this.poeWindow.on("active-change", this.handlePoeWindowActiveChange);
    this.poeWindow.onAttach(this.handleOverlayAttached);

    this.server.onEventAnyClient("CLIENT->MAIN::used-recently", (e) => {
      this.wasUsedRecently = e.isOverlay;
    });

    if (process.argv.includes("--no-overlay")) return;

    this.server.onEventAnyClient("OVERLAY->MAIN::render-state", (e) => {
      this.shouldShowOverlay = e.shouldShow;
      this.syncWindowVisibility();
    });

    this.window = new BrowserWindow({
      icon: path.join(__dirname, process.env.STATIC!, "icon.png"),
      ...OVERLAY_WINDOW_OPTS,
      width: 800,
      height: 600,
      webPreferences: {
        allowRunningInsecureContent: false,
        webviewTag: true,
        spellcheck: false,
      },
    });

    this.window.setMenu(
      Menu.buildFromTemplate([
        { role: "editMenu" },
        { role: "reload" },
        { role: "toggleDevTools" },
      ]),
    );

    this.window.webContents.on("before-input-event", this.handleExtraCommands);
    this.window.webContents.on(
      "did-attach-webview",
      (_, webviewWebContents) => {
        webviewWebContents.on("before-input-event", this.handleExtraCommands);
      },
    );

    this.window.webContents.setWindowOpenHandler((details) => {
      shell.openExternal(details.url);
      return { action: "deny" };
    });
  }

  loadAppPage(port: number) {
    const url =
      process.env.VITE_DEV_SERVER_URL || `http://localhost:${port}/index.html`;

    if (!this.window) {
      shell.openExternal(url);
      return;
    }

    if (process.env.VITE_DEV_SERVER_URL) {
      this.window.loadURL(url);
      this.window.webContents.openDevTools({ mode: "detach", activate: false });
    } else {
      this.window.loadURL(url);
    }
  }

  assertOverlayActive = () => {
    if (!this.isInteractable) {
      this.isInteractable = true;

      if (this.kwin) {
        // The script in KWin places it over the game and gives it the focus.
        this.window?.show();
        this.poeWindow.isActive = false;
        return;
      }

      this.onOverlayActive();

      OverlayController.activateOverlay();
      this.poeWindow.isActive = false;
    }
  };

  assertGameActive = () => {
    if (this.isInteractable) {
      this.isInteractable = false;

      if (this.kwin) {
        this.kwin.focusGame().catch(this.logKWinError);
        this.window?.hide();
        this.poeWindow.isActive = true;
        return;
      }

      OverlayController.focusTarget();
      this.poeWindow.isActive = true;

      this.onGameActive();
    }
  };

  toggleActiveState = () => {
    this.isOverlayKeyUsed = true;
    if (this.isInteractable) {
      this.assertGameActive();
    } else {
      this.assertOverlayActive();
    }
  };

  /** Only when KWin controls the windows */
  get canShowGameAlone() {
    return Boolean(this.kwin) && this.isInteractable;
  }

  /** Hides the overlay during the task, with the game as the active window. */
  async withGameAlone<T>(task: () => Promise<T>): Promise<T> {
    const { kwin } = this;
    if (!kwin) throw new Error("The game cannot be shown alone");
    const isGameActive = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("The game did not get the focus"));
      }, GAME_FOCUS_TIMEOUT_MS);
      kwin.once("game", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    this.assertGameActive();
    try {
      await isGameActive;
      return await task();
    } finally {
      this.assertOverlayActive();
    }
  }

  updateOpts(
    overlayKey: string,
    windowTitle: string,
    hideOverlayOnBlur: boolean,
  ) {
    this.overlayKey = overlayKey;
    this.hideOverlayOnBlur = hideOverlayOnBlur;
    this.updateKWinHotkey();
    if (this.isTracking) return;
    this.isTracking = true;

    if (this.window && KWinBridge.isSupported()) {
      this.trackWithKWin(windowTitle);
    } else {
      this.poeWindow.attach(this.window, windowTitle);
    }
  }

  /**
   * Waits for the game to know if it runs on X11 or natively on Wayland. For
   * X11 the script is removed, and everything works as on other desktops.
   */
  private async trackWithKWin(windowTitle: string) {
    const kwin = new KWinBridge();
    const useX11 = () => {
      this.kwin = undefined;
      this.poeWindow.waylandBounds = null;
      this.poeWindow.attach(this.window, windowTitle);
    };

    let isDecided = false;
    kwin.on("game", (info) => {
      if (!isDecided) {
        isDecided = true;
        if (info.isX11) {
          kwin.stop().catch(this.logKWinError);
          useX11();
          return;
        }
        this.kwin = kwin;
        this.logger.write("info [Overlay] PoE2 runs on Wayland, using KWin");
        this.poeWindow.waylandBounds = info;
        // Electron sends this when the window opens, after the KWin script.
        this.window?.setAlwaysOnTop(true);
        this.handleOverlayAttached();
      }
      this.handleKWinGameActive(info);
    });
    kwin.on("overlay", () => {
      clearTimeout(this.focusTimer);
    });
    kwin.on("other", () => {
      clearTimeout(this.focusTimer);
      this.focusTimer = setTimeout(this.handleKWinBlur, FOCUS_SETTLE_MS);
    });
    kwin.on("closed", () => {
      if (this.kwin) this.handleKWinBlur();
    });
    kwin.on("hotkey", () => {
      if (this.kwin) this.toggleActiveState();
    });
    kwin.on("lost", () => {
      this.logger.write("error [Overlay] Lost the connection with KWin");
    });

    try {
      await kwin.start(windowTitle);
    } catch (e) {
      this.logKWinError(e);
      if (!isDecided) {
        isDecided = true;
        useX11();
      }
      return;
    }

    app.once("will-quit", (e) => {
      if (isDecided && !this.kwin) return;
      e.preventDefault();
      kwin
        .stop()
        .catch(() => {})
        .finally(() => {
          app.quit();
        });
    });
  }

  private logKWinError = (e: unknown) => {
    this.logger.write(`error [Overlay] KWin: ${(e as Error).message}`);
  };

  private updateKWinHotkey() {
    const isNeeded = this.poeWindow.isActive || this.isInteractable;
    this.kwin
      ?.setHotkey(isNeeded ? this.overlayKey : null)
      .catch(this.logKWinError);
  }

  private handleKWinGameActive(info: GameInfo) {
    clearTimeout(this.focusTimer);
    this.poeWindow.waylandBounds = info;
    if (this.isInteractable) this.window?.hide();
    this.poeWindow.isActive = true;
    this.updateKWinHotkey();
  }

  private handleKWinBlur = () => {
    if (!this.kwin) return;
    if (this.isInteractable) {
      this.isInteractable = false;
      this.window?.hide();
      // The game was already inactive, so this would not be sent.
      this.handlePoeWindowActiveChange(false);
    }
    this.poeWindow.isActive = false;
    this.updateKWinHotkey();
  };

  private handleExtraCommands = (
    event: Electron.Event,
    input: Electron.Input,
  ) => {
    if (input.type !== "keyDown") return;

    let { code, control: ctrlKey, shift: shiftKey, alt: altKey } = input;

    if (code.startsWith("Key")) {
      code = code.slice("Key".length);
    } else if (code.startsWith("Digit")) {
      code = code.slice("Digit".length);
    }

    if (shiftKey && altKey) code = `Shift + Alt + ${code}`;
    else if (ctrlKey && shiftKey) code = `Ctrl + Shift + ${code}`;
    else if (ctrlKey && altKey) code = `Ctrl + Alt + ${code}`;
    else if (altKey) code = `Alt + ${code}`;
    else if (ctrlKey) code = `Ctrl + ${code}`;
    else if (shiftKey) code = `Shift + ${code}`;

    switch (code) {
      case "Escape":
      case "Ctrl + W": {
        event.preventDefault();
        process.nextTick(this.assertGameActive);
        break;
      }
      case this.overlayKey: {
        event.preventDefault();
        process.nextTick(this.toggleActiveState);
        break;
      }
    }
  };

  private handleOverlayAttached = (hasAccess?: boolean) => {
    if (hasAccess === false) {
      this.logger.write(
        "error [Overlay] PoE2 is running with administrator rights",
      );

      dialog.showErrorBox(
        "PoE2 window - No access",
        // ----------------------
        "Path of Exile 2 is running with administrator rights.\n" +
          "\n" +
          "You need to restart PoEden Overlay with administrator rights.",
      );
    } else {
      this.server.sendEventTo("broadcast", {
        name: "MAIN->OVERLAY::overlay-attached",
        payload: undefined,
      });
    }
    this.syncWindowVisibility();
  };

  private handlePoeWindowActiveChange = (isActive: boolean) => {
    if (isActive && this.isInteractable) {
      this.isInteractable = false;
    }
    this.server.sendEventTo("broadcast", {
      name: "MAIN->OVERLAY::focus-change",
      payload: {
        game: isActive,
        overlay: this.isInteractable,
        usingHotkey: this.isOverlayKeyUsed,
      },
    });
    this.isOverlayKeyUsed = false;
    this.syncWindowVisibility();
  };

  private syncWindowVisibility() {
    if (!this.window || !this.hideOverlayOnBlur || this.kwin) return;

    if (
      this.isInteractable ||
      (this.shouldShowOverlay && this.poeWindow.isActive)
    ) {
      this.showOverlay();
    } else if (this.window.isVisible()) {
      this.window.hide();
    }
  }

  private showOverlay() {
    if (!this.window || this.window.isVisible() || !this.hideOverlayOnBlur)
      return;

    this.window.showInactive();
    this.window.setAlwaysOnTop(true, "screen-saver");
  }

  private onGameActive() {
    this.syncWindowVisibility();
  }

  private onOverlayActive() {
    this.showOverlay();
  }
}
