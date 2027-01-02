import path from "path";
import { app, screen, globalShortcut } from "electron";
import { uIOhook, UiohookKey, UiohookWheelEvent } from "uiohook-napi";
import { isModKey, KeyToElectron } from "../../../ipc/KeyToCode";
import {
  typeInChat,
  stashSearch,
  withX11Input,
  type GameInput,
} from "./text-box";
import { WaylandInput } from "./WaylandInput";
import { isCharacterName, isSingleWhisper } from "../rules";
import { WidgetAreaTracker } from "../windowing/WidgetAreaTracker";
import { HostClipboard } from "./HostClipboard";
import { OcrWorker } from "../vision/link-main";
import type { ShortcutAction } from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import type { GameWindow } from "../windowing/GameWindow";
import type { ServerEvents } from "../server";
import type { ExpeditionReader } from "../expedition/ExpeditionReader";

type UiohookKeyT = keyof typeof UiohookKey;

const COPY_RETRY_DELAY = 220;
/** X11 repeats "up, down" while a key is held. */
const HOLD_RELEASE_DELAY = 60;
const UiohookToName = Object.fromEntries(
  Object.entries(UiohookKey).map(([k, v]) => [v, k]),
);

export class Shortcuts {
  private actions: ShortcutAction[] = [];
  private stashScroll = false;
  private logKeys = false;
  private areaTracker: WidgetAreaTracker;
  private held: { target: string; release?: NodeJS.Timeout } | null = null;
  private clipboard: HostClipboard;
  private waylandInput = new WaylandInput(
    path.join(app.getPath("userData"), "apt-data", "keyboard-permission"),
  );

  private isTypingOnWayland = false;

  static async create(
    logger: Logger,
    overlay: OverlayWindow,
    poeWindow: GameWindow,
    server: ServerEvents,
    expedition: ExpeditionReader,
  ) {
    const ocrWorker = await OcrWorker.create();
    const shortcuts = new Shortcuts(
      logger,
      overlay,
      poeWindow,
      server,
      ocrWorker,
      expedition,
    );
    return shortcuts;
  }

  private constructor(
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
    private server: ServerEvents,
    private ocrWorker: OcrWorker,
    private expedition: ExpeditionReader,
  ) {
    this.areaTracker = new WidgetAreaTracker(server, overlay);
    this.clipboard = new HostClipboard(logger);

    this.poeWindow.on("active-change", (isActive) => {
      process.nextTick(() => {
        if (isActive === this.poeWindow.isActive) {
          if (isActive) {
            this.register();
          } else {
            this.unregister();
          }
        }
      });
    });

    this.server.onEventAnyClient("CLIENT->MAIN::user-action", (e) => {
      if (e.action === "stash-search") {
        this.typeInGame(async (input) => {
          await stashSearch(e.text, input);
        });
      } else if (e.action === "write-whisper" && isSingleWhisper(e.text)) {
        this.typeInGame(async (input) => {
          await typeInChat(e.text, false, input);
        });
      } else if (
        e.action === "invite-player" &&
        isCharacterName(e.character)
      ) {
        this.typeInGame(async (input) => {
          await typeInChat(`/invite ${e.character}`, true, input);
        });
      }
    });

    this.overlay.onGameKey = (shortcut, position) => {
      this.runOnWayland(shortcut, position).catch(this.logWaylandError);
    };
    this.overlay.onWaylandGame = () => {
      this.waylandInput
        .wasAllowed()
        .then(
          async (isAllowed) => isAllowed && (await this.waylandInput.open()),
        )
        .catch(this.logWaylandError);
    };

    uIOhook.on("keydown", (e) => {
      if (!this.logKeys) return;
      const pressed = eventToString(e);
      this.logger.write(`debug [Shortcuts] Keydown ${pressed}`);
    });
    uIOhook.on("keyup", (e) => {
      if (!this.logKeys) return;
      this.logger.write(
        `debug [Shortcuts] Keyup ${
          UiohookToName[e.keycode] || "not_supported_key"
        }`,
      );
    });

    uIOhook.on("keydown", (e) => {
      if (!this.poeWindow.isActive) return;
      const pressed = eventToString(e);
      for (const { shortcut, action } of this.actions) {
        if (action.type !== "hold" || shortcut !== pressed) continue;
        clearTimeout(this.held?.release);
        if (!this.held) this.sendHold(action.target, true);
        this.held = { target: action.target };
      }
    });
    uIOhook.on("keyup", (e) => {
      const { held } = this;
      if (!held || held.release) return;
      const isSame = this.actions.some(
        ({ shortcut, action }) =>
          action.type === "hold" &&
          action.target === held.target &&
          shortcut === UiohookToName[e.keycode],
      );
      if (!isSame) return;
      held.release = setTimeout(this.releaseHold, HOLD_RELEASE_DELAY);
    });

    uIOhook.on("wheel", (e) => {
      if (!e.ctrlKey || !this.poeWindow.isActive || !this.stashScroll) return;

      if (!isStashArea(e, this.poeWindow)) {
        if (e.rotation > 0) {
          uIOhook.keyTap(UiohookKey.ArrowRight);
        } else if (e.rotation < 0) {
          uIOhook.keyTap(UiohookKey.ArrowLeft);
        }
      }
    });
  }

