import { describe, expect, it } from "vitest";
import {
  askedAgain,
  needsWhisper,
  newReplies,
  waitingFor,
  type ReceivedRequest,
  type RequestState,
  type SentRequest,
} from "@/web/services/requests";
import { onlineFirst, type Service } from "@/web/services/services";

const received = (id: string, more: Partial<ReceivedRequest> = {}) =>
  ({ id, answer: null, ageSeconds: 10, ...more }) as ReceivedRequest;
const sent = (id: string, state: RequestState, ageSeconds = 10) =>
  ({ id, state, ageSeconds }) as SentRequest;

describe("requests for the seller", () => {
  it("shows the ones that wait, until they are old or closed", () => {
    const all = [
      received("new"),
      received("answered", { answer: "busy" }),
      received("old", { ageSeconds: 300 }),
      received("closed"),
    ];
    expect(waitingFor(all, new Set(["closed"])).map(({ id }) => id)).toEqual([
      "new",
    ]);
  });
});

it("notices when the same request is made again", () => {
  const before = [received("a", { ageSeconds: 400 }), received("b")];
  const now = [
    received("a", { ageSeconds: 3 }),
    received("b", { ageSeconds: 25 }),
  ];
  expect(askedAgain(before, now)).toEqual(["a"]);
});

describe("requests of the buyer", () => {
  it("says once that the seller answered", () => {
    const before = [sent("a", "sent"), sent("b", "accepted")];
    const now = [sent("a", "accepted"), sent("b", "accepted")];
    expect(newReplies(before, now).map(({ id }) => id)).toEqual(["a"]);
    expect(newReplies(now, now)).toEqual([]);
  });

  it("says nothing of what was answered before opening the overlay", () => {
    expect(newReplies([], [sent("a", "accepted")])).toEqual([]);
  });

  it("suggests the whisper after five minutes without an answer", () => {
    expect(needsWhisper(sent("a", "delivered", 299))).toBe(false);
    expect(needsWhisper(sent("a", "delivered", 300))).toBe(true);
    expect(needsWhisper(sent("a", "accepted", 300))).toBe(false);
  });
});

it("puts first who can answer now, and keeps the order", () => {
  const service = (id: string, presence?: "overlay" | "today") =>
    ({ id, seller: { presence } }) as Service;
  const all = [
    service("a", "today"),
    service("b", "overlay"),
    service("c"),
    service("d", "overlay"),
  ];
  expect(onlineFirst(all).map(({ id }) => id)).toEqual(["b", "d", "a", "c"]);
});
