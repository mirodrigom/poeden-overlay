import type {
  IpcEvent,
  IpcEventPayload,
  UpdateInfo,
  HostState,
} from "@ipc/types";
import { shallowRef } from "vue";
import Sockette from "sockette";

class HostTransport {
  private evBus = new EventTarget();
  private socket!: Sockette;
  logs = shallowRef("");
  version = shallowRef("0.0.00000");
  updateInfo = shallowRef<UpdateInfo>({ state: "initial" });
  /** Title of the game that the app looks for since it started */
  trackedTitle?: string;

  async init() {
    this.onEvent("MAIN->CLIENT::log-entry", (entry) => {
      this.logs.value += entry.message;
    });
    this.onEvent("MAIN->CLIENT::updater-state", (info) => {
      this.updateInfo.value = info;
    });
    await new Promise((resolve) => {
      this.socket = new Sockette(`ws://${window.location.host}/events`, {
        onmessage: (e) => {
          this.selfDispatch(JSON.parse(e.data));
        },
        onopen: resolve,
      });
    });
  }

  selfDispatch(event: IpcEvent) {
    this.evBus.dispatchEvent(
      new CustomEvent(event.name, {
        detail: event.payload,
      }),
    );
  }

  sendEvent(event: IpcEvent) {
    this.socket.send(JSON.stringify(event));
  }

  onEvent<Name extends IpcEvent["name"]>(
    name: Name,
    cb: (payload: IpcEventPayload<Name>) => void,
  ): AbortController {
    const controller = new AbortController();
    if (!this.isElectron && name.startsWith("MAIN->OVERLAY")) {
      return controller;
    }

    this.evBus.addEventListener(
      name,
      (e) => {
        cb((e as CustomEvent<IpcEventPayload<Name>>).detail);
      },
      { signal: controller.signal },
    );
    return controller;
  }

  async getConfig(): Promise<string | null> {
    const response = await fetch("/config");
    const config = (await response.json()) as HostState;
    // TODO: refactor this
    this.version.value = config.version;
    this.updateInfo.value = config.updater;
    this.trackedTitle = config.trackedTitle;
    return config.contents;
  }

  async importFile(file: File): Promise<string> {
    const response = await fetch(`/uploads/${file.name}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
    const body = (await response.json()) as { name: string };
    return body.name;
  }

  /** `path` is `key` or `api/<route>`; see main/src/poeden.ts */
  async poeden(path: string, init?: RequestInit): Promise<Response> {
    return await window.fetch(`/poeden/${path}`, init);
  }

  /** `path` is `<host>/<route>`; see main/src/trade.ts */
  async tradeSite(path: string, init?: RequestInit): Promise<Response> {
    return await window.fetch(`/trade-site/${path}`, init);
  }

  /** `tool` is one of those in main/src/rules.ts. */
  async pob(tool: string, port: number, args: object): Promise<Response> {
    return await window.fetch(`/pob/${tool}?port=${port}`, {
      method: "POST",
      body: JSON.stringify(args),
    });
  }

  /** What it answers is a `PobAppInfo`; see main/src/pob-app.ts */
  async pobApp(action?: string, port?: number): Promise<Response> {
    return action
      ? await window.fetch(`/pob-app/${action}?port=${port}`, {
          method: "POST",
        })
      : await window.fetch("/pob-app");
  }

  /** See main/src/host-files/StashHistoryStore.ts */
  async stashHistory(league: string, init?: RequestInit): Promise<Response> {
    return await window.fetch(
      `/stash-history?league=${encodeURIComponent(league)}`,
      init,
    );
  }

  /** The window of the app for using the panel without the game */
  get isPanelWindow() {
    return window.location.hash.startsWith("#window");
  }

  /** The player chose the comparison in the installer. It is only true once. */
  takeBuildSetup(): boolean {
    if (window.location.hash !== "#window-build") return false;
    window.location.hash = "#window";
    return true;
  }

  get isElectron() {
    return navigator.userAgent.includes("Electron");
  }
}

export const MainProcess = new HostTransport();
export const Host = MainProcess;
