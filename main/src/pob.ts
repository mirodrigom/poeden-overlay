import type { IncomingMessage, Server, ServerResponse } from "http";
import { promises as fs } from "fs";
import path from "path";
import { app } from "electron";
import type { Logger } from "./RemoteLogger";
import { isTrusted } from "./poeden";
import { readReply, type PobReply } from "./pob-reply";
import { pobTarget } from "./rules";

/**
 * Asks PoB Redux (https://pobredux.com) about the build that the player has
 * open in it, through the server that it has for other programs. It only
 * listens on this computer, and the player turns it on. Only the questions
 * that `pobTarget` accepts are asked, and none of them changes the build.
 */
const PREFIX = "/pob/";
const PROTOCOL = "2026-07-28";
const MAX_BODY = 64 * 1024;
/** The first comparison calculates the whole build. */
const TIMEOUT_MS = 20_000;

type Answer = PobReply | { status: "unavailable" };

export class PobApi {
  /** PoB Redux writes it when its server is turned on for the first time. */
  private readonly tokenPath = path.join(
    app.getPath("appData"),
    "dev.pobredux.desktop",
    "mcp-token",
  );

  constructor(
    server: Server,
    private logger: Logger,
  ) {
    server.addListener("request", (req, res) => {
      if (!req.url?.startsWith(PREFIX)) return;
      this.handle(req, res).catch((e: Error) => {
        this.logger.write(`error [PoB] ${e.message}`);
        if (res.headersSent) res.end();
        else send(res, 502, { status: "unavailable" });
      });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const target = pobTarget(req.method!, req.url!.slice(PREFIX.length));
    if (!isTrusted(req) || !target) {
      send(res, isTrusted(req) ? 404 : 403, { status: "unavailable" });
      return;
    }
    const args: unknown = JSON.parse((await readBody(req)) || "{}");
    send(res, 200, await this.ask(target.tool, target.port, args));
  }

  private async ask(
    tool: string,
    port: number,
    args: unknown,
  ): Promise<Answer> {
    let response: Response;
    try {
      const token = (await fs.readFile(this.tokenPath, "utf8")).trim();
      // The one of Node: it does not use the proxy of the system.
      response = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
          "Accept": "application/json, text/event-stream",
          "Mcp-Protocol-Version": PROTOCOL,
          "Mcp-Method": "tools/call",
          "Mcp-Name": tool,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: tool,
            arguments: args,
            _meta: {
              "io.modelcontextprotocol/protocolVersion": PROTOCOL,
              "io.modelcontextprotocol/clientInfo": {
                name: "poeden-overlay",
                version: app.getVersion(),
              },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
        // The token must not go anywhere else.
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return { status: "unavailable" };
    }
    if (!response.ok) {
      this.logger.write(`error [PoB] ${tool} answered ${response.status}`);
      return { status: "unavailable" };
    }
    return readReply(await response.text());
  }
}

function send(res: ServerResponse, status: number, body: Answer) {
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
    if (body.length > MAX_BODY) throw new Error("The item is too long.");
  }
  return body;
}
