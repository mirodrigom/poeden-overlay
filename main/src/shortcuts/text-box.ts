import { uIOhook, UiohookKey } from "uiohook-napi";
import process from "process";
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

/** How to type in the game, which depends on the desktop */
export interface GameInput {
  /** The last key is tapped while the others are held. */
  tap: (...keys: InputKey[]) => void | Promise<void>;
  writeText: (text: string) => void | Promise<void>;
}

const toUiohook = (key: InputKey) => {
  if (key !== "Mod") return UiohookKey[key];
  return process.platform === "darwin" ? UiohookKey.Meta : UiohookKey.Ctrl;
};

export function withX11Input(
  clipboard: HostClipboard,
  type: (input: GameInput) => Promise<void>,
) {
  clipboard.restoreShortly((clipboard) => {
    type({
      tap(...keys) {
        const codes = keys.map(toUiohook);
        uIOhook.keyTap(codes.pop()!, codes);
      },
      writeText(text) {
        clipboard.writeText(text);
      },
    }).catch(() => {});
  });
}

export async function typeInChat(
  text: string,
  send: boolean,
  input: GameInput,
) {
  if (text.startsWith(PLACEHOLDER_LAST)) {
    await input.writeText(text.slice(`${PLACEHOLDER_LAST} `.length));
    await input.tap("Mod", "Enter");
  } else if (text.endsWith(PLACEHOLDER_LAST)) {
    await input.writeText(text.slice(0, -PLACEHOLDER_LAST.length));
    await input.tap("Mod", "Enter");
    await input.tap("Home");
    // press twice to focus input when using controller
    await input.tap("Home");
    await input.tap("Delete");
  } else {
    await input.writeText(text);
    await input.tap("Enter");
    if (!AUTO_CLEAR.includes(text[0])) {
      await input.tap("Mod", "A");
    }
  }

  await input.tap("Mod", "V");

  if (send) {
    await input.tap("Enter");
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
