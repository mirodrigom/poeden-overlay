import assert from "node:assert/strict";
import test from "node:test";
import {
  canInstallPob,
  cleanEnv,
  installLocation,
  pickInstaller,
  portOf,
  withConnection,
} from "../src/pob-release.ts";

const DOWNLOADS = "https://github.com/pobredux/pob-redux/releases/download";
const DIGEST = "a".repeat(64);

function release(name, over = {}) {
  const file = {
    name,
    browser_download_url: `${DOWNLOADS}/v0.9.81/${name}`,
    size: 60_000_000,
    digest: `sha256:${DIGEST}`,
    ...over,
  };
  const signature = { ...file, name: `${name}.sig` };
  return { tag_name: "v0.9.81", assets: [signature, file] };
}

test("each system gets its own file of PoB Redux", () => {
  const exe = "PoB.Redux_0.9.81_x64-setup.exe";
  assert.deepEqual(pickInstaller(release(exe), "win32", "x64"), {
    version: "0.9.81",
    name: exe,
    url: `${DOWNLOADS}/v0.9.81/${exe}`,
    size: 60_000_000,
    sha256: DIGEST,
  });
  const appImage = release("PoB.Redux_0.9.81_amd64.AppImage");
  assert.ok(pickInstaller(appImage, "linux", "x64"));
  assert.equal(pickInstaller(appImage, "linux", "arm64"), null);
  assert.equal(pickInstaller(appImage, "win32", "x64"), null);
  assert.equal(canInstallPob("darwin", "arm64"), false);
});

test("a file that cannot be checked is not installed", () => {
  const name = "PoB.Redux_0.9.81_x64-setup.exe";
  for (const over of [
    { digest: null },
    { digest: "md5:abc" },
    { size: 0 },
    { size: 5_000_000_000 },
    { browser_download_url: `https://evil.example/${name}` },
    { browser_download_url: `https://github.com/other/repo/${name}` },
  ]) {
    const asset = release(name, over);
    assert.equal(
      pickInstaller(asset, "win32", "x64"),
      null,
      JSON.stringify(over),
    );
  }
  assert.equal(pickInstaller({}, "win32", "x64"), null);
});

// AppImage is only on Linux, and Windows writes paths in another way.
const onLinux = { skip: process.platform === "win32" };
test(
  "another program does not get the libraries of our AppImage",
  onLinux,
  () => {
    const env = {
      APPDIR: "/tmp/.mount_a",
      APPIMAGE: "/home/me/overlay.AppImage",
      ARGV0: "overlay",
      OWD: "/home/me",
      LD_LIBRARY_PATH: "/tmp/.mount_a/usr/lib",
      PATH: "/tmp/.mount_a:/tmp/.mount_a/usr/sbin:/usr/bin:/tmp/.mount_ab",
      HOME: "/home/me",
    };
    assert.deepEqual(cleanEnv(env), {
      PATH: "/usr/bin:/tmp/.mount_ab",
      HOME: "/home/me",
    });
    assert.deepEqual(cleanEnv({ PATH: "/usr/bin" }), { PATH: "/usr/bin" });
  },
);

test("reads where Windows installed it", () => {
  const output =
    '\r\nHKEY_CURRENT_USER\\Software\\PoB Redux\r\n    InstallLocation    REG_SZ    "C:\\Users\\A B\\AppData\\Local\\PoB Redux"\r\n\r\n';
  assert.equal(
    installLocation(output),
    "C:\\Users\\A B\\AppData\\Local\\PoB Redux",
  );
  assert.equal(installLocation("ERROR: not found"), null);
});

test("PoB Redux starts with the connection in the port of the overlay", () => {
  assert.equal(portOf("/pob-app/open?port=7315"), 7315);
  for (const port of ["", "80", "70000", "7315;x", "undefined"]) {
    assert.equal(portOf(`/pob-app/open?port=${port}`), null, port);
  }
  assert.equal(portOf("/pob-app/open"), null);
  assert.deepEqual(withConnection({ A: "1" }, 7315), {
    A: "1",
    POB_REDUX_MCP: "7315",
  });
  assert.deepEqual(withConnection({ A: "1" }, null), { A: "1" });
});
