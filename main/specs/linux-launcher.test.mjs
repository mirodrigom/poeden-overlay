import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nodeTest from "node:test";
import { desktopEntry, installLauncher } from "../src/linux-launcher.ts";

// Windows has neither these paths nor the permission to execute a file.
const test = process.platform === "win32" ? nodeTest.skip : nodeTest;

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "launcher-"));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const desktop = path.join(root, "Desktop");
  fs.mkdirSync(desktop);
  const icon = path.join(root, "icon.png");
  fs.writeFileSync(icon, "png");
  const dataHome = path.join(root, "share");
  return {
    paths: {
      appImage: "/apps/PoEden.AppImage",
      icon,
      dataHome,
      desktop,
      stateFile: path.join(root, "config/launcher"),
    },
    menuFile: path.join(dataHome, "applications/poeden-overlay.desktop"),
    desktopFile: path.join(desktop, "poeden-overlay.desktop"),
  };
}

test("the first run leaves a launcher in the menu and on the desktop", (t) => {
  const { paths, menuFile, desktopFile } = setup(t);
  assert.deepEqual(installLauncher(paths), [menuFile, desktopFile]);
  const entry = fs.readFileSync(desktopFile, "utf8");
  assert.match(entry, /^Exec="\/apps\/PoEden\.AppImage"$/m);
  const icon = entry.match(/^Icon=(.*)$/m)[1];
  assert.equal(fs.readFileSync(icon, "utf8"), "png");
  assert.equal(fs.statSync(desktopFile).mode & 0o777, 0o755);
  assert.deepEqual(installLauncher(paths), []);
});

test("a deleted launcher does not come back", (t) => {
  const { paths, menuFile, desktopFile } = setup(t);
  installLauncher(paths);
  fs.rmSync(desktopFile);
  const moved = { ...paths, appImage: "/other/PoEden.AppImage" };
  assert.deepEqual(installLauncher(moved), [menuFile]);
  assert.match(fs.readFileSync(menuFile, "utf8"), /\/other\/PoEden/);
  assert.equal(fs.existsSync(desktopFile), false);
});

test("a launcher that the player made is not touched", (t) => {
  const { paths, menuFile, desktopFile } = setup(t);
  fs.writeFileSync(desktopFile, "[Desktop Entry]\nName=Mine\n");
  assert.deepEqual(installLauncher(paths), [menuFile]);
  assert.match(fs.readFileSync(desktopFile, "utf8"), /Name=Mine/);
});

test("works without a desktop folder", (t) => {
  const { paths, menuFile } = setup(t);
  assert.deepEqual(installLauncher({ ...paths, desktop: undefined }), [
    menuFile,
  ]);
});

test("special characters of the path are escaped", () => {
  const entry = desktopEntry('/a b/100%/$x"\\.AppImage', "/i.png");
  assert.ok(
    entry.includes('Exec="/a b/100%%/\\\\$x\\\\"\\\\\\\\.AppImage"\n'),
    entry,
  );
});

test("a path with a line break writes nothing", (t) => {
  const { paths } = setup(t);
  const appImage = "/a\nExec=evil";
  assert.deepEqual(installLauncher({ ...paths, appImage }), []);
});
