import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeMessage,
  encodeMessage,
  METHOD_CALL,
  METHOD_RETURN,
  SIGNAL,
  socketPath,
} from "../src/windowing/dbus.ts";
import {
  focusGameScript,
  focusOverlayScript,
  hotkeyScript,
  PANEL_WINDOW_TITLE,
  toQtSequence,
  pictureScript,
  trackerScript,
} from "../src/windowing/kwin-scripts.ts";

test("D-Bus messages survive a round trip", () => {
  for (const args of [[], ["a"], ["/tmp/ñandú.js", "name", ""]]) {
    const buf = encodeMessage({
      type: METHOD_CALL,
      serial: 7,
      path: "/Scripting",
      interface: "org.kde.kwin.Scripting",
      member: "loadScript",
      destination: "org.kde.KWin",
      args,
    });
    const { message, size } = decodeMessage(buf);
    assert.equal(size, buf.length);
    assert.equal(message.serial, 7);
    assert.equal(message.member, "loadScript");
    assert.deepEqual(message.args, args);
  }
});

test("a message that arrives in pieces waits for the rest", () => {
  const first = encodeMessage({
    type: METHOD_RETURN,
    serial: 1,
    replySerial: 9,
  });
  const second = encodeMessage({ type: METHOD_CALL, serial: 2, args: ["x"] });
  const all = Buffer.concat([first, second]);
  for (let i = 0; i < first.length; i++) {
    assert.equal(decodeMessage(all.subarray(0, i)), null);
  }
  const { message, size } = decodeMessage(all);
  assert.equal(message.replySerial, 9);
  assert.deepEqual(decodeMessage(all.subarray(size)).message.args, ["x"]);
});

test("options and the answers of the portal are understood", () => {
  const sent = encodeMessage({
    type: METHOD_CALL,
    serial: 3,
    types: ["o", "a{sv}", "i", "u"],
    args: [
      "/session",
      { token: ["s", "ñ"], types: ["u", 1], odd: ["s", ""], on: ["b", true] },
      -46,
      1,
    ],
  });
  assert.deepEqual(decodeMessage(sent).message.args, [
    "/session",
    { token: "ñ", types: 1, odd: "", on: true },
    -46,
    1,
  ]);
  const empty = encodeMessage({
    type: SIGNAL,
    serial: 4,
    types: ["u", "a{sv}", "s"],
    args: [0, {}, "end"],
  });
  assert.deepEqual(decodeMessage(empty).message.args, [0, {}, "end"]);
});

test("the session address is understood", () => {
  assert.equal(
    socketPath("unix:path=/run/user/1000/bus"),
    "/run/user/1000/bus",
  );
  assert.equal(socketPath("unix:abstract=/tmp/dbus-x,guid=1"), "\0/tmp/dbus-x");
  assert.equal(socketPath("tcp:host=a;unix:guid=1,path=/b"), "/b");
  assert.equal(socketPath("tcp:host=a"), null);
});

test("hotkeys use the key names of Qt", () => {
  assert.equal(toQtSequence("Shift + Space"), "Shift+Space");
  assert.equal(toQtSequence("Ctrl + Alt + PageUp"), "Ctrl+Alt+PgUp");
  assert.equal(toQtSequence("Numpad5"), "Num+5");
  assert.equal(toQtSequence("F5"), "F5");
});

test("scripts are valid and a title cannot inject code", () => {
  const title = 'x"; evil(); //\n`${1}`';
  for (const source of [
    trackerScript({ service: ":1.2", title, pid: 1 }),
    focusGameScript(title),
    hotkeyScript({
      service: ":1.2",
      keys: [{ shortcut: "F5", action: title, sequence: "F5" }],
    }),
  ]) {
    assert.doesNotThrow(() => new Function(source));
    assert.ok(source.includes(JSON.stringify(title)));
  }
});

// KWin is only on Linux, and Windows writes paths in another way.
const onLinux = { skip: process.platform === "win32" };
test(
  "only a part of the picture takes clicks, and none takes the focus",
  onLinux,
  () => {
    const place = { x: 1, y: 2, width: 3, height: 4 };
    const app = { service: ":1.2", pid: 7 };
    const source = pictureScript(app, '/tmp/a "b"/p.png', place, null);
    assert.match(source, /w\.pid === 7 [^]*\/ <\\d\+>\$\/[^]*"PoEden"/);
    assert.ok(source.includes('"file:///tmp/a%20%22b%22/p.png"'));
    assert.match(source, /WindowTransparentForInput.*WindowDoesNotAcceptFocus/);
    assert.ok(!source.includes("MouseArea"));

    const all = pictureScript(app, "/p.png", place, { ...place, x: 9 });
    const [picture, part] = all.split("DBusCall");
    assert.ok(!picture.includes("MouseArea"));
    assert.match(part, /service: ":1.2"[^]*method: "click"[^]*x: 9/);
    assert.match(part, /WindowDoesNotAcceptFocus[^]*MouseArea/);
  },
);

