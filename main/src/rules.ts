import type { IncomingHttpHeaders } from "http";

/** What this app is allowed to do, without dependencies so it can be tested. */

/**
 * PoEden routes the UI can call. GGG forbids using undocumented endpoints of
 * their website, so pathofexile.com must never be reachable from here.
 */
const ROUTES: Array<{ method: string; path: RegExp }> = [
  { method: "GET", path: /^(leagues|prices|services)$/ },
  { method: "POST", path: /^services\/[\w-]{1,64}\/contact$/ },
];

export function isAllowedRoute(method: string, apiPath: string): boolean {
  return ROUTES.some(
    (route) => route.method === method && route.path.test(apiPath),
  );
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
