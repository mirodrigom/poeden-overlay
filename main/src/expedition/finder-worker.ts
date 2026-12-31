/** It can take seconds, and the keys and the window have to work meanwhile. */
import { parentPort, workerData } from "node:worker_threads";
import type { Picture } from "../temple/recognize";
import type { FinderMessage } from "./FinderThread";
import { ScreenFinder } from "./find-on-screen";

const port = parentPort!;
const send = (message: FinderMessage) => {
  port.postMessage(message);
};
const finder = new ScreenFinder(workerData as string);

port.on("message", (picture: Picture) => {
  finder
    .find(picture, (box) => {
      send({ type: "found", box });
    })
    .then(
      (result) => {
        send({ type: "result", result });
      },
      (e: unknown) => {
        send({ type: "error", message: (e as Error).message });
      },
    );
});
