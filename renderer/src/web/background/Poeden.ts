import { computed, shallowRef, readonly } from "vue";
import { createGlobalState } from "@vueuse/core";
import { Host } from "./IPC";

export class PoedenError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const UPDATE_REQUIRED = 426;
/** Who buys and who sells need the latest version, and PoEden checks it. */
const isUpdateRequired = shallowRef(false);
export const useUpdateRequired = () => readonly(isUpdateRequired);

function requireUpdate() {
  if (isUpdateRequired.value) return;
  isUpdateRequired.value = true;
  // So that the button to update is there, without waiting for the next check.
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "check-for-update" },
  });
}

async function unwrap<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as {
    data?: T;
    message?: string;
  } | null;
  if (response.status === UPDATE_REQUIRED) requireUpdate();
  if (!response.ok || body?.data === undefined) {
    throw new PoedenError(
      response.status,
      body?.message || `PoEden answered with an error (${response.status}).`,
    );
  }
  return body.data;
}

/** Calls PoEden's public API. The main process adds the key and limits the routes. */
export async function poeden<T>(
  path: string,
  query: Record<string, string | number> = {},
  init?: RequestInit,
): Promise<T> {
  const search = new URLSearchParams(
    Object.entries(query).map(([k, v]) => [k, String(v)]),
  ).toString();
  return await unwrap<T>(
    await Host.poeden(`api/${path}${search && `?${search}`}`, init),
  );
}

export const usePoedenAccount = createGlobalState(() => {
  const connected = shallowRef<boolean | null>(null);
  /** False when the system has no keyring: the key lasts until the app closes. */
  const isKeySaved = shallowRef(true);

  async function setKey(init?: RequestInit) {
    const data = await unwrap<{ connected: boolean; saved?: boolean }>(
      await Host.poeden("key", init),
    );
    connected.value = data.connected;
    isKeySaved.value = data.saved ?? true;
  }

  return {
    connected: readonly(connected),
    isKeySaved: readonly(isKeySaved),
    isDisconnected: computed(() => connected.value === false),
    load: async () => await setKey(),
    connect: async (key: string) => await setKey({ method: "PUT", body: key }),
    disconnect: async () => await setKey({ method: "DELETE" }),
  };
});
