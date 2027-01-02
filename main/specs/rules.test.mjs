import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  isAllowedRoute,
  isCharacterName,
  isOwnPage,
  isSingleWhisper,
  tradeTarget,
} from "../src/rules.ts";

const host = "127.0.0.1:4321";

test("only the PoEden routes the UI needs are reachable", () => {
  assert.ok(isAllowedRoute("GET", "prices"));
  assert.ok(isAllowedRoute("GET", "services"));
  assert.ok(isAllowedRoute("POST", "services/3f2a-1b/contact"));
  assert.ok(isAllowedRoute("POST", "requests/sync"));
  assert.ok(isAllowedRoute("POST", "requests/3f2a-1b/answer"));
  assert.ok(isAllowedRoute("GET", "requests"));
  assert.ok(isAllowedRoute("POST", "requests/3f2a-1b/confirm"));
  assert.ok(isAllowedRoute("POST", "requests/3f2a-1b/dismiss"));
  assert.ok(isAllowedRoute("POST", "requests/3f2a-1b/decline"));
  assert.ok(isAllowedRoute("POST", "requests/3f2a-1b/report"));
  assert.ok(isAllowedRoute("DELETE", "requests/mutes"));
  for (const [method, path] of [
    ["POST", "prices"],
    ["GET", "me"],
    ["POST", "requests/a/b/answer"],
    ["DELETE", "services/3f2a-1b"],
    ["GET", "../whispers"],
    ["POST", "whispers/rate"],
    ["POST", "services/../../contact"],
    ["POST", "services/a/b/contact"],
    ["GET", "https://www.pathofexile.com/api/trade2/search"],
  ]) {
    assert.equal(isAllowedRoute(method, path), false, `${method} ${path}`);
  }
});

test("an invite takes one character name and nothing else", () => {
  for (const name of ["Exile", "Ñandú_Uno", "엑자일러"]) {
    assert.ok(isCharacterName(name), name);
  }
  for (const name of ["", "a", "Two Words", "A\n/exit", "@Exile", "/kick"]) {
    assert.equal(isCharacterName(name), false, JSON.stringify(name));
  }
});

const SITE = "www.pathofexile.com";
const ID = "a1".repeat(32);

test("only the three trade routes of a price check are reachable", () => {
  assert.equal(
    tradeTarget("POST", `${SITE}/search/poe2/Rise%20of%20the%20Abyssal`),
    `https://${SITE}/api/trade2/search/poe2/Rise%20of%20the%20Abyssal`,
  );
  assert.ok(tradeTarget("POST", `${SITE}/exchange/poe2/Standard`));
  assert.equal(
    tradeTarget("GET", `${SITE}/fetch/poe2/${ID},${ID}?query=aBc1`),
    `https://${SITE}/api/trade2/fetch/${ID},${ID}?query=aBc1`,
  );
  assert.equal(
    tradeTarget("POST", `${SITE}/search/poe1/Hardcore%20Covens`),
    `https://${SITE}/api/trade/search/Hardcore%20Covens`,
  );
  assert.equal(
    tradeTarget("POST", `${SITE}/exchange/poe1/Covens`),
    `https://${SITE}/api/trade/exchange/Covens`,
  );
  assert.equal(
    tradeTarget("GET", `${SITE}/fetch/poe1/${ID}?query=aBc1`),
    `https://${SITE}/api/trade/fetch/${ID}?query=aBc1`,
  );
  // The site puts the whole search in its id.
  const long = `H4sIA_-${"x".repeat(400)}`;
  assert.ok(tradeTarget("GET", `${SITE}/fetch/poe2/${ID}?query=${long}`));
  for (const [method, path] of [
    ["GET", `${SITE}/fetch/poe2/${ID}?query=a&b=c`],
    ["GET", `${SITE}/search/poe2/Standard`],
    ["POST", `${SITE}/whisper`],
    ["POST", `${SITE}/search/Covens`],
    ["POST", `${SITE}/search/poe1/../whisper`],
    ["GET", `${SITE}/fetch/${ID}?query=a`],
    ["POST", `${SITE}/search/poe2/../../../account`],
    ["POST", `${SITE}/search/poe2/A?x=1`],
    ["GET", `${SITE}/fetch/poe2/${ID}`],
    ["GET", `${SITE}/fetch/poe2/${Array(11).fill(ID).join(",")}?query=a`],
    ["POST", "evil.example/search/poe2/Standard"],
    ["POST", `${SITE}@evil.example/search/poe2/Standard`],
  ]) {
    assert.equal(tradeTarget(method, path), null, `${method} ${path}`);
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

test("nothing else calls the trade site or other price services", () => {
  const roots = ["../src", "../../renderer/src"].map(
    (dir) => new URL(`${dir}/`, import.meta.url),
  );
  const offenders = roots.flatMap((root) =>
    readdirSync(root, { recursive: true })
      .filter((file) => /\.(ts|vue)$/.test(file))
      .filter((file) => file !== "rules.ts")
      .filter((file) =>
        /\/api\/trade|exiledexchange2\.dev|poeprices\.info\/api/.test(
          readFileSync(new URL(file, root), "utf8"),
        ),
      ),
  );
  assert.deepEqual(offenders, []);
});
