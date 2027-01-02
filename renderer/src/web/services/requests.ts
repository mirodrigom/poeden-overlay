import { computed, readonly, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "@/web/Config";
import { poeden, PoedenError, usePoedenAccount } from "@/web/background/Poeden";
import type { Service } from "./services";
import { inviteToParty, useWhispers } from "./whispers";

type Price = Service["price"];

/** Somebody asks for a service of the player. */
export interface ReceivedRequest {
  id: string;
  service: string;
  price: Price;
  realm: string;
  league: string | null;
  answer: "accepted" | "busy" | null;
  ageSeconds: number;
  buyer: {
    character: string | null;
    vouches: number;
    positive: number;
    negative: number;
  };
}

export type RequestState = "sent" | "delivered" | "accepted" | "busy";

export interface SentRequest {
  id: string;
  serviceId: string | null;
  service: string;
  message: string;
  state: RequestState;
  ageSeconds: number;
}

export interface OwnService {
  id: string;
  title: string;
  price: Price;
  realm: string;
  league: string;
  /** Why nobody sees it, until it is renewed in PoEden */
  hidden: "away" | "expired" | null;
}

export interface Requests {
  received: ReceivedRequest[];
  sent: SentRequest[];
  services: OwnService[];
  muted: number;
  /** Of the player. Missing in old answers of PoEden */
  region?: string | null;
  pollSeconds: number;
}

/** After this, a request is only in the list. */
export const NOTICE_SECONDS = 5 * 60;
/** Without an answer after this, the whisper is the way. */
export const NO_ANSWER_SECONDS = 5 * 60;
const MAX_NOTICES = 3;
const REPLY_MS = 20_000;
/** The game can be in the background, but not closed since long ago. */
const PLAYING_MS = 10 * 60_000;
const RETRY_SECONDS = 60;
/** PoEden without this, or a key that cannot do it */
const UNAVAILABLE_SECONDS = 30 * 60;

export function waitingFor(
  received: readonly ReceivedRequest[],
  closed: ReadonlySet<string>,
): ReceivedRequest[] {
  return received.filter(
    ({ id, answer, ageSeconds }) =>
      !answer && ageSeconds < NOTICE_SECONDS && !closed.has(id),
  );
}

/** Requests of the player that were answered since the last time */
export function newReplies(
  before: readonly SentRequest[],
  now: readonly SentRequest[],
): SentRequest[] {
  const states = new Map(before.map(({ id, state }) => [id, state]));
  return now.filter(
    ({ id, state }) =>
      (state === "accepted" || state === "busy") &&
      states.has(id) &&
      states.get(id) !== state,
  );
}

/** A request keeps its id when the buyer asks again later. */
export function askedAgain(
  before: readonly ReceivedRequest[],
  now: readonly ReceivedRequest[],
): string[] {
  const ages = new Map(before.map(({ id, ageSeconds }) => [id, ageSeconds]));
  return now
    .filter(({ id, ageSeconds }) => ageSeconds < (ages.get(id) ?? Infinity))
    .map(({ id }) => id);
}

export const needsWhisper = ({ state, ageSeconds }: SentRequest) =>
  (state === "sent" || state === "delivered") &&
  ageSeconds >= NO_ANSWER_SECONDS;

/** Two short notes, so that it does not need a file */
function playSound() {
  const audio = new AudioContext();
  const volume = audio.createGain();
  volume.connect(audio.destination);
  volume.gain.setValueAtTime(0.12, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.6);
  [660, 880].forEach((frequency, i) => {
    const note = audio.createOscillator();
    note.frequency.value = frequency;
    note.connect(volume);
    note.start(audio.currentTime + i * 0.14);
    note.stop(audio.currentTime + 0.6);
    if (i === 1) note.onended = () => audio.close();
  });
}

export const useServiceRequests = createGlobalState(() => {
  const account = usePoedenAccount();
  const data = shallowRef<Requests | null>(null);
  const error = shallowRef("");
  /** False with a PoEden that does not have requests yet */
  const isSupported = shallowRef(true);
  /** Notices that the player closed */
  const closed = shallowRef<ReadonlySet<string>>(new Set());
  const replies = shallowRef<SentRequest[]>([]);
  const heard = new Set<string>();
  /** In a browser tab there is no game: it only asks when its list is open. */
  const isPlaying = shallowRef(false);
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;
  let syncId = 0;

  /** Being connected is not enough: the overlay can open with the computer. */
  function setPlaying(isFocused: boolean) {
    clearTimeout(stopTimer);
    if (isFocused) {
      isPlaying.value = true;
    } else {
      stopTimer = setTimeout(() => {
        isPlaying.value = false;
      }, PLAYING_MS);
    }
  }

  function syncIn(seconds: number) {
    clearTimeout(nextTimer);
    if (!isPlaying.value || !account.connected.value) return;
    nextTimer = setTimeout(sync, seconds * 1000);
  }

  async function sync() {
    if (!account.connected.value) return;
    clearTimeout(nextTimer);
    const id = ++syncId;
    // Looking at the list without playing does not make the seller available.
    const quiet = AppConfig().requests.quiet || !isPlaying.value;
    try {
      const now = await poeden<Requests>(
        "requests/sync",
        {},
        { method: "POST", body: JSON.stringify({ quiet }) },
      );
      // A newer one is on its way, or the account changed.
      if (id !== syncId) return;
      addReplies(newReplies(data.value?.sent ?? [], now.sent));
      const again = askedAgain(data.value?.received ?? [], now.received);
      for (const id of again) heard.delete(id);
      closed.value = new Set(
        [...closed.value].filter((_) => !again.includes(_)),
      );
      data.value = now;
      error.value = "";
      isSupported.value = true;
      syncIn(now.pollSeconds);
    } catch (e) {
      if (id !== syncId) return;
      error.value = (e as Error).message;
      const status = e instanceof PoedenError ? e.status : 0;
      if (status === 404) isSupported.value = false;
      syncIn(
        [401, 403, 404, 426].includes(status)
          ? UNAVAILABLE_SECONDS
          : RETRY_SECONDS,
      );
    }
  }

  function addReplies(added: SentRequest[]) {
    if (!added.length) return;
    replies.value = [...replies.value, ...added];
    if (AppConfig().requests.sound) playSound();
    setTimeout(() => {
      replies.value = replies.value.filter((reply) => !added.includes(reply));
    }, REPLY_MS);
  }

  const notices = computed(() =>
    AppConfig().requests.quiet || !isPlaying.value
      ? []
      : waitingFor(data.value?.received ?? [], closed.value).slice(
          0,
          MAX_NOTICES,
        ),
  );

  watch(notices, (notices) => {
    const added = notices.filter(({ id }) => !heard.has(id));
    for (const { id } of added) heard.add(id);
    if (added.length && AppConfig().requests.sound) playSound();
  });
  watch([isPlaying, account.connected], ([isPlaying, isConnected]) => {
    if (!isConnected) {
      ++syncId;
      clearTimeout(nextTimer);
      data.value = null;
      replies.value = [];
      error.value = "";
    } else if (isPlaying) {
      sync();
    }
  });
  watch(
    () => AppConfig().requests.quiet,
    () => sync(),
  );

  function close(id: string) {
    closed.value = new Set([...closed.value, id]);
  }

  /** One click: it answers in PoEden and, if it is a yes, invites the player. */
  async function answer(
    request: ReceivedRequest,
    answer: "accepted" | "busy" | "mute",
  ) {
    await poeden(
      `requests/${request.id}/answer`,
      {},
      { method: "POST", body: JSON.stringify({ answer }) },
    );
    close(request.id);
    const { character } = request.buyer;
    if (answer === "accepted" && character) {
      inviteToParty(character);
    }
    sync();
    useWhispers().load();
  }

  async function unmuteAll() {
    await poeden("requests/mutes", {}, { method: "DELETE" });
    await sync();
  }

  return {
    data: readonly(data),
    error: readonly(error),
    isSupported: readonly(isSupported),
    notices,
    replies: readonly(replies),
    hasNotices: computed(
      () => notices.value.length > 0 || replies.value.length > 0,
    ),
    setPlaying,
    sync,
    close,
    answer,
    unmuteAll,
  };
});
