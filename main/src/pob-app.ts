import type { IncomingMessage, Server, ServerResponse } from "http";
import { execFile, spawn } from "child_process";
import { createHash } from "crypto";
import { createWriteStream, existsSync, promises as fs } from "fs";
import { connect } from "net";
import path from "path";
import { once } from "events";
import { finished } from "stream/promises";
import { promisify } from "util";
import { app, net } from "electron";
import type { PobAppInfo } from "../../ipc/types";
import type { Logger } from "./RemoteLogger";
import { isTrusted } from "./poeden";
import {
  canInstallPob,
  cleanEnv,
  installLocation,
  pickInstaller,
  POB_REPO,
  portOf,
  withConnection,
  type PobInstaller,
} from "./pob-release";

/**
 * Downloads PoB Redux, a program of another author that the comparison with
 * the build needs, and opens it. Each step is a click of the player. It always
 * comes from the last release of its author, and is only opened if it is the
 * file that GitHub says it is.
 */
const ROUTE = "/pob-app";
const LATEST = `https://api.github.com/repos/${POB_REPO}/releases/latest`;
const LOOK_TIMEOUT_MS = 15_000;
/** Without any data. The whole download can take much longer. */
const STALL_MS = 30_000;
/** A program that closes before this did not start. */
const START_MS = 4000;
const UNINSTALL_KEY =
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PoB Redux";

/** The installer for Windows leaves it when the player asks for the comparison. */
const WANTED_FILE = "set-up-build";

const run = promisify(execFile);

export class PobApp {
  private step: PobAppInfo["step"] = "idle";
  private percent = 0;
  private found: PobInstaller | null = null;
  private download: AbortController | null = null;
  /** The port that it does not listen on, although it is open */
  private closedPort: number | null = null;

  /** Where anyone would look for it, as it also works without the overlay */
  private readonly appImage = path.join(
    app.getPath("home"),
    "Applications",
    "PoB-Redux.AppImage",
  );

