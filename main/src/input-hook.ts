import type { EventEmitter } from "node:events";

/**
 * uiohook-napi closes the whole app when a listener throws, so the errors are
 * written to the log instead. Each one only once: the mouse moves a lot.
 */
export function catchListenerErrors(
  hook: EventEmitter,
  log: (message: string) => void,
) {
  const emit = hook.emit.bind(hook);
  const seen = new Set<string>();
  hook.emit = (...args: Parameters<typeof emit>) => {
    try {
      return emit(...args);
    } catch (e) {
      const message = (e as Error)?.stack ?? String(e);
      if (!seen.has(message)) {
        seen.add(message);
        log(`error [Input] ${String(args[0])}: ${message}`);
      }
      return true;
    }
  };
}
