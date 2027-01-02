import { readonly, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { Host } from "@/web/background/IPC";
import { poeden, PoedenError, usePoedenAccount } from "@/web/background/Poeden";
import type { RequestState } from "./requests";

/** Somebody who contacted the player */
export interface ReceivedWhisper {
  id: string;
  /** The character, or the account if they have not set one */
  player: string;
  /** The game can only whisper and invite characters. */
  character: string | null;
  about: string | null;
  confirmed: boolean;
  whisperedAt: number;
}

/** Somebody the player contacted */
export interface SentWhisper {
  id: string;
  player: string;
  about: string;
  message: string;
  state: RequestState;
  /** Once the other player accepts or confirms the trade */
  canRate: boolean;
  whisperedAt: number;
}

export const REPORT_REASONS = [
  "scam",
  "failed_service",
  "wrong_price",
  "afk_no_response",
  "rude_behavior",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface Whispers {
  received: ReceivedWhisper[];
  sent: SentWhisper[];
}

/** The first line for somebody who contacted the player, who sends it */
export function replyTo({ character, about }: ReceivedWhisper): string {
  const text = `@${character} Hi!${about ? ` About: ${about}` : ""} (PoEden)`;
  // A line break would be a second message.
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ");
}

export function inviteToParty(character: string) {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "invite-player", character },
  });
}

export function writeInChat(text: string) {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "write-whisper", text },
  });
}

/** Everyone the player has something open with, as in the bar of PoEden */
export const useWhispers = createGlobalState(() => {
  const account = usePoedenAccount();
  const data = shallowRef<Whispers | null>(null);
  const error = shallowRef("");
  /** False with a PoEden that does not have this list yet */
  const isSupported = shallowRef(true);
  let loadId = 0;

  async function load() {
    if (!account.connected.value) return;
    const id = ++loadId;
    try {
      const now = await poeden<Whispers>("requests");
      if (id !== loadId) return;
      data.value = now;
      error.value = "";
      isSupported.value = true;
    } catch (e) {
      if (id !== loadId) return;
      if (e instanceof PoedenError && e.status === 404) {
        isSupported.value = false;
      } else {
        error.value = (e as Error).message;
      }
    }
  }

  async function close(id: string, how: "confirm" | "decline" | "dismiss") {
    try {
      await poeden(`requests/${id}/${how}`, {}, { method: "POST" });
    } finally {
      // It could have been closed meanwhile.
      await load();
    }
  }

  /** PoEden knows who it is by the whisper. They are not told. */
  async function report(id: string, reason: ReportReason, details: string) {
    await poeden(
      `requests/${id}/report`,
      {},
      { method: "POST", body: JSON.stringify({ reason, details }) },
    );
  }

  watch(account.connected, () => {
    ++loadId;
    data.value = null;
    error.value = "";
  });

  return {
    data: readonly(data),
    error: readonly(error),
    isSupported: readonly(isSupported),
    load,
    confirm: (id: string) => close(id, "confirm"),
    decline: (id: string) => close(id, "decline"),
    dismiss: (id: string) => close(id, "dismiss"),
    report,
  };
});
