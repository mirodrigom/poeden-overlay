import type { IncomingHttpHeaders } from "http";

/** What this app is allowed to do, without dependencies so it can be tested. */

/** PoEden routes the UI can call. */
const ROUTES: Array<{ method: string; path: RegExp }> = [
  { method: "GET", path: /^(leagues|prices|services|requests)$/ },
  { method: "POST", path: /^services\/[\w-]{1,64}\/contact$/ },
  {
    method: "POST",
    path: /^requests\/(sync|[\w-]{1,64}\/(answer|confirm|decline|dismiss|report))$/,
  },
  { method: "DELETE", path: /^requests\/mutes$/ },
];

export function isAllowedRoute(method: string, apiPath: string): boolean {
  return ROUTES.some(
    (route) => route.method === method && route.path.test(apiPath),
  );
}

const TRADE_HOSTS =
  /^((www|ru|jp|de|es|br|fr|th)\.pathofexile\.com|pathofexile\.tw|poe\.kakaogames\.com)$/;
const TRADE_ROUTES = [
  {
    method: "POST",
    path: /^(search|exchange)\/poe[12]\/[\w%.()'~!*-]{1,200}$/,
  },
  {
    method: "GET",
    path: /^fetch\/poe[12]\/[0-9a-f]{64}(,[0-9a-f]{64}){0,9}$/,
  },
];

/**
 * Address in the trade site for `<host>/<route>`, or `null` if it is not one
 * of the three that a price check needs: search, exchange and fetch. The
 * route always names the game; the site only does it for Path of Exile 2.
 */
export function tradeTarget(method: string, url: string): string | null {
  const [, host, path, query] = /^([^/]+)\/([^?]+)(?:\?(.*))?$/.exec(url) ?? [];
  if (!host || !TRADE_HOSTS.test(host)) return null;
  const isRoute = TRADE_ROUTES.some(
    (route) => route.method === method && route.path.test(path),
  );
  if (!isRoute) return null;
  const isFetch = method === "GET";
  if (isFetch ? !/^query=[\w-]{1,4096}$/.test(query ?? "") : query) return null;
  const [route, game, rest] = path.split("/");
  const api =
    game === "poe1"
      ? `trade/${route}/${rest}`
      : `trade2/${isFetch ? `${route}/${rest}` : path}`;
  return `https://${host}/api/${api}${isFetch ? `?${query}` : ""}`;
}

/**
 * The server listens on localhost, where any web page can also send requests.
 * Accept only the ones made by the page this server delivered.
 */
export function isOwnPage(
  headers: IncomingHttpHeaders,
  opts: { devServerUrl?: string | null; isListenPublic?: boolean } = {},
): boolean {
  const { host, origin } = headers;
  const site = headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && site !== "none") {
    return false;
  }
  if (opts.devServerUrl) {
    return origin === undefined || origin === opts.devServerUrl;
  }
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "");
  if (!isLocal && !opts.isListenPublic) return false;
  return origin === undefined || origin === `http://${host}`;
}

/**
 * One line that starts with `@name `. Pasting a line break in the chat would
 * send the text or start a second message.
 */
export function isSingleWhisper(text: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /^@\S+ [^\u0000-\u001f\u007f\u2028\u2029]{1,480}$/.test(text);
}

/** One word, as it comes from another player and is typed after `/invite `. */
export function isCharacterName(text: string): boolean {
  return /^[\p{L}\p{N}_-]{2,32}$/u.test(text);
}

/** What the comparison needs from PoB Redux. None of these change the build. */
const POB_TOOLS = ["get_character", "get_items", "get_stats", "preview_item"];

/** The tool and the port of `<tool>?port=<n>`, or `null` if it is not one of them */
export function pobTarget(
  method: string,
  url: string,
): { tool: string; port: number } | null {
  const [, tool, port] = /^(\w+)\?port=(\d{4,5})$/.exec(url) ?? [];
  if (method !== "POST" || !POB_TOOLS.includes(tool)) return null;
  const number = Number(port);
  return number >= 1024 && number <= 65535 ? { tool, port: number } : null;
}
