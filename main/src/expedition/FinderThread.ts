import path from "node:path";
import { Worker } from "node:worker_threads";
import type { ExpeditionReadResult, RemnantOnScreen } from "../../../ipc/types";
import type { Picture } from "../temple/recognize";

export type FinderMessage =
  | { type: "found"; box: RemnantOnScreen["box"] }
  | { type: "result"; result: ExpeditionReadResult }
  | { type: "error"; message: string };

/** `ScreenFinder` in another thread. It takes one picture at a time. */
export class FinderThread {
  private worker?: Worker;

  constructor(private dir: string) {}

  /** Loads the pictures of the items, so they are ready for the first time. */
  start() {
    if (this.worker) return this.worker;
    const worker = new Worker(path.join(__dirname, "finder.js"), {
      workerData: this.dir,
    });
    const forget = () => {
      if (this.worker === worker) this.worker = undefined;
    };
    worker.on("error", forget);
    worker.on("exit", forget);
    // It does not keep the app open.
    worker.unref();
    this.worker = worker;
    return worker;
  }

  async find(
    picture: Picture,
    onFound: (box: RemnantOnScreen["box"]) => void,
  ): Promise<ExpeditionReadResult> {
    const worker = this.start();
    return await new Promise((resolve, reject) => {
      const finish = (action: () => void) => {
        worker.off("message", onMessage);
        worker.off("error", onError);
        worker.off("exit", onExit);
        action();
      };
      const onMessage = (message: FinderMessage) => {
        if (message.type === "found") {
          onFound(message.box);
        } else if (message.type === "result") {
          finish(() => {
            resolve(message.result);
          });
        } else {
          onError(new Error(message.message));
        }
      };
      const onError = (e: Error) => {
        finish(() => {
          reject(e);
        });
      };
      const onExit = () => {
        onError(new Error("The thread that reads the screen ended"));
      };
      worker.on("message", onMessage);
      worker.on("error", onError);
      worker.on("exit", onExit);
      worker.postMessage(picture);
    });
  }
}
