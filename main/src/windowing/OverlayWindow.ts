import path from "path";
import { setTimeout as sleep } from "node:timers/promises";
import { app, BrowserWindow, dialog, screen, shell, Menu } from "electron";
import {
  OverlayController,
  OVERLAY_WINDOW_OPTS,
} from "electron-overlay-window";
import type { OverlayView } from "../../../ipc/types";
import type { ServerEvents } from "../server";
import type { Logger } from "../RemoteLogger";
import type { GameWindow } from "./GameWindow";
import { KWinBridge, type GameInfo, type HotkeyPress } from "./KWinBridge";
import { PinnedView } from "./PinnedView";

/** Windows lose and gain the focus one after the other, not at once. */
const FOCUS_SETTLE_MS = 150;
const GAME_FOCUS_TIMEOUT_MS = 2000;
/** For the page to know that it is active */
const CLICK_DELAY_MS = 60;
/** What Windows takes to draw the desktop without the overlay, with margin */
const REDRAW_MS = 150;

export class OverlayWindow {
  public isInteractable = false;
  public wasUsedRecently = true;
  private window?: BrowserWindow;
  private overlayKey: string = "Shift + Space";
  private gameKeys: string[] = [];
  /** A key of `setGameKeys`, pressed while the game runs on Wayland */
  onGameKey?: (shortcut: string, position: { x: number; y: number }) => void;
  /** The game was found, and it runs on Wayland. */
  onWaylandGame?: () => void;
  private isOverlayKeyUsed = false;
  /** What is open instead of the panel */
  private view: OverlayView | null = null;
  private viewKeys = new Map<string, OverlayView>();
  private shouldShowOverlay = true;
  private hideOverlayOnBlur = false;
  /** Title of the game it looks for. It changes only with a restart. */
  trackedTitle?: string;
  /** Set only while the game runs natively on Wayland */
  private kwin?: KWinBridge;
  private focusTimer?: NodeJS.Timeout;
  /** Something stays visible while playing. On Wayland it needs `pinned`. */
  private hasPinned = false;
  private pinned?: PinnedView;
  /** The overlay is below the game, and the player sees its picture. */
  private isBelowGame = false;
  private isShowingGameAlone = false;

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

    if (process.platform === "darwin") {
      OverlayController.events.on("attach", this.followMacFullscreen);
      OverlayController.events.on("moveresize", this.followMacFullscreen);
    }

    this.server.onEventAnyClient("OVERLAY->MAIN::render-state", (e) => {
      this.shouldShowOverlay = e.shouldShow;
      this.syncWindowVisibility();
    });