  private logWaylandError = (e: unknown) => {
    this.logger.write(`error [Shortcuts] Wayland: ${(e as Error).message}`);
  };

  private typeInGame(type: (input: GameInput) => Promise<void>) {
    if (this.poeWindow.waylandBounds) {
      this.typeOnWayland(type).catch(this.logWaylandError);
    } else {
      this.overlay.assertGameActive();
      withX11Input(this.clipboard, type);
    }
  }

  private async typeOnWayland(type: (input: GameInput) => Promise<void>) {
    if (this.isTypingOnWayland) return;
    this.isTypingOnWayland = true;
    try {
      const input = this.waylandInput;
      if (!(await input.open())) throw new Error("Typing was not allowed");
      await this.overlay.focusGame();
      await this.clipboard.restoreAfterOnWayland(input, async () => {
        await type(input);
      });
    } finally {
      this.isTypingOnWayland = false;
    }
  }

  private async copyOnWayland(): Promise<string | null> {
    if (this.isTypingOnWayland) return null;
    this.isTypingOnWayland = true;
    try {
      const input = this.waylandInput;
      if (!input.isReady) {
        const wasAllowed = await input.wasAllowed();
        if (!(await input.open())) throw new Error("Typing was not allowed");
        // To answer the dialog, the player moved the mouse away from the item.
        if (!wasAllowed) return null;
      }
      return await this.clipboard.copyItemOnWayland(input);
    } finally {
      this.isTypingOnWayland = false;
    }
  }

  /** The same as `register`, for a key that KWin received. */
  private async runOnWayland(
    shortcut: string,
    position: { x: number; y: number },
  ) {
    const action = this.actions.find((a) => a.shortcut === shortcut)?.action;
    if (action?.type === "copy-item") {
      const isInPanel = action.target === "price-check" || action.focusOverlay;
      const copy = async () => await this.copyOnWayland();
      const clipboard = this.overlay.canShowGameAlone
        ? await this.overlay.withGameAlone(copy)
        : await copy();
      if (!clipboard) return;
      this.server.sendEventTo("last-active", {
        name: "MAIN->CLIENT::item-text",
        payload: {
          target: action.target,
          clipboard,
          position,
          // Nothing is visible over the game without the focus.
          focusOverlay: Boolean(isInPanel),
        },
      });
      if (isInPanel) this.overlay.assertOverlayActive();
    } else if (action?.type === "paste-in-chat") {
      await this.typeOnWayland(async (input) => {
        await typeInChat(action.text, action.send, input);
      });
    } else if (action?.type === "stash-search") {
      await this.typeOnWayland(async (input) => {
        await stashSearch(action.text, input);
      });
    } else if (action?.type === "read-screen") {
      await this.expedition.read();
    } else if (action?.type === "toggle-overlay") {
      this.overlay.toggleActiveState(action.view);
    }
  }

