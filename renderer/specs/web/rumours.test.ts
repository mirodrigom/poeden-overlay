import { describe, expect, it } from "vitest";
import en from "../../public/data/en/app_i18n.json";
import es from "../../public/data/es/app_i18n.json";
import { chooseStars, ISLANDS, rateRumours } from "@/web/rumours/rumours";

const TEXTS = [
  "It's dry at least...",
  "Unknown ruins...",
  "Somethin' fishy...",
];
const noPrice = () => undefined;

describe("rateRumours", () => {
  it("says which one is best", () => {
    expect(rateRumours(TEXTS, {}, noPrice).map((r) => r.isBest)).toEqual([
      false,
      true,
      false,
    ]);
  });
  it("uses the stars of the player first", () => {
    const rated = rateRumours(TEXTS, { "It's dry at least...": 5 }, noPrice);
    expect(rated.map((r) => r.isBest)).toEqual([true, false, false]);
  });
  it("has no best one when all are the same, or there is only one", () => {
    const same = rateRumours(["Sulphite!", "Cold as ice..."], {}, noPrice);
    expect(same.some((r) => r.isBest)).toBe(false);
    expect(rateRumours(["Sulphite!", null], {}, noPrice)[0].isBest).toBe(false);
  });
  it("keeps the place of the ones that were not recognized", () => {
    const [first] = rateRumours([null, "Sulphite!"], {}, noPrice);
    expect(first).toMatchObject({ island: null, isBest: false });
  });
  it("shows the most valuable thing that has a price", () => {
    const prices: Record<string, number> = {
      "Uhtred's Omen": 13,
      "Uhtred's Augury": 27,
    };
    const [{ drop }] = rateRumours(
      ["Origin of the fall..."],
      {},
      (name) => prices[name],
    );
    expect(drop).toEqual({ name: "Uhtred's Augury", value: 27 });
  });
});

it("puts back the stars of PoEden with the same star again", () => {
  const own = {};
  chooseStars(own, "Sulphite!", 2);
  expect(own).toEqual({ "Sulphite!": 2 });
  chooseStars(own, "Sulphite!", 2);
  expect(own).toEqual({});
});

it("says what each island has, in both languages", () => {
  expect(Object.keys(ISLANDS)).toHaveLength(20);
  for (const { about } of Object.values(ISLANDS)) {
    expect(en.rumours).toHaveProperty(about);
    expect(es.rumours).toHaveProperty(about);
  }
});
