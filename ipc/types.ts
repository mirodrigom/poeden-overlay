export interface HostConfig {
  shortcuts: ShortcutAction[];
  restoreClipboard: boolean;
  clientLog: string | null;
  stashScroll: boolean;
  overlayKey: string;
  logKeys: boolean;
  windowTitle: string;
  language: string;
  readClientLog: boolean;
  libraryAlpha: boolean;
  libraryOutputPath: string | null;
  initialDelay: number;
  hideOverlayOnBlur: boolean;
}

export interface ShortcutAction {
  shortcut: string;
  keepModKeys?: true;
  action:
    | {
        type: "copy-item";
        focusOverlay?: boolean;
        target: string;
      }
    | {
        type: "ocr-text";
        target: "heist-gems";
      }
    | {
        type: "trigger-event";
        target: string;
      }
    | {
        type: "stash-search";
        text: string;
      }
    | {
        type: "read-screen";
        target: "expedition";
      }
    | {
        // Tells when the key goes down and up
        type: "hold";
        target: "cheat-sheet";
      }
    | {
        type: "toggle-overlay";
        /** Without it, the panel */
        view?: OverlayView;
      }
    | {
        type: "paste-in-chat";
        text: string;
        send: boolean;
      }
    | {
        type: "test-only";
      };
}

export type UpdateInfo =
  | {
      state: "initial" | "checking-for-update";
    }
  | {
      state: "update-available";
      version: string;
      /** If not, the player downloads it from the page of the releases. */
      canInstall: boolean;
    }
  | {
      state: "downloading";
      version: string;
      percent: number;
    }
  | {
      state: "update-failed";
      version: string;
    }
  | {
      state: "update-not-available" | "error";
      checkedAt: number;
    };

/** PoB Redux on this computer; see main/src/pob-app.ts */
export interface PobAppInfo {
  step: "idle" | "looking" | "downloading" | "installing" | "failed";
  /** Otherwise the player has to get it from its page. */
  canInstall: boolean;
  isInstalled: boolean;
  /** It is open, but without the connection, which it only opens at the start */
  needsRestart: boolean;
  /** Of the download */
  percent: number;
  /** The last version, after looking for it. `size` is in bytes. */
  found: { version: string; size: number } | null;
}

export interface HostState {
  contents: string | null;
  version: string;
  /** Title of the game that the app looks for since it started */
  trackedTitle?: string;
  updater: UpdateInfo;
}

export type IpcEvent =
  // events that have meaning only in Overlay mode:
  | IpcOverlayAttached
  | IpcFocusChange
  | IpcVisibility
  | IpcFocusGame
  | IpcOverlayRenderState
  | IpcPinned
  | IpcHideExclusiveWidget
  | IpcTrackArea
  | IpcReadTemple
  | IpcTempleReading
  | IpcExpeditionReading
  // events used by any type of Client:
  | IpcSaveConfig
  | IpcUpdaterState
  | IpcGameLog
  | IpcClientIsActive
  | IpcLogEntry
  | IpcHostConfig
  | IpcWidgetAction
  | IpcWidgetHold
  | IpcItemText
  | IpcOcrText
  | IpcConfigChanged
  | IpcUserAction
  | IpcWriteToFile
  | IpcReparseLog;

export type IpcEventPayload<
  Name extends IpcEvent["name"],
  T extends IpcEvent = IpcEvent,
> = T extends { name: Name; payload: infer P } ? P : never;

type IpcOverlayAttached = Event<"MAIN->OVERLAY::overlay-attached">;

/** What a key of its own opens, without the panel */
export type OverlayView = "whispers";

type IpcFocusChange = Event<
  "MAIN->OVERLAY::focus-change",
  {
    game: boolean;
    overlay: boolean;
    usingHotkey: boolean;
    /** Shown alone, without the panel */
    view: OverlayView | null;
    /** On Wayland nothing can be drawn over the game while playing */
    isHiddenInGame: boolean;
  }
>;

type IpcVisibility = Event<
  "MAIN->OVERLAY::visibility",
  {
    isVisible: boolean;
  }
>;

type IpcFocusGame = Event<"OVERLAY->MAIN::focus-game">;

type IpcOverlayRenderState = Event<
  "OVERLAY->MAIN::render-state",
  {
    shouldShow: boolean;
  }
>;

/** The player wants something to stay visible while playing. */
type IpcPinned = Event<"OVERLAY->MAIN::pinned", { hasPinned: boolean }>;