  private sendHold(target: string, isDown: boolean) {
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::widget-hold",
      payload: { target, isDown },
    });
  }

  private releaseHold = () => {
    if (!this.held) return;
    clearTimeout(this.held.release);
    this.sendHold(this.held.target, false);
    this.held = null;
  };

  updateDelay(delay: number) {
    this.clipboard.updateDelay(delay);
  }

  updateActions(
    actions: ShortcutAction[],
    stashScroll: boolean,
    logKeys: boolean,
    restoreClipboard: boolean,
    language: string,
  ) {
    this.stashScroll = stashScroll;
    this.logKeys = logKeys;
    this.clipboard.updateOptions(restoreClipboard);
    this.ocrWorker.updateOptions(language);

    const allShortcuts = new Set([
      "Ctrl + C",
      "Ctrl + V",
      "Ctrl + A",
      "Ctrl + F",
      "Ctrl + Enter",
      "Home",
      "Delete",
      "Enter",
      "ArrowUp",
      "ArrowRight",
      "ArrowLeft",
    ]);

    for (const action of actions) {
      if (
        allShortcuts.has(action.shortcut) &&
        action.action.type !== "test-only"
      ) {
        this.logger.write(
          `error [Shortcuts] Hotkey "${action.shortcut}" reserved by the game will not be registered.`,
        );
      }
    }
    actions = actions.filter((action) => !allShortcuts.has(action.shortcut));

    const duplicates = new Set<string>();
    for (const action of actions) {
      if (allShortcuts.has(action.shortcut)) {
        this.logger.write(
          `error [Shortcuts] It is not possible to use the same hotkey "${action.shortcut}" for multiple actions.`,
        );
        duplicates.add(action.shortcut);
      } else {
        allShortcuts.add(action.shortcut);
      }
    }
    this.actions = actions.filter(
      (action) =>
        !duplicates.has(action.shortcut) ||
        (action.action.type === "toggle-overlay" && !action.action.view),
    );
    this.overlay.setViewKeys(
      this.actions.flatMap(({ shortcut, action }) =>
        action.type === "toggle-overlay" && action.view
          ? [[shortcut, action.view] as const]
          : [],
      ),
    );
    this.overlay.setGameKeys(
      this.actions
        .filter(({ action }) =>
          [
            "copy-item",
            "paste-in-chat",
            "stash-search",
            "read-screen",
            // The one of the panel is registered apart.
            "toggle-overlay",
          ].includes(action.type),
        )
        .map(({ shortcut }) => shortcut),
    );
  }

  private register() {
    // X11 does not see the keys here. KWin does; see `runOnWayland`.
    if (this.poeWindow.waylandBounds) return;

    for (const entry of this.actions) {
      const isOk = globalShortcut.register(
        shortcutToElectron(entry.shortcut),
        () => {
          if (this.logKeys) {
            this.logger.write(
              `debug [Shortcuts] Action type: ${entry.action.type}`,
            );
          }

          // Registered only to keep the key from the game; see `keydown`.
          if (entry.action.type === "hold") return;

          if (entry.keepModKeys) {
            const nonModKey = entry.shortcut
              .split(" + ")
              .filter((key) => !isModKey(key))[0];
            uIOhook.keyToggle(UiohookKey[nonModKey as UiohookKeyT], "up");
          } else {
            entry.shortcut
              .split(" + ")
              .reverse()
              .forEach((key) => {
                uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "up");
              });
          }

          if (entry.action.type === "toggle-overlay") {
            this.areaTracker.removeListeners();
            this.overlay.toggleActiveState(entry.action.view);
          } else if (entry.action.type === "paste-in-chat") {
            const { text, send } = entry.action;
            this.typeInGame(async (input) => {
              await typeInChat(text, send, input);
            });
          } else if (entry.action.type === "trigger-event") {
            this.server.sendEventTo("broadcast", {
              name: "MAIN->CLIENT::widget-action",
              payload: { target: entry.action.target },
            });
          } else if (entry.action.type === "read-screen") {
            this.areaTracker.removeListeners();
            this.expedition.read().catch((e: unknown) => {
              this.logger.write(`error [Expedition] ${(e as Error).message}`);
            });
          } else if (entry.action.type === "stash-search") {
            const { text } = entry.action;
            this.typeInGame(async (input) => {
              await stashSearch(text, input);
            });
          } else if (entry.action.type === "copy-item") {
            const { action } = entry;

            const pressPosition = screen.getCursorScreenPoint();

            this.clipboard
              .readItemText()
              .then((clipboard) => {
                this.areaTracker.removeListeners();
                this.server.sendEventTo("last-active", {
                  name: "MAIN->CLIENT::item-text",
                  payload: {
                    target: action.target,
                    clipboard,
                    position: pressPosition,
                    focusOverlay: Boolean(action.focusOverlay),
                  },
                });
                if (action.focusOverlay && this.overlay.wasUsedRecently) {
                  this.overlay.assertOverlayActive();
                }
              })
              .catch(() => {});

            pressKeysToCopyItemText(
              entry.keepModKeys
                ? entry.shortcut.split(" + ").filter((key) => isModKey(key))
                : undefined,
            );
            if (process.platform === "linux") {
              // On KDE Wayland the simulated "C" is lost while the hotkey is
              // still down, and may not combine with the "Ctrl" being held.
              setTimeout(() => {
                if (this.clipboard.isPolling && this.poeWindow.isActive) {
                  pressKeysToCopyItemText();
                }
              }, COPY_RETRY_DELAY);
            }
          } else if (
            entry.action.type === "ocr-text" &&
            entry.action.target === "heist-gems"
          ) {
            if (process.platform !== "win32") return;

            const { action } = entry;
            const pressTime = Date.now();
            const imageData = this.poeWindow.screenshot();
            this.ocrWorker
              .findHeistGems({
                width: this.poeWindow.bounds.width,
                height: this.poeWindow.bounds.height,
                data: imageData,
              })
              .then((result) => {
                this.server.sendEventTo("last-active", {
                  name: "MAIN->CLIENT::ocr-text",
                  payload: {
                    target: action.target,
                    pressTime,
                    ocrTime: result.elapsed,
                    paragraphs: result.recognized.map((p) => p.text),
                  },
                });
              })
              .catch(() => {});
          }
        },
      );

      if (!isOk) {
        this.logger.write(
          `error [Shortcuts] Failed to register a shortcut "${entry.shortcut}". It is already registered by another application.`,
        );
      }

      if (entry.action.type === "test-only") {
        globalShortcut.unregister(shortcutToElectron(entry.shortcut));
      }
    }
  }

  private unregister() {
    this.releaseHold();
    globalShortcut.unregisterAll();
  }
}

