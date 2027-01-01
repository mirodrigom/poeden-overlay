import { describe, expect, it } from "vitest";
import { PLANNER_URL, siteUrl } from "@/web/temple/planner";

describe("link to the planner on the site", () => {
  it("carries the temple", () => {
    expect(siteUrl("/temple?b=AQA&h=garrison&m=upgrade")).toBe(
      `${PLANNER_URL}?b=AQA&h=garrison&m=upgrade`,
    );
  });

  it.each([
    undefined,
    null,
    "",
    "https://example.com/temple?b=AQA",
    "//example.com/temple",
    "/settings",
    "javascript:alert(1)",
  ])("opens the planner without a temple for %s", (path) => {
    expect(siteUrl(path)).toBe(PLANNER_URL);
  });
});
