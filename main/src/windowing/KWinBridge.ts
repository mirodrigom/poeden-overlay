import { EventEmitter } from "events";
import { promises as fs } from "fs";
import path from "path";
import { app, type Rectangle } from "electron";
import { DBusConnection, type DBusMessage } from "./dbus";
import {
  focusGameScript,
  focusOverlayScript,
  hotkeyScript,
  pictureScript,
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

export interface HotkeyPress {
  shortcut: string;
  /** Position of the mouse, in logical pixels */
  x: number;
  y: number;
}

export interface KWinBridge {
  on: ((event: "game", listener: (info: GameInfo) => void) => this) &
    ((event: "hotkey", listener: (press: HotkeyPress) => void) => this) &
    ((
      event: "click",
      listener: (position: { x: number; y: number }) => void,
    ) => this) &
    ((
      event: "overlay" | "other" | "closed" | "lost",
      listener: () => void,
    ) => this);
}

const TRACKER = "poeden-overlay-tracker";
const HOTKEY = "poeden-overlay-hotkey";
const FOCUS = "poeden-overlay-focus";
const FOCUS_OVERLAY = "poeden-overlay-focus-overlay";
const PICTURE = "poeden-overlay-picture";

/** A held key repeats much sooner than this. */
const KEY_REPEAT_MS = 1500;

/**
 * X11 apps cannot see native Wayland windows, so on KDE a script inside KWin
 * finds the game. It reports only titles and positions of windows.
 */
export class KWinBridge extends EventEmitter {
  private conn!: DBusConnection;
  private kwinName = "";
  private title = "";
  private hotkeys: string[] = [];
  private wantedHotkeys: string[] = [];
  /** The keys that are down, by action, with the time of their last press */
  private readonly held = new Map<string, number>();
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
    this.conn.onSignal = (signal) => {
      if (signal.member !== "globalShortcutReleased") return;
      this.held.delete(String(signal.args?.[1]));
    };
    this.conn.onClose = () => this.emit("lost");
    const owner = await this.conn.call({
      destination: "org.freedesktop.DBus",
      path: "/org/freedesktop/DBus",
      interface: "org.freedesktop.DBus",
      member: "GetNameOwner",
      args: ["org.kde.KWin"],
    });
    this.kwinName = String(owner?.[0]);
    await this.conn.call({
      destination: "org.freedesktop.DBus",
      path: "/org/freedesktop/DBus",
      interface: "org.freedesktop.DBus",
      member: "AddMatch",
      args: [
        "type='signal',sender='org.kde.kglobalaccel',path='/component/kwin',member='globalShortcutReleased'",
      ],
    });
    await fs.mkdir(this.dir, { recursive: true });
    // A session that was killed could have left it, and it takes a key.
    await this.unload(HOTKEY);
    await this.unload(PICTURE);
    await this.load(
      TRACKER,
      trackerScript({ service: this.conn.name, title, pid: process.pid }),
    );
  }

  /** The keys that are not in the list go back to the other apps. */
  async setHotkeys(shortcuts: string[]) {
    this.wantedHotkeys = shortcuts;
    await this.enqueue(async () => {
      const wanted = this.wantedHotkeys;
      if (wanted.join() === this.hotkeys.join()) return;
      await this.removeHotkeys();
      if (wanted.length) {
        await this.load(
          HOTKEY,
          hotkeyScript({
            service: this.conn.name,
            keys: wanted.map((shortcut) => ({
              shortcut,
              action: actionName(shortcut),
              sequence: toQtSequence(shortcut),
            })),
          }),
        );
        this.hotkeys = wanted;
      }
    });
  }

  async focusGame() {
    await this.enqueue(async () => {
      await this.load(FOCUS, focusGameScript(this.title));
    });
  }

  /** For when it is below the game */
  async focusOverlay() {
    await this.enqueue(async () => {
      await this.load(FOCUS_OVERLAY, focusOverlayScript(process.pid));
    });
  }

  /** `clickable` sends `click`, with the position from 0 to 1. */
  async showPicture(
    file: string,
    place: Rectangle,
    clickable: Rectangle | null,
  ) {
    await this.enqueue(async () => {
      const source = pictureScript(
        { service: this.conn.name, pid: process.pid },
        file,
        place,
        clickable,
      );
      await this.load(PICTURE, source, true);
    });
  }

  async hidePicture() {
    await this.enqueue(async () => {
      await this.unload(PICTURE);
    });
  }

  async stop() {
    this.wantedHotkeys = [];
    await this.enqueue(async () => {
      await this.removeHotkeys();
      await this.unload(FOCUS);
      await this.unload(FOCUS_OVERLAY);
      await this.unload(PICTURE);
      await this.unload(TRACKER);
    });
    this.conn.onClose = () => {};
    this.conn.close();
  }

  private async removeHotkeys() {
    const { hotkeys } = this;
    if (!hotkeys.length) return;
    this.hotkeys = [];
    await this.unload(HOTKEY);
    // Otherwise they stay in the shortcuts list of the system settings.
    await Promise.allSettled(
      hotkeys.map(
        async (shortcut) =>
          await this.conn.call({
            destination: "org.kde.kglobalaccel",
            path: "/kglobalaccel",
            interface: "org.kde.KGlobalAccel",
            member: "unregister",
            args: ["kwin", actionName(shortcut)],
          }),
      ),
    );
  }

  private async enqueue(task: () => Promise<void>): Promise<void> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    await result;
  }

  private async load(name: string, source: string, isQml = false) {
    const dir = isQml ? await this.newQmlDir() : this.dir;
    const file = path.join(dir, `${name}.${isQml ? "qml" : "js"}`);
    await fs.writeFile(file, source, { mode: 0o600 });
    await this.unload(name);
    await this.scripting(isQml ? "loadDeclarativeScript" : "loadScript", [
      file,
      name,
    ]);
    await this.scripting("start");
  }

  /**
   * KWin keeps the QML files and the list of each folder until the session
   * ends. In the same place it would show an old one, even of an old version.
   */
  private async newQmlDir() {
    const root = path.join(this.dir, "qml");
    await fs.rm(root, { recursive: true, force: true });
    const dir = path.join(root, Date.now().toString(36));
    await fs.mkdir(dir, { recursive: true });
    return dir;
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

  private isRepeated(shortcut: string) {
    const action = actionName(shortcut);
    const last = this.held.get(action);
    this.held.set(action, Date.now());
    return last !== undefined && Date.now() - last < KEY_REPEAT_MS;
  }

  private handleCall = (message: DBusMessage) => {
    if (message.sender !== this.kwinName) return;
    const data = String(message.args?.[0] ?? "{}");
    if (message.member === "game") {
      this.emit("game", JSON.parse(data) as GameInfo);
    } else if (message.member === "hotkey") {
      const press = JSON.parse(data) as HotkeyPress;
      // Holding the key a moment would open and close the overlay many times.
      if (!this.isRepeated(press.shortcut)) this.emit("hotkey", press);
    } else if (message.member === "click") {
      this.emit("click", JSON.parse(data) as { x: number; y: number });
    } else if (["overlay", "other", "closed"].includes(message.member ?? "")) {
      this.emit(message.member!);
    }
  };
}

/** KDE remembers the key of each action, so a new key needs a new name. */
const actionName = (shortcut: string) => `PoEden Overlay (${shortcut})`;
