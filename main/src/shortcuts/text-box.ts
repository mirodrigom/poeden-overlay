import { uIOhook, UiohookKey } from "uiohook-napi";
import process from "process";
import { setTimeout as sleep } from "node:timers/promises";
import type { HostClipboard } from "./HostClipboard";

const PLACEHOLDER_LAST = "@last";
const AUTO_CLEAR = [
  "#", // Global
  "%", // Party
  "@", // Whisper
  "$", // Trade
  "&", // Guild
  "/", // Command
];

export type InputKey =
  | "Ctrl"
  /** `Cmd` on Mac, `Ctrl` on the others */
  | "Mod"
  | "Enter"
  | "Escape"
  | "Home"
  | "Delete"
  | "ArrowUp"
  | "A"
  | "C"
  | "F"
  | "V";

/** With Proton, the chat is ready to type a bit after pressing Enter. */
const PROTON_CHAT_DELAY_MS = 150;

/** How to type in the game, which depends on the desktop */
export interface GameInput {
  /** The last key is tapped while the others are held. */
  tap: (...keys: InputKey[]) => void | Promise<void>;
  writeText: (text: string) => void | Promise<void>;
  /** What the chat takes to open, if the next keys would arrive before */
  chatDelay?: number;
}

const toUiohook = (key: InputKey) => {
  if (key !== "Mod") return UiohookKey[key];
  return process.platform === "darwin" ? UiohookKey.Meta : UiohookKey.Ctrl;
};

export function withX11Input(
  clipboard: HostClipboard,
  type: (input: GameInput) => Promise<void>,
) {
  const chatDelay = process.platform === "linux" ? PROTON_CHAT_DELAY_MS : 0;
  clipboard.restoreShortly((clipboard) => {
    type({
      chatDelay,
      tap(...keys) {
        const codes = keys.map(toUiohook);
        uIOhook.keyTap(codes.pop()!, codes);
      },
      writeText(text) {
        clipboard.writeText(text);
      },
    }).catch(() => {});
  }, chatDelay);
}

export async function typeInChat(
  text: string,
  send: boolean,
  input: GameInput,
) {
  const openChat = async (...keys: InputKey[]) => {
    await input.tap(...keys);
    if (input.chatDelay) await sleep(input.chatDelay);
  };

  if (text.startsWith(PLACEHOLDER_LAST)) {
    await input.writeText(text.slice(`${PLACEHOLDER_LAST} `.length));
    await openChat("Mod", "Enter");
  } else if (text.endsWith(PLACEHOLDER_LAST)) {
    await input.writeText(text.slice(0, -PLACEHOLDER_LAST.length));
    await openChat("Mod", "Enter");
    await input.tap("Home");
    // press twice to focus input when using controller
    await input.tap("Home");
    await input.tap("Delete");
  } else {
    await input.writeText(text);
    await openChat("Enter");
    if (!AUTO_CLEAR.includes(text[0])) {
      await input.tap("Mod", "A");
    }
  }

  await input.tap("Mod", "V");

  if (send) {
    await input.tap("Enter");
    // A command can change the area, and the loading screen would leave the
    // chat open.
    if (input.chatDelay && text.startsWith("/")) return;
    // restore the last chat
    await input.tap("Enter");
    await input.tap("ArrowUp");
    await input.tap("ArrowUp");
    await input.tap("Escape");
  }
}

export async function stashSearch(text: string, input: GameInput) {
  await input.writeText(text);
  await input.tap("Ctrl", "F");
  await input.tap("Mod", "V");
  await input.tap("Enter");
}
