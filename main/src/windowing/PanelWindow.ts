import path from "path";
import { app, BrowserWindow, shell } from "electron";
import { PANEL_WINDOW_TITLE } from "./kwin-scripts";
import type { GameWindow } from "./GameWindow";

/** What the page takes to save the settings after it loses the focus */
const SAVE_MS = 200;

/**
 * The panel in an ordinary window, to use it without the game. It closes when
 * the game gets the focus: from there on, the overlay has the same panel, and
 * the hotkeys must not answer here.
 */
export class PanelWindow {
  private window?: BrowserWindow;
  private url = "";
  private isQuitting = false;

  constructor(poeWindow: GameWindow) {
    poeWindow.on("active-change", (isActive) => {
      if (isActive) this.window?.close();
    });
    app.on("before-quit", () => {
      this.isQuitting = true;
    });
  }

  get isOpen() {
    return Boolean(this.window);
  }

  setPort(port: number) {
    const page =
      process.env.VITE_DEV_SERVER_URL || `http://localhost:${port}/index.html`;
    this.url = `${page}#window`;
  }

  /** `section` is the one of the settings to start in. */
  open = (section?: "build") => {
    if (!this.url || this.isQuitting) return;
    if (this.window) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.show();
      this.window.focus();
      return;
    }

    const window = new BrowserWindow({
      title: PANEL_WINDOW_TITLE,
      icon: path.join(__dirname, process.env.STATIC!, "icon.png"),
      width: 1100,
      height: 760,
      minWidth: 760,
      minHeight: 480,
      backgroundColor: "#0c0c0e",
      autoHideMenuBar: true,
      webPreferences: { spellcheck: false },
    });
    this.window = window;
    window.removeMenu();
    // KWin tells it from the overlay by the title.
    window.on("page-title-updated", (e) => {
      e.preventDefault();
    });
    window.on("close", (e) => {
      if (this.isQuitting) return;
      e.preventDefault();
      if (this.window !== window) return;
      this.window = undefined;
      window.hide();
      setTimeout(() => {
        window.destroy();
      }, SAVE_MS);
    });
    window.on("closed", () => {
      if (this.window === window) this.window = undefined;
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    // The page works here as in any browser, not as the overlay.
    window.webContents.setUserAgent(
      window.webContents.getUserAgent().replace(/ Electron\/\S+/, ""),
    );
    window.loadURL(section ? `${this.url}-${section}` : this.url);
  };
}