  constructor(
    server: Server,
    private logger: Logger,
  ) {
    server.addListener("request", (req, res) => {
      if (!req.url?.startsWith(ROUTE)) return;
      this.handle(req, res).catch((e: Error) => {
        this.logger.write(`error [PoB Redux] ${e.message}`);
        if (res.headersSent) res.end();
        else res.writeHead(500).end();
      });
    });
    app.on("before-quit", () => this.download?.abort());
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    // With `--listen`, other devices can use the page, but not install here.
    const isHere = /^(::1|(::ffff:)?127\.)/.test(
      req.socket.remoteAddress ?? "",
    );
    if (!isTrusted(req) || !isHere) {
      res.writeHead(403).end();
      return;
    }
    const isBusy = this.step !== "idle" && this.step !== "failed";
    const [route] = req.url!.slice(ROUTE.length).split("?");
    const action = `${req.method} ${route}`;
    const port = portOf(req.url!);
    if (action === "POST /look" && !isBusy) await this.look();
    else if (action === "POST /install" && !isBusy) this.install(port);
    else if (action === "POST /cancel") this.download?.abort();
    else if (action === "POST /open") await this.open(port);
    else if (action !== "GET ") {
      res.writeHead(isBusy ? 409 : 404).end();
      return;
    }
    res.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(await this.info()));
  }

  private async info(): Promise<PobAppInfo> {
    if (this.closedPort && !(await isOpenWithout(this.closedPort))) {
      this.closedPort = null;
    }
    return {
      needsRestart: this.closedPort !== null,
      step: this.step,
      canInstall: canInstallPob(process.platform, process.arch),
      isInstalled: (await this.find()) !== null,
      percent: this.percent,
      found: this.found && {
        version: this.found.version,
        size: this.found.size,
      },
    };
  }

  private fail(e: unknown) {
    this.logger.write(`error [PoB Redux] ${(e as Error).message}`);
    this.step = "failed";
  }

  private async look() {
    this.step = "looking";
    try {
      const response = await net.fetch(LATEST, {
        headers: {
          "User-Agent": `poeden-overlay/${app.getVersion()}`,
          "Accept": "application/vnd.github+json",
        },
        credentials: "omit",
        signal: AbortSignal.timeout(LOOK_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
      this.found = pickInstaller(
        (await response.json()) as object,
        process.platform,
        process.arch,
      );
      if (!this.found) throw new Error("The release has no file to install.");
      this.step = "idle";
    } catch (e) {
      this.found = null;
      this.fail(e);
    }
  }

  private async install(port: number | null) {
    const { found } = this;
    if (!found) return;
    const isAppImage = process.platform === "linux";
    const file = isAppImage
      ? this.appImage
      : path.join(app.getPath("temp"), `poeden-${found.name}`);
    const part = `${file}.part`;
    const download = new AbortController();
    this.download = download;
    this.step = "downloading";
    this.percent = 0;
    try {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await this.save(found, part, download);
      if (isAppImage) await fs.chmod(part, 0o755);
      await fs.rename(part, file);
      this.logger.write(`info [PoB Redux] Downloaded v${found.version}`);
      if (isAppImage) {
        // It is installed anyway, and the page has a button to open it.
        await this.open(port).catch((e: Error) => {
          this.logger.write(`error [PoB Redux] ${e.message}`);
        });
      } else {
        this.step = "installing";
        const installer = spawn(file, [], {
          env: withConnection(process.env, port),
          stdio: "ignore",
        });
        await once(installer, "exit");
        await fs.rm(file, { force: true });
      }
      this.step = "idle";
      this.found = null;
    } catch (e) {
      await fs.rm(part, { force: true });
      if (download.signal.reason === undefined) this.fail(e);
      else this.step = download.signal.reason === "stalled" ? "failed" : "idle";
    } finally {
      this.download = null;
    }
  }

  private async save(
    { url, size, sha256 }: PobInstaller,
    part: string,
    download: AbortController,
  ) {
    const response = await net.fetch(url, {
      credentials: "omit",
      signal: download.signal,
    });
    if (!response.ok || !response.body) {
      throw new Error(`The download answered ${response.status}`);
    }
    const out = createWriteStream(part, { mode: 0o600 });
    const isSaved = finished(out);
    // It is awaited below; until then an error must not be "unhandled".
    isSaved.catch(() => {});
    const hash = createHash("sha256");
    const stall = setTimeout(() => {
      download.abort("stalled");
    }, STALL_MS);
    let received = 0;
    try {
      for await (const chunk of response.body) {
        stall.refresh();
        received += chunk.length;
        if (received > size) throw new Error("The file is too big.");
        hash.update(chunk);
        if (!out.write(chunk))
          await Promise.race([once(out, "drain"), isSaved]);
        this.percent = Math.floor((100 * received) / size);
      }
      out.end();
      await isSaved;
    } finally {
      clearTimeout(stall);
      out.destroy();
    }
    if (hash.digest("hex") !== sha256) {
      throw new Error("The file is not the one that was published.");
    }
  }

  private async open(port: number | null) {
    const file = await this.find();
    if (!file) return;
    if (port && (await isListening(port))) return;
    // It would open a second window. It is not closed from here, as the build
    // may have changes that are not saved.
    if (port && (await isRunning())) {
      this.closedPort = port;
      return;
    }
    const env = withConnection(cleanEnv(process.env), port);
    let isOpen = await starts(file, env);
    // Some systems cannot mount the file, and it has to extract itself.
    if (!isOpen && file.endsWith(".AppImage")) {
      isOpen = await starts(file, { ...env, APPIMAGE_EXTRACT_AND_RUN: "1" });
    }
    if (!isOpen) throw new Error(`${file} did not start.`);
  }

  private async find(): Promise<string | null> {
    const places: string[] = [];
    if (process.platform === "win32") {
      const query = ["query", UNINSTALL_KEY, "/v", "InstallLocation"];
      const folder = await run("reg", query).then(
        ({ stdout }) => installLocation(stdout),
        () => null,
      );
      if (folder) places.push(path.join(folder, "pob-redux.exe"));
    } else if (process.platform === "linux") {
      places.push(
        // From the packages of some distributions
        ...["/usr/bin", "/usr/local/bin"].map((dir) => `${dir}/pob-redux`),
        this.appImage,
      );
    } else if (process.platform === "darwin") {
      places.push("/Applications/PoB Redux.app/Contents/MacOS/pob-redux");
    }
    return places.find((place) => existsSync(place)) ?? null;
  }
}

/** Whether the player chose it in the installer. It is only true once. */
export async function takeWantedBuild(): Promise<boolean> {
  try {
    await fs.unlink(path.join(app.getPath("userData"), WANTED_FILE));
    return true;
  } catch {
    return false;
  }
}

async function isOpenWithout(port: number): Promise<boolean> {
  return !(await isListening(port)) && (await isRunning());
}

async function isListening(port: number): Promise<boolean> {
  return await new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port, timeout: 1000 });
    const end = (isOpen: boolean) => {
      socket.destroy();
      resolve(isOpen);
    };
    socket.on("connect", () => {
      end(true);
    });
    socket.on("timeout", () => {
      end(false);
    });
    socket.on("error", () => {
      end(false);
    });
  });
}

async function isRunning(): Promise<boolean> {
  try {
    if (process.platform === "win32") {
      const filter = ["/FI", "IMAGENAME eq pob-redux.exe", "/NH"];
      return (await run("tasklist", filter)).stdout.includes("pob-redux");
    }
    // It fails when there is none.
    await run("pgrep", ["-x", "pob-redux"]);
    return true;
  } catch {
    return false;
  }
}

async function starts(file: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  const child = spawn(file, [], { env, detached: true, stdio: "ignore" });
  child.unref();
  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(true);
    }, START_MS);
    const end = (isOk: boolean) => {
      clearTimeout(timer);
      resolve(isOk);
    };
    child.on("error", () => {
      end(false);
    });
    // With 0, the one that was already open got the focus.
    child.on("exit", (code) => {
      end(code === 0);
    });
  });
}