function pressKeysToCopyItemText(pressedModKeys: string[] = []) {
  let keys = ["Ctrl"];
  if (process.platform !== "darwin") {
    // On non-Mac platforms, don't toggle keys that are already being pressed.
    //
    // For unknown reasons, we need to toggle pressed keys on Mac for advanced
    // mod descriptions to be copied. You can test this by setting the shortcut
    // to "Alt + any letter". They'll work with this line, but not if it's
    // commented out.
    keys = keys.filter((key) => !pressedModKeys.includes(key));
  }

  for (const key of keys) {
    uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "down");
  }

  // finally press `C` to copy text
  uIOhook.keyTap(UiohookKey.C);

  // Timeout to enforce release of keys
  // Game was dropping the release inputs for some reason
  setTimeout(() => {
    keys.reverse();
    for (const key of keys) {
      uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "up");
    }
  }, 10);
}

function isStashArea(mouse: UiohookWheelEvent, poeWindow: GameWindow): boolean {
  if (
    !poeWindow.bounds ||
    mouse.x > poeWindow.bounds.x + poeWindow.uiSidebarWidth
  )
    return false;

  return (
    mouse.y > poeWindow.bounds.y + (poeWindow.bounds.height * 154) / 1600 &&
    mouse.y < poeWindow.bounds.y + (poeWindow.bounds.height * 1192) / 1600
  );
}

function eventToString(e: {
  keycode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}) {
  const { ctrlKey, shiftKey, altKey } = e;

  let code = UiohookToName[e.keycode];
  if (!code) return "not_supported_key";

  if (code === "Shift" || code === "Alt" || code === "Ctrl") return code;

  if (ctrlKey && shiftKey && altKey) code = `Ctrl + Shift + Alt + ${code}`;
  else if (shiftKey && altKey) code = `Shift + Alt + ${code}`;
  else if (ctrlKey && shiftKey) code = `Ctrl + Shift + ${code}`;
  else if (ctrlKey && altKey) code = `Ctrl + Alt + ${code}`;
  else if (altKey) code = `Alt + ${code}`;
  else if (ctrlKey) code = `Ctrl + ${code}`;
  else if (shiftKey) code = `Shift + ${code}`;

  return code;
}

function shortcutToElectron(shortcut: string) {
  return shortcut
    .split(" + ")
    .map((k) => KeyToElectron[k as keyof typeof KeyToElectron])
    .join("+");
}