    this.server.onEventAnyClient("OVERLAY->MAIN::pinned", (e) => {
      this.hasPinned = e.hasPinned;
      if (!this.isInteractable) {
        if (!e.hasPinned) this.endPinned();
      } else if (e.hasPinned) {
        this.pinned?.show();
      } else {
        this.pinned?.stop();
      }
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
        // On Mac, a page that was hidden with its window can stay so when the
        // window is back: nothing is drawn.
        backgroundThrottling: process.platform !== "darwin",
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
        if (this.isBelowGame) {
          this.kwin.focusOverlay().catch(this.logKWinError);
        } else {
          this.window?.show();
        }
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
        // Before the game is active, when KWin would show it.
        if (this.isShowingGameAlone) this.pinned?.stop();
        this.kwin.focusGame().catch(this.logKWinError);
        this.leaveOnWayland();
        this.poeWindow.isActive = true;
        return;
      }

      OverlayController.focusTarget();
      this.poeWindow.isActive = true;

      this.onGameActive();
    }
  };

  /** The key of what is open closes it, and the one of the other changes it. */
  toggleActiveState = (view: OverlayView | null = null) => {
    this.isOverlayKeyUsed = true;
    const isOther = view !== this.view;
    if (!this.isInteractable || isOther) this.view = view;
    if (this.isInteractable && isOther) {
      this.sendFocus();
    } else if (this.isInteractable) {
      this.assertGameActive();
    } else {
      this.assertOverlayActive();
    }
  };

  /** Only when KWin controls the windows */
  get canShowGameAlone() {
    return Boolean(this.kwin) && this.isInteractable;
  }

  /** Only when KWin controls the windows. Hides the overlay. */
  async focusGame() {
    const { kwin } = this;
    if (!kwin) throw new Error("KWin does not control the windows");
    const isGameActive = new Promise<void>((resolve, reject) => {
      const onGame = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        kwin.off("game", onGame);
        reject(new Error("The game did not get the focus"));
      }, GAME_FOCUS_TIMEOUT_MS);
      kwin.once("game", onGame);
    });
    if (this.isInteractable) this.assertGameActive();
    else if (!this.poeWindow.isActive) await kwin.focusGame();
    else return;
    await isGameActive;
  }

  /** Hides the overlay during the task, with the game as the active window. */
  async withGameAlone<T>(task: () => Promise<T>): Promise<T> {
    if (!this.kwin) throw new Error("The game cannot be shown alone");
    this.isShowingGameAlone = true;
    try {
      await this.focusGame();
      return await task();
    } finally {
      this.isShowingGameAlone = false;
      this.assertOverlayActive();
    }
  }

  /**
   * For Windows, where the picture is taken from the desktop. The overlay moves
   * out of it instead of hiding: that way the focus does not change.
   */
  async withOverlayAside<T>(task: () => T): Promise<T> {
    const right = Math.max(
      ...screen.getAllDisplays().map(({ bounds }) => bounds.x + bounds.width),
    );
    this.window?.setPosition(right + 100, 0);
    try {
      await sleep(REDRAW_MS);
      return task();
    } finally {
      this.poeWindow.placeOverlay();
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
    if (this.trackedTitle !== undefined) return;
    this.trackedTitle = windowTitle;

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
        this.pinned = new PinnedView(
          this.window!,
          kwin,
          () => this.poeWindow.bounds,
          this.logKWinError,
        );
        this.logger.write("info [Overlay] PoE2 runs on Wayland, using KWin");
        this.poeWindow.waylandBounds = info;
        // Electron sends this when the window opens, after the KWin script.
        this.window?.setAlwaysOnTop(true);
        // Otherwise it asks KWin for a fixed size, the one it was created with.
        this.window?.setResizable(true);
        this.handleOverlayAttached();
        this.onWaylandGame?.();
      }
      this.handleKWinGameActive(info);
    });
    kwin.on("overlay", () => {
      clearTimeout(this.focusTimer);
      this.isBelowGame = false;
      if (this.hasPinned) this.pinned?.show();
      else this.pinned?.stop();
    });
    kwin.on("other", () => {
      clearTimeout(this.focusTimer);
      this.focusTimer = setTimeout(this.handleKWinBlur, FOCUS_SETTLE_MS);
    });
    kwin.on("closed", () => {
      if (!this.kwin) return;
      this.handleKWinBlur();
      this.endPinned();
    });
    kwin.on("click", (position) => {
      const point = this.pinned?.toPage(position);
      if (!point || !this.isBelowGame) return;
      // The player clicked a picture, so the real one gets the same click.
      kwin.once("overlay", () => {
        setTimeout(() => {
          this.click(point);
        }, CLICK_DELAY_MS);
      });
      this.assertOverlayActive();
    });
    kwin.on("hotkey", (press) => {
      if (!this.kwin) return;
      if (press.shortcut === this.overlayKey) this.toggleActiveState();
      else this.onGameKey?.(press.shortcut, this.toWindowPosition(press));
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

  /** For when the overlay is open: the game does not get the keys then. */
  setViewKeys(keys: ReadonlyArray<readonly [string, OverlayView]>) {
    this.viewKeys = new Map(keys);
  }

  /** They work only while the game runs on Wayland; see `onGameKey`. */
  setGameKeys(shortcuts: string[]) {
    this.gameKeys = shortcuts.filter((key) => key !== this.overlayKey);
    this.updateKWinHotkey();
  }

  private updateKWinHotkey() {
    const isNeeded = this.poeWindow.isActive || this.isInteractable;
    this.kwin
      ?.setHotkeys(isNeeded ? [this.overlayKey, ...this.gameKeys] : [])
      .catch(this.logKWinError);
  }

  /** KWin and X11 can have different scales, so only the proportion is used. */
  private toWindowPosition({ x, y }: HotkeyPress) {
    const game = this.poeWindow.bounds;
    const own = this.window!.getBounds();
    return {
      x: Math.round(own.x + ((x - game.x) / game.width) * own.width),
      y: Math.round(own.y + ((y - game.y) / game.height) * own.height),
    };
  }

  private handleKWinGameActive(info: GameInfo) {
    clearTimeout(this.focusTimer);
    this.poeWindow.waylandBounds = info;
    if (this.isInteractable) this.leaveOnWayland();
    else if (!this.poeWindow.isActive) this.resumePinned();
    this.poeWindow.isActive = true;
    this.updateKWinHotkey();
  }

  /** The overlay loses the focus: it hides, except what is pinned. */
  private leaveOnWayland() {
    if (!this.window || !this.kwin) return;
    if (this.hasPinned && !this.isShowingGameAlone) {
      this.isBelowGame = true;
      this.pinned?.show();
    } else {
      this.endPinned();
      this.window.hide();
    }
  }

  private resumePinned() {
    if (this.isBelowGame) this.pinned?.show();
  }

  private endPinned() {
    this.pinned?.stop();
    if (!this.isBelowGame) return;
    this.isBelowGame = false;
    this.window?.hide();
  }

  private click({ x, y }: { x: number; y: number }) {
    if (!this.isInteractable) return;
    const event = { x, y, button: "left", clickCount: 1 } as const;
    this.window?.webContents.sendInputEvent({ ...event, type: "mouseDown" });
    this.window?.webContents.sendInputEvent({ ...event, type: "mouseUp" });
  }

  private handleKWinBlur = () => {
    if (!this.kwin) return;
    if (this.isInteractable) {
      this.isInteractable = false;
      this.leaveOnWayland();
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
        process.nextTick(() => {
          this.toggleActiveState();
        });
        break;
      }
      default: {
        const view = this.viewKeys.get(code);
        if (!view) break;
        event.preventDefault();
        process.nextTick(() => {
          this.toggleActiveState(view);
        });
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
        "The game is running with administrator rights.\n" +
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

  /**
   * Over a game in fullscreen, macOS only shows windows that are in all the
   * spaces. The library does it when the game starts at the top of the display,
   * but on a Mac with a notch it starts below it.
   */
  private followMacFullscreen = () => {
    if (!this.window) return;
    const game = this.poeWindow.bounds;
    const { bounds, workArea } = screen.getDisplayMatching(game);
    const isFullscreen =
      game.width === bounds.width &&
      game.y <= workArea.y &&
      game.y + game.height === bounds.y + bounds.height;
    // Not each time: it also hides or shows the icon in the Dock.
    if (this.window.isVisibleOnAllWorkspaces() !== isFullscreen) {
      this.window.setVisibleOnAllWorkspaces(isFullscreen, {
        visibleOnFullScreen: true,
      });
    }
  };

  private handlePoeWindowActiveChange = (isActive: boolean) => {
    if (isActive && this.isInteractable) {
      this.isInteractable = false;
    }
    if (!this.isInteractable) this.view = null;
    this.sendFocus();
    this.syncWindowVisibility();
  };

  private sendFocus() {
    this.server.sendEventTo("broadcast", {
      name: "MAIN->OVERLAY::focus-change",
      payload: {
        game: this.poeWindow.isActive,
        overlay: this.isInteractable,
        usingHotkey: this.isOverlayKeyUsed,
        view: this.view,
        isHiddenInGame: Boolean(this.kwin),
      },
    });
    this.isOverlayKeyUsed = false;
  }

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