type IpcHideExclusiveWidget = Event<"MAIN->OVERLAY::hide-exclusive-widget">;

type IpcTrackArea = Event<
  "OVERLAY->MAIN::track-area",
  {
    holdKey: string;
    closeThreshold: number;
    from: { x: number; y: number };
    area: { x: number; y: number; width: number; height: number };
    dpr: number;
  }
>;

type IpcReadTemple = Event<"OVERLAY->MAIN::read-temple">;

type IpcTempleReading = Event<
  "MAIN->OVERLAY::temple-reading",
  TempleReadResult
>;

/** What the Temple Console shows, in the format that the planner stores */
export interface TempleOnScreen {
  tiles: Record<string, { room: string; tier?: number; exits?: string[] }>;
  hand: Array<{ room: string; exits?: string[] }>;
  medallions?: Array<{ id: string; room?: string }>;
}

export type TempleReadResult =
  | {
      status: "ok";
      temple: TempleOnScreen;
      /** Tiles, "card 2" or "medallion 2", that were not recognized with certainty */
      uncertain: string[];
    }
  | { status: "unavailable" | "capture-failed" | "not-found" };

type IpcExpeditionReading = Event<
  "MAIN->OVERLAY::expedition-reading",
  ExpeditionReadResult
>;

/** An Expedition remnant, and the runes that it already has */
export interface RemnantOnScreen {
  slots: number;
  /** `slot` counts from 1 */
  runes: Array<{ slot: number; rune: string }>;
  /** Slots with a rune that was not recognized with certainty */
  uncertain: number[];
  /** Where it is, in parts of the width and the height of the game */
  box: { x: number; y: number; width: number; height: number };
}

/** A row of the book that lists what a remnant can give */
export interface BookRecipe {
  /** `null` for the ones that the player has not discovered */
  runes: Array<string | null>;
  /** Slot of the rune that the remnant already has, from 1 */
  known?: number;
  /** The runes and the space at their right, in parts of the game */
  box: RemnantOnScreen["box"];
}

/** The label of a monster imprisoned by essences */
export interface EssencesOnScreen {
  /** `null` for the ones that were not recognized */
  names: Array<string | null>;
  isCorrupted: boolean;
  /** The list of essences, in parts of the game. `x` is its centre */
  box: { x: number; y: number; height: number };
}

interface ItemOnScreen {
  /** `null` if it was not recognized */
  name: string | null;
  box: RemnantOnScreen["box"];
}

/** The rewards of a Ritual */
export interface RitualOnScreen {
  /** `count` is `null` if it could not be read. */
  items: Array<
    ItemOnScreen & {
      count: number | null;
      isUnique: boolean;
      /** Without a name, the ones that it can be */
      options?: string[];
    }
  >;
  /** There are pieces of items that something may cover. */
  isPartlyHidden: boolean;
  /** All of the grid */
  box: RemnantOnScreen["box"];
}

/** A special tab of the stash */
export interface StashOnScreen {
  tab: string;
  /** `count` is `null` if it could not be read. */
  items: Array<ItemOnScreen & { count: number | null }>;
  /** Something covers part of the tab, so there can be more items. */
  isPartlyHidden: boolean;
}

/** The panel of the atlas with what is said about the islands of an area */
export interface RumoursOnScreen {
  /** `text` is `null` if it was not recognized. `y` is the centre of the line. */
  lines: Array<{ text: string | null; y: number }>;
  /** All of the panel */
  box: RemnantOnScreen["box"];
}

export type ExpeditionReadResult =
  | {
      status: "ok";
      remnants: RemnantOnScreen[];
      book: BookRecipe[];
      essences?: EssencesOnScreen;
      ritual?: RitualOnScreen;
      stash?: StashOnScreen;
      rumours?: RumoursOnScreen;
    }
  /** Not a result yet. `box` is what it is reading, when it has found it. */
  | { status: "reading"; box?: RemnantOnScreen["box"] }
  | { status: "unavailable" | "capture-failed" | "not-found" };

type IpcHostConfig = Event<"CLIENT->MAIN::update-host-config", HostConfig>;

type IpcClientIsActive = Event<
  "CLIENT->MAIN::used-recently",
  {
    isOverlay: boolean;
  }
>;

type IpcSaveConfig = Event<
  "CLIENT->MAIN::save-config",
  {
    contents: string;
    isTemporary: boolean;
  }
