/** Scripts that run inside KWin. They cannot use anything from this app. */

import { pathToFileURL } from "node:url";

/** Of the window for using the panel without the game */
export const PANEL_WINDOW_TITLE = "PoEden";

export interface TrackerOptions {
  /** Unique D-Bus name of this app */
  service: string;
  title: string;
  /** Process that owns the overlay window */
  pid: number;
}

const IS_GAME = `
function isGame(w) {
  if (!w || !w.managed) return false;
  // KWin adds " <2>" to repeated titles
  return String(w.caption).replace(/ <\\d+>$/, "") === CFG.title;
}`;

const IS_OVERLAY = `
function isOverlay(w) {
  return !!w && w.managed && w.normalWindow && w.pid === CFG.pid &&
    String(w.caption).replace(/ <\\d+>$/, "") !== CFG.panel;
}`;

/**
 * Reports which window is active, and puts the overlay over the game when it
 * opens. The overlay is an ordinary window, because KWin only gives the
 * keyboard to those. While playing it is hidden, or below the game if there is
 * something pinned: its picture is taken there.
 */
export function trackerScript(opts: TrackerOptions): string {
  return `const CFG = ${JSON.stringify({ ...opts, panel: PANEL_WINDOW_TITLE })};
${IS_GAME}
${IS_OVERLAY}
function send(event, data) {
  callDBus(CFG.service, "/", "com.poeden.Overlay", event, JSON.stringify(data || {}));
}
let game = null;
let overlay = null;
let raisedGame = null;
let isOpen = false;
let corrections = 0;
let correctedAt = 0;

function report() {
  const w = workspace.activeWindow;
  if (isGame(w)) {
    watchGame(w);
    lowerOverlay(w);
    restoreGame();
    const g = w.clientGeometry;
    send("game", {
      isX11: String(w).indexOf("X11Window") !== -1,
      x: g.x, y: g.y, width: g.width, height: g.height,
    });
  } else if (isOverlay(w)) {
    if (w === overlay && !isOpen) raiseOverlay();
    send("overlay");
  } else {
    lowerOverlay(w);
    send("other");
  }
}
function watchGame(w) {
  if (game === w) return;
  game = w;
  w.clientGeometryChanged.connect(() => {
    if (game === w) place();
  });
}
function place() {
  if (!overlay || !game) return;
  const g = game.clientGeometry;
  overlay.frameGeometry = { x: g.x, y: g.y, width: g.width, height: g.height };
}
function openOverlay(w) {
  overlay = w;
  isOpen = false;
  w.skipTaskbar = true;
  w.skipPager = true;
  w.skipSwitcher = true;
  raiseOverlay();
  // Electron can take it away when the window opens, and the game would cover it.
  w.keepAboveChanged.connect(() => {
    if (w === overlay && isOpen && !w.keepAbove) w.keepAbove = true;
  });
  // The window can also go back to the size that it had before. Below the game
  // it matters too: its picture is taken there.
  w.frameGeometryChanged.connect(() => {
    if (w !== overlay || !game) return;
    const a = w.frameGeometry;
    const b = game.clientGeometry;
    const isSame = ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) < 4);
    if (isSame) return;
    if (Date.now() - correctedAt > 1000) {
      correctedAt = Date.now();
      corrections = 0;
    }
    if (++corrections <= 10) place();
  });
  workspace.activeWindow = w;
}
function raiseOverlay() {
  isOpen = true;
  overlay.keepAbove = true;
  // Without the focus, the game would go below the panels of the desktop.
  if (game && game.fullScreen && !game.keepAbove) {
    game.keepAbove = true;
    raisedGame = game;
  }
  place();
  if (game) workspace.raiseWindow(game);
  workspace.raiseWindow(overlay);
}
/** Below the game, but not below what the player uses now */
function lowerOverlay(active) {
  if (!overlay || !isOpen) return;
  isOpen = false;
  overlay.keepAbove = false;
  restoreGame();
  if (game) workspace.raiseWindow(game);
  if (active && active !== game) workspace.raiseWindow(active);
}
function restoreGame() {
  if (raisedGame) raisedGame.keepAbove = false;
  raisedGame = null;
}
function watchTitle(w) {
  w.captionChanged.connect(() => { if (w === workspace.activeWindow) report(); });
}
workspace.windowAdded.connect((w) => {
  watchTitle(w);
  if (isOverlay(w)) openOverlay(w);
});
workspace.windowRemoved.connect((w) => {
  if (w === overlay) {
    overlay = null;
    restoreGame();
  }
  if (w === game) {
    game = null;
    raisedGame = null;
    send("closed");
  }
});
workspace.windowActivated.connect(report);
workspace.stackingOrder.forEach(watchTitle);
report();
`;
}

