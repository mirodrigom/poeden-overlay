import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { isAllowedRoute, isOwnPage, isSingleWhisper } from "../src/rules.ts";

const host = "127.0.0.1:4321";

test("only the PoEden routes the UI needs are reachable", () => {
  assert.ok(isAllowedRoute("GET", "prices"));
  assert.ok(isAllowedRoute("GET", "services"));
  assert.ok(isAllowedRoute("POST", "services/3f2a-1b/contact"));
  for (const [method, path] of [
    ["POST", "prices"],
    ["GET", "me"],
    ["GET", "../whispers"],
    ["POST", "services/../../contact"],
    ["POST", "services/a/b/contact"],
    ["GET", "https://www.pathofexile.com/api/trade2/search"],
  ]) {
    assert.equal(isAllowedRoute(method, path), false, `${method} ${path}`);
  }
});

test("other web pages cannot use the local server", () => {
  assert.ok(isOwnPage({ host, origin: `http://${host}` }));
  assert.ok(isOwnPage({ host, "sec-fetch-site": "same-origin" }));
  assert.equal(isOwnPage({ host, origin: "https://evil.example" }), false);
  assert.equal(isOwnPage({ host, "sec-fetch-site": "cross-site" }), false);
  // DNS rebinding: Origin and Host agree, but the name is not local.
  const rebound = "evil.example:4321";
  assert.equal(
    isOwnPage({ host: rebound, origin: `http://${rebound}` }),
    false,
  );
  assert.ok(isOwnPage({ host: "192.168.0.5:80" }, { isListenPublic: true }));
});

test("a whisper is exactly one message to one player", () => {
  assert.ok(isSingleWhisper("@Seller Service: Xesht — 2 divine (PoEden)"));
  for (const text of [
    "/kick Friend",
    "#1 spam",
    "@Seller",
    "@Seller hi\n/kick Friend",
    "@Seller hi\r",
    "@Seller hi\u2028there",
  ]) {
    assert.equal(isSingleWhisper(text), false, JSON.stringify(text));
  }
});

test("the code never calls GGG's undocumented endpoints", () => {
  const roots = ["../src", "../../renderer/src"].map(
    (dir) => new URL(`${dir}/`, import.meta.url),
  );
  const offenders = roots.flatMap((root) =>
    readdirSync(root, { recursive: true })
      .filter((file) => /\.(ts|vue)$/.test(file))
      .filter((file) =>
        /\/api\/trade|exiledexchange2\.dev|poeprices\.info\/api/.test(
          readFileSync(new URL(file, root), "utf8"),
        ),
      ),
  );
  assert.deepEqual(offenders, []);
});
