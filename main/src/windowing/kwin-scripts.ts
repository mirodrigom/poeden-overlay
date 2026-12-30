/** Scripts that run inside KWin. They cannot use anything from this app. */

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

/**
 * Reports which window is active, and puts the overlay over the game when it
 * opens. The overlay is an ordinary window, because KWin only gives the
 * keyboard to those, and it is hidden while playing.
 */
export function trackerScript(opts: TrackerOptions): string {
  return `const CFG = ${JSON.stringify({ ...opts, panel: PANEL_WINDOW_TITLE })};
${IS_GAME}
function isOverlay(w) {
  return !!w && w.managed && w.normalWindow && w.pid === CFG.pid &&
    String(w.caption).replace(/ <\\d+>$/, "") !== CFG.panel;
}
function send(event, data) {
  callDBus(CFG.service, "/", "com.poeden.Overlay", event, JSON.stringify(data || {}));
}
let game = null;
let overlay = null;
let raisedGame = null;

function report() {
  const w = workspace.activeWindow;
  if (isGame(w)) {
    watchGame(w);
    const g = w.clientGeometry;
    send("game", {
      isX11: String(w).indexOf("X11Window") !== -1,
      x: g.x, y: g.y, width: g.width, height: g.height,
    });
  } else {
    send(isOverlay(w) ? "overlay" : "other");
  }
}
function watchGame(w) {
  if (game === w) return;
  game = w;
  w.clientGeometryChanged.connect(() => { if (game === w) place(); });
}
function place() {
  if (!overlay || !game) return;
  const g = game.clientGeometry;
  overlay.frameGeometry = { x: g.x, y: g.y, width: g.width, height: g.height };
}
function openOverlay(w) {
  overlay = w;
  w.skipTaskbar = true;
  w.skipPager = true;
  w.skipSwitcher = true;
  w.keepAbove = true;
  // Electron can take it away when the window opens, and the game would cover it.
  w.keepAboveChanged.connect(() => {
    if (w === overlay && !w.keepAbove) w.keepAbove = true;
  });
  // Without the focus, the game would go below the panels of the desktop.
  if (game && game.fullScreen && !game.keepAbove) {
    game.keepAbove = true;
    raisedGame = game;
  }
  place();
  if (game) workspace.raiseWindow(game);
  workspace.raiseWindow(w);
  workspace.activeWindow = w;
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
