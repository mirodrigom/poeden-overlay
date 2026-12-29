import type { IncomingMessage, Server, ServerResponse } from "http";
import { app, session } from "electron";
import type { Logger } from "./RemoteLogger";
import { tradeTarget } from "./rules";
import { isTrusted } from "./poeden";

/**
 * Listings of the trade site, for the price check.
 *
 * GGG does not document these endpoints, so this is limited on purpose: only
 * the three routes that `tradeTarget` accepts, each one because the player
 * asked for a price. The answers go to the window and nowhere else; PoEden's
 * servers never see them.
 */
const PREFIX = "/trade-site/";
/** The session of the trade site in the overlay, where the player signs in */
const PARTITION = "persist:poeden-trade";
const MAX_BODY = 64 * 1024;
const TIMEOUT_MS = 15_000;

export class TradeApi {
  constructor(
    server: Server,
    private logger: Logger,
  ) {
    server.addListener("request", (req, res) => {
      if (!req.url?.startsWith(PREFIX)) return;
      this.handle(req, res).catch((e: Error) => {
        this.logger.write(`error [Trade] ${e.message}`);
        if (res.headersSent) res.end();
        else res.writeHead(502).end();
      });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const url = tradeTarget(req.method!, req.url!.slice(PREFIX.length));
    if (!isTrusted(req) || !url) {
      res.writeHead(isTrusted(req) ? 404 : 403, {
        "content-type": "application/json",
      });
      res.end(
        JSON.stringify({ error: { message: "The overlay refused it." } }),
      );
      return;
    }
    const response = await session.fromPartition(PARTITION).fetch(url, {
      method: req.method,
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        // It names this app.
        "User-Agent": app.userAgentFallback,
      },
      body: req.method === "POST" ? await readBody(req) : undefined,
      credentials: "include",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const headers: Record<string, string> = {
      "content-type": response.headers.get("content-type") ?? "text/plain",
      "cache-control": "no-store",
    };
    response.headers.forEach((value, name) => {
      if (/^(x-rate-limit-|retry-after$)/i.test(name)) headers[name] = value;
    });
    res.writeHead(response.status, headers);
    res.end(await response.text());
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > MAX_BODY) throw new Error("The search is too long.");
  }
  return body;
}
