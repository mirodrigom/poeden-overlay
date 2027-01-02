import type { IncomingMessage, Server, ServerResponse } from "http";
import { promises as fs } from "fs";
import path from "path";
import { app } from "electron";
import type { Logger } from "../RemoteLogger";
import { isTrusted } from "../poeden";
import {
  addReading,
  isReading,
  parseHistory,
  type StashHistory,
} from "../stash-history";

/**
 * Keeps what the tabs of the stash were worth each time that the player read
 * them, in a file of this computer.
 */
const ROUTE = "/stash-history";
const MAX_BODY = 4096;

export class StashHistoryStore {
  private readonly file = path.join(
    app.getPath("userData"),
    "apt-data",
    "stash-history.json",
  );

  /** One change at a time: the overlay and the window of the panel share it. */
  private history: Promise<StashHistory>;

  constructor(
    server: Server,
    private logger: Logger,
  ) {
    this.history = this.load();
    server.addListener("request", (req, res) => {
      if (req.url?.split("?")[0] !== ROUTE) return;
      this.handle(req, res).catch((e: Error) => {
        this.logger.write(`error [Stash history] ${e.message}`);
        if (res.headersSent) res.end();
        else res.writeHead(500).end();
      });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const league = new URL(req.url!, "http://localhost").searchParams.get(
      "league",
    );
    if (!isTrusted(req) || !league) {
      res.writeHead(isTrusted(req) ? 400 : 403).end();
      return;
    }
    if (req.method === "POST") {
      const reading: unknown = JSON.parse(await readBody(req));
      if (!isReading(reading)) {
        res.writeHead(400).end();
        return;
      }
      const { at, tab, value } = reading;
      await this.change((history) => ({
        ...history,
        [league]: addReading(history[league] ?? [], { at, tab, value }),
      }));
    } else if (req.method === "DELETE") {
      await this.change((history) => {
        const { [league]: _, ...rest } = history;
        return rest;
      });
    } else if (req.method !== "GET") {
      res.writeHead(405).end();
      return;
    }
    res.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify((await this.history)[league] ?? []));
  }

  private async change(edit: (history: StashHistory) => StashHistory) {
    const before = this.history;
    const next = before.then(async (history) => {
      const edited = edit(history);
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      // Closing the app in the middle must not leave half a file.
      await fs.writeFile(`${this.file}.tmp`, JSON.stringify(edited));
      await fs.rename(`${this.file}.tmp`, this.file);
      return edited;
    });
    this.history = next.catch(async () => await before);
    await next;
  }

  private async load(): Promise<StashHistory> {
    let text: string;
    try {
      text = await fs.readFile(this.file, "utf8");
    } catch {
      return {};
    }
    try {
      return parseHistory(text);
    } catch {
      // The next reading would write over it.
      await fs.rename(this.file, `${this.file}.broken`).catch(() => {});
      this.logger.write("error [Stash history] The file could not be read.");
      return {};
    }
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > MAX_BODY) throw new Error("The reading is too long.");
  }
  return body;
}
