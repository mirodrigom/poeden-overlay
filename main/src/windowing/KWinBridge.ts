import { EventEmitter } from "events";
import { promises as fs } from "fs";
import path from "path";
import { app } from "electron";
import { DBusConnection, type DBusMessage } from "./dbus";
import {
  focusGameScript,
  hotkeyScript,
  toQtSequence,
  trackerScript,
} from "./kwin-scripts";

export interface GameInfo {
  isX11: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KWinBridge {
  on: ((event: "game", listener: (info: GameInfo) => void) => this) &
    ((
      event: "overlay" | "other" | "closed" | "hotkey" | "lost",
      listener: () => void,
    ) => this);
}

const TRACKER = "poeden-overlay-tracker";
const HOTKEY = "poeden-overlay-hotkey";
const FOCUS = "poeden-overlay-focus";

/**
 * X11 apps cannot see native Wayland windows, so on KDE a script inside KWin
 * finds the game. It reports only titles and positions of windows.
 */
export class KWinBridge extends EventEmitter {
  private conn!: DBusConnection;
  private kwinName = "";
  private title = "";
  private hotkey: string | null = null;
  private wantedHotkey: string | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly dir = path.join(app.getPath("userData"), "apt-data", "kwin");

  static isSupported(): boolean {
    return (
      process.platform === "linux" &&
      process.env.XDG_SESSION_TYPE === "wayland" &&
      /\bKDE\b/.test(process.env.XDG_CURRENT_DESKTOP ?? "") &&
      Boolean(process.env.DBUS_SESSION_BUS_ADDRESS)
    );
  }

  async start(title: string) {
    this.title = title;
    this.conn = await DBusConnection.open(
      process.env.DBUS_SESSION_BUS_ADDRESS!,
    );
    this.conn.onCall = this.handleCall;
    this.conn.onClose = () => this.emit("lost");
    const owner = await this.conn.call({
      destination: "org.freedesktop.DBus",
      path: "/org/freedesktop/DBus",
      interface: "org.freedesktop.DBus",
      member: "GetNameOwner",
      args: ["org.kde.KWin"],
    });
    this.kwinName = String(owner?.[0]);
    await fs.mkdir(this.dir, { recursive: true });
    // A session that was killed could have left it, and it takes a key.
    await this.unload(HOTKEY);
    await this.load(
      TRACKER,
      trackerScript({ service: this.conn.name, title, pid: process.pid }),
    );
  }

  /** `null` gives the key back to the other apps */
  async setHotkey(shortcut: string | null) {
    this.wantedHotkey = shortcut;
    await this.enqueue(async () => {
      const wanted = this.wantedHotkey;
      if (wanted === this.hotkey) return;
      if (this.hotkey) await this.removeHotkey();
      if (wanted) {
        await this.load(
          HOTKEY,
          hotkeyScript({
            service: this.conn.name,
            action: actionName(wanted),
            sequence: toQtSequence(wanted),
          }),
        );
        this.hotkey = wanted;
      }
    });
  }

  async focusGame() {
    await this.enqueue(async () => {
      await this.load(FOCUS, focusGameScript(this.title));
    });
  }

  async stop() {
    this.wantedHotkey = null;
    await this.enqueue(async () => {
      if (this.hotkey) await this.removeHotkey();
      await this.unload(FOCUS);
      await this.unload(TRACKER);
    });
    this.conn.onClose = () => {};
    this.conn.close();
  }

  private async removeHotkey() {
    const action = actionName(this.hotkey!);
    this.hotkey = null;
    await this.unload(HOTKEY);
    // Otherwise it stays in the shortcuts list of the system settings.
    await this.conn
      .call({
        destination: "org.kde.kglobalaccel",
        path: "/kglobalaccel",
        interface: "org.kde.KGlobalAccel",
        member: "unregister",
        args: ["kwin", action],
      })
      .catch(() => {});
  }

  private async enqueue(task: () => Promise<void>): Promise<void> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    await result;
  }

  private async load(name: string, source: string) {
    const file = path.join(this.dir, `${name}.js`);
    await fs.writeFile(file, source, { mode: 0o600 });
    await this.unload(name);
    await this.scripting("loadScript", [file, name]);
    await this.scripting("start");
  }

  private async unload(name: string) {
    await this.scripting("unloadScript", [name]);
  }

  private async scripting(member: string, args: string[] = []) {
    return await this.conn.call({
      destination: "org.kde.KWin",
      path: "/Scripting",
      interface: "org.kde.kwin.Scripting",
      member,
      args,
    });
  }

  private handleCall = (message: DBusMessage) => {
    if (message.sender !== this.kwinName) return;
    const data = String(message.args?.[0] ?? "{}");
    if (message.member === "game") {
      this.emit("game", JSON.parse(data) as GameInfo);
    } else if (
      ["overlay", "other", "closed", "hotkey"].includes(message.member ?? "")
    ) {
      this.emit(message.member!);
    }
  };
}

/** KDE remembers the key of each action, so a new key needs a new name. */
const actionName = (shortcut: string) => `PoEden Overlay (${shortcut})`;
