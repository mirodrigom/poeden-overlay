import { expect, it } from "vitest";
import { priceAge } from "@/web/price-check/compact-price";

const now = Date.parse("2027-01-01T12:00:00Z");

it.each([
  ["2027-01-01T11:47:30Z", 12],
  ["2027-01-01T11:59:50Z", 1],
  // The clock of the player can be behind
  ["2027-01-01T12:05:00Z", 1],
  ["nonsense", undefined],
  [null, undefined],
  [undefined, undefined],
])("age of a price from %s", (fetchedAt, minutes) => {
  expect(priceAge(fetchedAt, now)).toBe(minutes);
});