/** Loaded only while the game or the overlay is active: it takes the keys. */
export function hotkeyScript(opts: {
  service: string;
  keys: Array<{ shortcut: string; action: string; sequence: string }>;
}): string {
  return `const CFG = ${JSON.stringify(opts)};
CFG.keys.forEach((key) => {
  registerShortcut(key.action, key.action, key.sequence, () => {
    const { x, y } = workspace.cursorPos;
    callDBus(CFG.service, "/", "com.poeden.Overlay", "hotkey",
      JSON.stringify({ shortcut: key.shortcut, x, y }));
  });
});
`;
}

export function focusGameScript(title: string): string {
  return `const CFG = ${JSON.stringify({ title })};
${IS_GAME}
const target = workspace.stackingOrder.filter(isGame).pop();
if (target) workspace.activeWindow = target;
`;
}

/** For when it is below the game. The tracker places it over it. */
export function focusOverlayScript(pid: number): string {
  return `const CFG = ${JSON.stringify({ pid, panel: PANEL_WINDOW_TITLE })};
${IS_OVERLAY}
const target = workspace.stackingOrder.filter(isOverlay).pop();
if (target) workspace.activeWindow = target;
`;
}

interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A window of KWin with a picture: over any game, without the focus. The file
 * changes, so it is read again. One picture waits for the other, to not blink.
 * While the overlay is open it stays there, empty: KWin animates the windows
 * that open and close, and then the player would see the panel twice.
 * Only the part at `clickable` takes clicks, and it tells the app where.
 */
export function pictureScript(
  { service, pid }: { service: string; pid: number },
  file: string,
  place: Place,
  clickable: Place | null,
): string {
  const source = JSON.stringify(pathToFileURL(file).href);
  const image = (id: string, other: string) => `
  Image {
    id: ${id}
    anchors.fill: parent
    asynchronous: true
    cache: false
    visible: false
    onStatusChanged: if (status === Image.Ready) {
      visible = true;
      ${other}.visible = false;
      ${other}.source = "";
    }
  }`;
  const geometry = ({ x, y, width, height }: Place) => `
  x: ${Number(x)}
  y: ${Number(y)}
  width: ${Number(width)}
  height: ${Number(height)}`;
  const button =
    clickable &&
    `
  KWin.DBusCall {
    id: click
    service: ${JSON.stringify(service)}
    path: "/"
    dbusInterface: "com.poeden.Overlay"
    method: "click"
  }
  Window {
  ${geometry(clickable)}
    visible: !root.isOverlayOpen
    color: "transparent"
    flags: Qt.FramelessWindowHint | Qt.WindowDoesNotAcceptFocus | Qt.BypassWindowManagerHint
    MouseArea {
      anchors.fill: parent
      onClicked: (mouse) => {
        click.arguments = [JSON.stringify({ x: mouse.x / width, y: mouse.y / height })];
        click.call();
      }
    }
  }`;
  return `import QtQuick
import org.kde.kwin as KWin
Window {
  id: root
  property bool isFirst: false
  readonly property bool isOverlayOpen: {
    const w = KWin.Workspace.activeWindow;
    return !!w && w.pid === ${Number(pid)} &&
      String(w.caption).replace(/ <\\d+>$/, "") !== ${JSON.stringify(PANEL_WINDOW_TITLE)};
  }
  function read() {
    isFirst = !isFirst;
    (isFirst ? first : second).source = ${source};
  }
  ${geometry(place)}
  visible: true
  color: "transparent"
  flags: Qt.FramelessWindowHint | Qt.WindowTransparentForInput | Qt.WindowDoesNotAcceptFocus | Qt.BypassWindowManagerHint
  Item {
    anchors.fill: parent
    visible: !root.isOverlayOpen
${image("first", "second")}
${image("second", "first")}
  }
  Timer { interval: 1000; running: true; repeat: true; triggeredOnStart: true; onTriggered: root.read() }
  ${button ?? ""}
}
`;
}

const QT_KEYS: Record<string, string> = {
  PageUp: "PgUp",
  PageDown: "PgDown",
  Insert: "Ins",
  Delete: "Del",
  Escape: "Esc",
  Enter: "Return",
  ArrowLeft: "Left",
  ArrowUp: "Up",
  ArrowRight: "Right",
  ArrowDown: "Down",
  NumpadMultiply: "Num+*",
  NumpadAdd: "Num++",
  NumpadSubtract: "Num+-",
  NumpadDecimal: "Num+.",
  NumpadDivide: "Num+/",
  Semicolon: ";",
  Equal: "=",
  Comma: ",",
  Minus: "-",
  Period: ".",
  Slash: "/",
  Backquote: "`",
  BracketLeft: "[",
  Backslash: "\\",
  BracketRight: "]",
  Quote: "'",
};

/** "Shift + Space" -> "Shift+Space", with the key names of Qt */
export function toQtSequence(shortcut: string): string {
  return shortcut
    .split(" + ")
    .map((key) => QT_KEYS[key] ?? key.replace(/^Numpad(\d)$/, "Num+$1"))
    .join("+");
}
