import { clipboard, Clipboard } from "electron";
import { setTimeout as setTimeoutAsync } from "timers/promises";
import type { WaylandInput } from "./WaylandInput";
import type { Logger } from "../RemoteLogger";

const POLL_DELAY = 48;
const POLL_LIMIT = 500;

// PoE must read clipboard within this timeframe,
// after that we restore clipboard.
// If game lagged for some reason, it will read
// wrong content (= restored clipboard, potentially containing password).
const RESTORE_AFTER = 120;

/** The game asks for the text through more programs on Wayland. */
const WAYLAND_RESTORE_AFTER = 300;
const WAYLAND_POLLS = 14;
const WAYLAND_RETRY_AT = 6;

/** The game can answer both presses of a repeated copy, the second one late. */
const LATE_COPY_AFTER = 300;

export class HostClipboard {
  private pollPromise?: Promise<string>;
  private elapsed = 0;
  /**
   * Only for text that the game has to paste: if it is slow, it pastes what
   * was restored. An item is always copied before restoring.
   */
  private shouldRestore = false;
  private initialDelay = POLL_DELAY;

  private isRestored = true;

  get isPolling() {
    return this.pollPromise != null;
  }

  constructor(private logger: Logger) {}

  updateOptions(restoreClipboard: boolean) {
    this.shouldRestore = restoreClipboard;
  }

  async readItemText(): Promise<string> {
    this.elapsed = 0;
    if (this.pollPromise) {
      return await this.pollPromise;
    }

    const textBefore = clipboard.readText();
    if (isPoeItem(textBefore)) {
      if (process.platform !== "linux") {
        clipboard.writeText("");
      } else {
        // workaround KDE's "Prevent empty clipboard" feature
        // see https://github.com/SnosMe/awakened-poe-trade/issues/1790#issuecomment-4062830614 (please don't comment on, add issue in EE2 if discussion is requested)
        clipboard.writeText(`__EE2_FORCE_EMPTY_${Date.now()}`);
      }
    } else if (process.platform === "linux") {
      // workaround bug in Proton 10+ https://github.com/SnosMe/awakened-poe-trade/issues/1846 (please don't comment on, add issue in EE2 if discussion is requested)
      clipboard.writeText(`__EE2_FORCE_EMPTY_${Date.now()}`);
    }

    this.pollPromise = new Promise((resolve, reject) => {
      const poll = () => {
        const textAfter = clipboard.readText();

        if (isPoeItem(textAfter)) {
          clipboard.writeText(textBefore);
          setTimeout(() => {
            if (this.isPolling || textBefore === textAfter) return;
            if (clipboard.readText() === textAfter) {
              clipboard.writeText(textBefore);
            }
          }, LATE_COPY_AFTER);
          this.pollPromise = undefined;
          resolve(textAfter);
        } else {
          this.elapsed += POLL_DELAY;
          if (this.elapsed < POLL_LIMIT) {
            setTimeout(poll, POLL_DELAY);
          } else {
            clipboard.writeText(textBefore);
            this.pollPromise = undefined;

            if (!isPoeItem(textAfter)) {
              this.logger.write("warn [ClipboardPoller] No item text found.");
            }
            reject(new Error("Reading clipboard timed out"));
          }
        }
      };
      setTimeout(poll, this.initialDelay);
    });

    return await this.pollPromise;
  }

  /** Copies the item under the mouse. `null` if there is none. */
  async copyItemOnWayland(input: WaylandInput): Promise<string | null> {
    const textBefore = await input.readText();
    const marker = `__EE2_FORCE_EMPTY_${Date.now()}`;
    await input.writeText(marker);
    let text = "";
    let i = 0;
    for (; i < WAYLAND_POLLS && !isPoeItem(text); i++) {
      // The first one can be lost while the hotkey is still down.
      if (i === 0 || i === WAYLAND_RETRY_AT) await input.tap("Ctrl", "C");
      await setTimeoutAsync(POLL_DELAY);
      text = await input.readText();
    }
    const isItem = Boolean(isPoeItem(text));
    if (isItem || text === marker) await input.writeText(textBefore);
    if (isItem && i > WAYLAND_RETRY_AT) {
      this.undoLateCopy(input, text, textBefore).catch(() => {});
    }
    return isItem ? text : null;
  }

  private async undoLateCopy(
    input: WaylandInput,
    copied: string,
    textBefore: string,
  ) {
    await setTimeoutAsync(LATE_COPY_AFTER);
    if ((await input.readText()) === copied) await input.writeText(textBefore);
  }

  async restoreAfterOnWayland(input: WaylandInput, task: () => Promise<void>) {
    const textBefore = await input.readText();
    await task();
    if (!this.shouldRestore) return;
    await setTimeoutAsync(WAYLAND_RESTORE_AFTER);
    await input.writeText(textBefore);
  }

  // when `shouldRestore` is false, this function continues
  // to work as a throttler for callback
  restoreShortly(cb: (clipboard: Clipboard) => void, extraTime = 0) {
    // Not only do we not overwrite the clipboard, but we don't exec callback.
    // This throttling helps against disconnects from "Too many actions".
    if (!this.isRestored) {
      return;
    }

    this.isRestored = false;
    const saved = clipboard.readText();
    cb(clipboard);
    setTimeout(() => {
      if (this.shouldRestore) {
        clipboard.writeText(saved);
      }
      this.isRestored = true;
    }, RESTORE_AFTER + extraTime);
  }

  updateDelay(delay: number) {
    this.initialDelay = delay;
  }
}

function isPoeItem(text: string) {
  return LANGUAGE_DETECTOR.find(
    ({ firstLine, uncutSkillGemLine }) =>
      text.startsWith(firstLine) || text.startsWith(uncutSkillGemLine),
  );
}

const LANGUAGE_DETECTOR = [
  {
    lang: "en",
    firstLine: "Item Class: ",
    uncutSkillGemLine: "Rarity: ",
  },
  {
    lang: "ru",
    firstLine: "Класс предмета: ",
    uncutSkillGemLine: "Редкость: ",
  },
  {
    lang: "fr",
    firstLine: "Classe d'objet: ",
    uncutSkillGemLine: "Rareté: ",
  },
  {
    lang: "de",
    firstLine: "Gegenstandsklasse: ",
    uncutSkillGemLine: "Seltenheit: ",
  },
  {
    lang: "pt",
    firstLine: "Classe do Item: ",
    uncutSkillGemLine: "Raridade: ",
  },
  {
    lang: "es",
    firstLine: "Clase de objeto: ",
    uncutSkillGemLine: "Rareza: ",
  },
  {
    lang: "th",
    firstLine: "ชนิดไอเทม: ",
    uncutSkillGemLine: "Rarity: ",
  },
  {
    lang: "ko",
    firstLine: "아이템 종류: ",
    uncutSkillGemLine: "아이템 희귀도: ",
  },
  {
    lang: "cmn-Hant",
    firstLine: "物品種類: ",
    uncutSkillGemLine: "稀有度: ",
  },
  {
    lang: "cmn-Hans",
    firstLine: "物品类别: ",
    uncutSkillGemLine: "Rarity: ",
  },
  {
    lang: "ja",
    firstLine: "アイテムクラス: ",
    uncutSkillGemLine: "レアリティ: ",
  },
];
