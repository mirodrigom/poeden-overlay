import { describe, expect, it } from "vitest";
import { createSearchKeeper } from "@/web/price-check/trade/common";

const SITE = "https://www.pathofexile.com";

describe("the trade site inside the overlay", () => {
  it("goes back to the search once after signing in", () => {
    const shouldReopen = createSearchKeeper();
    expect(shouldReopen(`${SITE}/trade2/search/poe2/A?q=1`)).toBe(false);
    expect(shouldReopen(`${SITE}/login?redir=/trade2`)).toBe(false);
    expect(shouldReopen("https://steamcommunity.com/openid/login")).toBe(false);
    expect(shouldReopen(`${SITE}/login/steam?code=1`)).toBe(false);
    expect(shouldReopen(`${SITE}/trade2/search/poe2/A+B`)).toBe(true);
    expect(shouldReopen(`${SITE}/trade2/search/poe2/A%20B?q=1`)).toBe(false);
  });

  it("leaves the trade of PoE1, without a loop", () => {
    const shouldReopen = createSearchKeeper();
    expect(shouldReopen(`${SITE}/trade/search/Standard`)).toBe(true);
    expect(shouldReopen(`${SITE}/trade/search/Standard`)).toBe(false);
  });

  it("does not disturb a player who uses the page", () => {
    const shouldReopen = createSearchKeeper();
    expect(shouldReopen(`${SITE}/trade2/search/poe2/A/xyz`)).toBe(false);
    expect(shouldReopen(`${SITE}/trade2/exchange/poe2/A`)).toBe(false);
  });
});