/** KWin with the game, the overlay and another app */
function desktop() {
  const signal = () => {
    const all = [];
    return {
      connect: (cb) => all.push(cb),
      emit: (x) => all.forEach((cb) => cb(x)),
    };
  };
  const window = (caption, pid) => ({
    caption,
    pid,
    managed: true,
    normalWindow: true,
    fullScreen: caption === "Game",
    keepAbove: false,
    clientGeometry: { x: 10, y: 20, width: 300, height: 200 },
    frameGeometry: { x: 0, y: 0, width: 80, height: 60 },
    captionChanged: signal(),
    keepAboveChanged: signal(),
    frameGeometryChanged: signal(),
    clientGeometryChanged: signal(),
  });
  const [game, overlay, panel, other] = [
    window("Game", 5),
    window("PoEden Overlay", 1),
    window(PANEL_WINDOW_TITLE, 1),
    window("Browser", 7),
  ];
  let active = game;
  const workspace = {
    windowAdded: signal(),
    windowRemoved: signal(),
    windowActivated: signal(),
    stackingOrder: [panel, other, game],
    raiseWindow(w) {
      const order = workspace.stackingOrder.filter((x) => x !== w);
      workspace.stackingOrder = [...order, w];
    },
    get activeWindow() {
      return active;
    },
    set activeWindow(w) {
      active = w;
      workspace.windowActivated.emit(w);
    },
  };
  const sent = [];
  const run = (source) =>
    new Function("workspace", "callDBus", source)(workspace, (...a) =>
      sent.push(a[3]),
    );
  run(trackerScript({ service: ":1.2", title: "Game", pid: 1 }));
  const isAbove = (a, b) =>
    workspace.stackingOrder.indexOf(a) > workspace.stackingOrder.indexOf(b);
  return { workspace, game, overlay, panel, other, sent, run, isAbove };
}

test("the overlay is over the game while it is used, and below it after", () => {
  const { workspace, game, overlay, other, sent, run, isAbove } = desktop();
  workspace.stackingOrder.push(overlay);
  workspace.windowAdded.emit(overlay);
  assert.deepEqual(overlay.frameGeometry, game.clientGeometry);
  assert.ok(overlay.keepAbove && game.keepAbove && isAbove(overlay, game));

  // Pinned, the window is not closed.
  workspace.activeWindow = game;
  assert.ok(!overlay.keepAbove && !game.keepAbove && isAbove(game, overlay));
  assert.deepEqual(overlay.frameGeometry, game.clientGeometry);

  run(focusOverlayScript(1));
  assert.equal(workspace.activeWindow, overlay);
  assert.equal(sent.at(-1), "overlay");
  assert.ok(overlay.keepAbove && game.keepAbove && isAbove(overlay, game));

  workspace.activeWindow = other;
  assert.ok(!overlay.keepAbove && !game.keepAbove);
  assert.ok(isAbove(game, overlay) && isAbove(other, game));
});

test("the overlay keeps the size of the game, whatever Electron does", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10_000 });
  const { workspace, game, overlay } = desktop();
  workspace.windowAdded.emit(overlay);
  const resize = () => {
    overlay.frameGeometry = { x: 0, y: 0, width: 80, height: 60 };
    overlay.frameGeometryChanged.emit();
  };
  resize();
  assert.deepEqual(overlay.frameGeometry, game.clientGeometry);
  // Pinned, below the game
  workspace.activeWindow = game;
  resize();
  assert.deepEqual(overlay.frameGeometry, game.clientGeometry);
  // Without a limit, the two could go on forever.
  for (let i = 0; i < 20; i++) resize();
  assert.equal(overlay.frameGeometry.width, 80);
  // Later it works again.
  t.mock.timers.tick(1500);
  resize();
  assert.deepEqual(overlay.frameGeometry, game.clientGeometry);
});

test("the script in KWin takes only the overlay, not the panel window", () => {
  const added = [];
  const signal = { connect() {} };
  const workspace = {
    windowAdded: { connect: (cb) => added.push(cb) },
    windowRemoved: signal,
    windowActivated: signal,
    stackingOrder: [],
    raiseWindow() {},
  };
  const source = trackerScript({ service: ":1.2", title: "Game", pid: 1 });
  new Function("workspace", "callDBus", source)(workspace, () => {});
  const open = (caption) => {
    const w = {
      caption,
      pid: 1,
      managed: true,
      normalWindow: true,
      captionChanged: signal,
      frameGeometryChanged: signal,
      keepAboveChanged: { connect: (cb) => (changed = cb) },
    };
    let changed = () => {};
    added.forEach((cb) => cb(w));
    if (w.keepAbove) {
      // As Electron does when it opens the window over a game already running
      w.keepAbove = false;
      changed();
    }
    return Boolean(w.keepAbove);
  };
  assert.equal(open("PoEden Overlay"), true);
  assert.equal(open(PANEL_WINDOW_TITLE), false);
  assert.equal(open(`${PANEL_WINDOW_TITLE} <2>`), false);
});
