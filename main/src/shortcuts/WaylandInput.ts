import { EventEmitter } from "events";
import { promises as fs } from "fs";
import { setTimeout as setTimeoutAsync } from "timers/promises";
import {
  DBusConnection,
  type DBusArg,
  type DBusMessage,
  type DBusValue,
  type Variant,
} from "../windowing/dbus";
import type { GameInput, InputKey } from "./text-box";

const PORTAL = "org.freedesktop.portal.Desktop";
const PORTAL_PATH = "/org/freedesktop/portal/desktop";
const REMOTE_DESKTOP = "org.freedesktop.portal.RemoteDesktop";
const KEYBOARD = 1;
/** Until the player takes the permission back */
const PERSIST = 2;
/** The player has to answer the dialog of the desktop. */
const ANSWER_TIMEOUT_MS = 120_000;

/** Klipper answers before the other apps know about the new text. */
const CLIPBOARD_DELAY_MS = 50;

/** Codes of the Linux kernel, the same for every keyboard layout */
const KEYCODES: Record<InputKey, number> = {
  Escape: 1,
  Enter: 28,
  Ctrl: 29,
  Mod: 29,
  A: 30,
  F: 33,
  C: 46,
  V: 47,
  Home: 102,
  ArrowUp: 103,
  Delete: 111,
};

/**
 * Types in the game when it runs natively on Wayland, where X11 apps cannot.
 * The desktop asks the player for permission the first time.
 */
export class WaylandInput implements GameInput {
  private conn?: DBusConnection;
  private session?: string;
  private opening?: Promise<boolean>;
  private readonly requests = new EventEmitter();
  private count = 0;

  constructor(private readonly tokenFile: string) {}

  /** `true` if it can type without asking the player */
  get isReady() {
    return this.session !== undefined;
  }

  async wasAllowed(): Promise<boolean> {
    return Boolean(await this.readToken());
  }

  /** Can show a dialog. `false` if the player does not allow it. */
  async open(): Promise<boolean> {
    if (this.session) return true;
    this.opening ??= this.openSession().finally(() => {
      this.opening = undefined;
    });
    return await this.opening;
  }

  async tap(...keys: InputKey[]) {
    const codes = keys.map((key) => KEYCODES[key]);
    // One at a time: the portal can change the order of simultaneous calls,
    // which leaves keys pressed.
    for (const code of codes) await this.sendKey(code, true);
    for (const code of codes.reverse()) await this.sendKey(code, false);
  }

  async readText(): Promise<string> {
    const reply = await this.klipper("getClipboardContents");
    return String(reply?.[0] ?? "");
  }

  async writeText(text: string) {
    await this.klipper("setClipboardContents", [text]);
    await setTimeoutAsync(CLIPBOARD_DELAY_MS);
  }

  /** X11 apps get the clipboard only while active, but Klipper always has it. */
  private async klipper(member: string, args: string[] = []) {
    const conn = await this.connect();
    return await conn.call({
      destination: "org.kde.klipper",
      path: "/klipper",
      interface: "org.kde.klipper.klipper",
      member,
      args,
    });
  }

  private async sendKey(code: number, isDown: boolean) {
    await this.portal(
      "NotifyKeyboardKeycode",
      ["o", "a{sv}", "i", "u"],
      [this.session!, {}, code, isDown ? 1 : 0],
    );
  }

  private async connect(): Promise<DBusConnection> {
    if (this.conn) return this.conn;
    const conn = await DBusConnection.open(
      process.env.DBUS_SESSION_BUS_ADDRESS!,
    );
    conn.onSignal = this.handleSignal;
    conn.onClose = () => {
      this.conn = undefined;
      this.session = undefined;
    };
    this.conn = conn;
    return conn;
  }

  private async openSession(): Promise<boolean> {
    const session = `poeden${++this.count}`;
    const created = await this.request("CreateSession", [], [], {
      session_handle_token: ["s", session],
    });
    const handle = created?.session_handle;
    if (typeof handle !== "string") return false;

    const token = await this.readToken();
    await this.request("SelectDevices", ["o"], [handle], {
      types: ["u", KEYBOARD],
      persist_mode: ["u", PERSIST],
      ...(token ? { restore_token: ["s", token] as Variant } : {}),
    });
    const started = await this.request("Start", ["o", "s"], [handle, ""], {});
    if (!started) return false;
    // Each token can be used once.
    const next = started.restore_token;
    await fs.writeFile(this.tokenFile, typeof next === "string" ? next : "", {
      mode: 0o600,
    });
    this.session = handle;
    return true;
  }

  private async readToken(): Promise<string> {
    return await fs.readFile(this.tokenFile, "utf8").catch(() => "");
  }

  /** `null` if the player said no. The answer comes later, in a signal. */
  private async request(
    member: string,
    types: string[],
    args: DBusArg[],
    options: Record<string, Variant>,
  ): Promise<Record<string, DBusValue> | null> {
    const conn = await this.connect();
    const token = `poeden${++this.count}`;
    const sender = conn.name.slice(1).replaceAll(".", "_");
    const path = `${PORTAL_PATH}/request/${sender}/${token}`;
    const answer = new Promise<Record<string, DBusValue> | null>(
      (resolve, reject) => {
        const timer = setTimeout(() => {
          this.requests.removeAllListeners(path);
          reject(new Error("The desktop did not answer"));
        }, ANSWER_TIMEOUT_MS);
        this.requests.once(path, (code: number, results) => {
          clearTimeout(timer);
          resolve(code === 0 ? results : null);
        });
      },
    );
    answer.catch(() => {});
    await this.portal(
      member,
      [...types, "a{sv}"],
      [...args, { ...options, handle_token: ["s", token] }],
    );
    return await answer;
  }

  private async portal(member: string, types: string[], args: DBusArg[]) {
    const conn = await this.connect();
    return await conn.call({
      destination: PORTAL,
      path: PORTAL_PATH,
      interface: REMOTE_DESKTOP,
      member,
      types,
      args,
    });
  }

  private handleSignal = (message: DBusMessage) => {
    if (message.member === "Response") {
      this.requests.emit(message.path!, ...(message.args ?? [2]));
    } else if (message.member === "Closed" && message.path === this.session) {
      // The player can end it from the system tray.
      this.session = undefined;
    }
  };
}