>;

type IpcConfigChanged = Event<
  "MAIN->CLIENT::config-changed",
  {
    contents: string;
  }
>;

type IpcLogEntry = Event<
  "MAIN->CLIENT::log-entry",
  {
    message: string;
  }
>;

type IpcWidgetAction = Event<
  "MAIN->CLIENT::widget-action",
  {
    target: string;
  }
>;

type IpcWidgetHold = Event<
  "MAIN->CLIENT::widget-hold",
  {
    target: string;
    isDown: boolean;
  }
>;

type IpcItemText = Event<
  "MAIN->CLIENT::item-text",
  {
    target: string;
    clipboard: string;
    item?: unknown;
    position: { x: number; y: number };
    focusOverlay: boolean;
  }
>;

type IpcOcrText = Event<
  "MAIN->CLIENT::ocr-text",
  {
    target: string;
    pressTime: number;
    ocrTime: number;
    paragraphs: string[];
  }
>;

type IpcGameLog = Event<
  "MAIN->CLIENT::game-log",
  {
    lines: string[];
  }
>;

type IpcReparseLog = Event<"CLIENT->MAIN::re-parse-log">;

type IpcUpdaterState = Event<"MAIN->CLIENT::updater-state", UpdateInfo>;

// Hotkeyable actions are defined in `ShortcutAction`.
// Actions below are triggered by user interaction with the UI.
type IpcUserAction = Event<
  "CLIENT->MAIN::user-action",
  | {
      action: "check-for-update" | "update-and-restart" | "restart" | "quit";
    }
  | {
      action: "stash-search";
      text: string;
    }
  | {
      // Left unsent in the chat box: the player reviews it and presses Enter.
      action: "write-whisper";
      text: string;
    }
  | {
      // Sent at once: the player accepted the request of this character.
      action: "invite-player";
      character: string;
    }
>;

type IpcWriteToFile = Event<
  "CLIENT->MAIN::write-data",
  | {
      action: "log-item";
      text: string;
    }
  | {
      action: "session";
      start: boolean;
      name?: string;
      header?: string;
    }
  | {
      action: "client-log-event";
      data: ClientLogEvent;
      close: boolean;
    }
>;

export type ClientLogEvent =
  | GeneralLogEvent
  | LoadZoneEvent
  | LevelUpEvent
  | GameVersionEvent
  | AltTabEvent
  | NpcEvent
  | PlayerDeathEvent
  | PassiveTreeEvent
  | PermanentBonusEvent
  | SkillPointEvent
  | MapNavEvent
  | AfkEvent;

type BaseLogEvent = {
  ts: number;
  ms: number;
};

export type GeneralLogEvent = BaseLogEvent & {
  type: "log" | "game-start" | "login";
};

export type LoadZoneEvent = BaseLogEvent & {
  type: "load-zone";
  zone: string;
  areaLevel: number;
  seed: number;
};

export type LevelUpEvent = BaseLogEvent & {
  type: "level-up";
  charName: string;
  charClass: string;
  level: number;
};

export type GameVersionEvent = BaseLogEvent & {
  type: "game-version";
  version: string;
};

export type AltTabEvent = BaseLogEvent & {
  type: "alt-tab";
  gameFocused: boolean;
};

export type NpcEvent = BaseLogEvent & {
  type: "npc";
  npcName: string;
  message: string;
};

export type PlayerDeathEvent = BaseLogEvent & {
  type: "player-death";
  charName: string;
};

export type PassiveTreeEvent = BaseLogEvent & {
  type: "passive-tree";
  allocate: boolean;
  nodeId: string;
  nodeName: string;
};

export type PermanentBonusEvent = BaseLogEvent & {
  type: "permanent-bonus";
  permanentBonus: string;
  charName: string;
};

export type SkillPointEvent = BaseLogEvent & {
  type: "skill-point";
  points: number;
  pointType:
    | "passive"
    | "weapon-set"
    | "atlas"
    // all atlas sub trees
    | "map-boss"
    | "arbiter-boss"
    | "abyss"
    | "ritual"
    | "delirium"
    | "expedition"
    | "breach";
};

export type MapNavEvent = BaseLogEvent & {
  type: "map-nav";
  mapName: string;
};

export type AfkEvent = BaseLogEvent & {
  type: "afk";
  isAfk: boolean;
};

interface Event<TName extends string, TPayload = undefined> {
  name: TName;
  payload: TPayload;
}
