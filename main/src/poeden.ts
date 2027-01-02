import type { IncomingMessage, Server, ServerResponse } from "http";
import { promises as fs } from "fs";
import path from "path";
import { app, net, safeStorage } from "electron";
import type { Logger } from "./RemoteLogger";
import { howToGetByName } from "./item-details";
import { isAllowedRoute, isOwnPage } from "./rules";

/**
 * The way out to PoEden for the UI. It is not a generic proxy: `/poeden/api/*`
 * reaches a fixed list of routes, `/poeden/item-details` one file of the site,
 * and nothing else. Listings of the trade site go through `trade.ts`.
 */
const BASE_URL = (process.env.POEDEN_URL ?? "https://poeden.com").replace(
  /\/+$/,
  "",
);
const API_PREFIX = "/poeden/api/";
const KEY_PATTERN = /^poeden_[\w-]{43}$/;
const ITEM_DETAILS = "/assets/poe/items/poe2/details.json";
const TIMEOUT_MS = 15_000;

export function isTrusted(req: IncomingMessage): boolean {
  return isOwnPage(req.headers, {
    devServerUrl: process.env.VITE_DEV_SERVER_URL,
    // `--listen` is an explicit choice to serve other devices of the network.
    isListenPublic: process.argv.some((arg) => arg.startsWith("--listen")),
  });
}

export class PoedenApi {
  private key: string | null = null;
  private readonly keyPath = path.join(
    app.getPath("userData"),
    "apt-data",
    "poeden-key",
  );

  private readonly ready: Promise<void>;
  private itemDetails: Record<string, string[]> | null = null;

  constructor(
    server: Server,
    private logger: Logger,
  ) {
    this.ready = this.loadKey();
    server.addListener("request", (req, res) => {
      if (!req.url?.startsWith("/poeden/")) return;
      this.handle(req, res).catch((e: Error) => {
        this.logger.write(`error [PoEden] ${e.message}`);
        sendJson(res, 502, { message: "PoEden could not be reached." });
      });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    if (!isTrusted(req)) {
      sendJson(res, 403, { message: "Forbidden" });
      return;
    }
    await this.ready;

    if (req.url === "/poeden/key") {
      await this.handleKey(req, res);
      return;
    }

    if (req.url === "/poeden/item-details" && req.method === "GET") {
      this.itemDetails ??= await this.fetchItemDetails();
      sendJson(res, 200, { data: this.itemDetails });
      return;
    }

    const url = new URL(req.url!, "http://localhost");
    const apiPath = url.pathname.slice(API_PREFIX.length);
    if (
      !url.pathname.startsWith(API_PREFIX) ||
      !isAllowedRoute(req.method!, apiPath)
    ) {
      sendJson(res, 404, { message: "Not found" });
      return;
    }
    if (!this.key) {
      sendJson(res, 401, { message: "Connect your PoEden account first." });
      return;
    }
    const response = await this.request(
      req.method!,
      `${apiPath}${url.search}`,
      this.key,
      req.method === "POST" ? await readBody(req) : "",
    );
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "cache-control": "no-store",
    };
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) headers["retry-after"] = retryAfter;
    res.writeHead(response.status, headers);
    res.end(await response.text());
  }

  /** The page can set, check and remove the key, but never read it back. */
  private async handleKey(req: IncomingMessage, res: ServerResponse) {
    if (req.method === "GET") {
      sendJson(res, 200, { data: { connected: this.key != null } });
    } else if (req.method === "DELETE") {
      this.key = null;
      await fs.rm(this.keyPath, { force: true });
      sendJson(res, 200, { data: { connected: false } });
    } else if (req.method === "PUT") {
      const key = (await readBody(req)).trim();
      if (!KEY_PATTERN.test(key)) {
        sendJson(res, 400, { message: "This is not a PoEden API key." });
        return;
      }
      const response = await this.request("GET", "me", key);
      if (!response.ok) {
        res.writeHead(response.status, { "content-type": "application/json" });
        res.end(await response.text());
        return;
      }
      this.key = key;
      sendJson(res, 200, {
        data: { connected: true, saved: await this.saveKey(key) },
      });
    } else {
      sendJson(res, 405, { message: "Method not allowed" });
    }
  }

  /** Public data of the site, so it goes without the key */
  private async fetchItemDetails() {
    const response = await net.fetch(BASE_URL + ITEM_DETAILS, {
      headers: { "User-Agent": `poeden-overlay/${app.getVersion()}` },
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Item details answered ${response.status}`);
    }
    return howToGetByName(await response.json());
  }

  private async request(
    method: string,
    apiPath: string,
    key: string,
    body = "",
  ) {
    return await net.fetch(`${BASE_URL}/api/v1/${apiPath}`, {
      method,
      headers: {
        "Authorization": `Bearer ${key}`,
        "User-Agent": `poeden-overlay/${app.getVersion()}`,
        "Accept": "application/json",
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { body }),
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }

  private async loadKey() {
    try {
      const encrypted = await fs.readFile(this.keyPath);
      const key = safeStorage.decryptString(encrypted);
      if (KEY_PATTERN.test(key)) this.key = key;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
        this.logger.write("error [PoEden] The saved key could not be read.");
      }
    }
  }

  /** Without a system keyring the key lasts until the app closes. */
  private async saveKey(key: string): Promise<boolean> {
    const isProtected =
      safeStorage.isEncryptionAvailable() &&
      (process.platform !== "linux" ||
        safeStorage.getSelectedStorageBackend() !== "basic_text");
    if (!isProtected) return false;
    await fs.mkdir(path.dirname(this.keyPath), { recursive: true });
    await fs.writeFile(this.keyPath, safeStorage.encryptString(key), {
      mode: 0o600,
    });
    return true;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > 256) return "";
  }
  return body;
}
