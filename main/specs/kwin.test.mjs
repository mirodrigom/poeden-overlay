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
  hotkeyScript,
  PANEL_WINDOW_TITLE,
  toQtSequence,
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
