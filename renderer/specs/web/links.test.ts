import { describe, expect, it } from "vitest";
import "@specs/vitest.setup";
import { readFileSync } from "node:fs";
import { LINK_GROUPS, linksOf } from "@/web/links/links";

describe("links", () => {
  it("shows the pages of the game that is chosen", () => {
    const urls = (game: "poe1" | "poe2") =>
      linksOf(game).flatMap(({ links }) => links.map(({ url }) => url));
    expect(urls("poe2")).toContain("https://poe2db.tw/us/");
    expect(urls("poe2")).not.toContain("https://poedb.tw/us/");
    expect(urls("poe1")).toContain("https://www.poelab.com");
    expect(urls("poe2")).not.toContain("https://www.poelab.com");
    for (const url of [...urls("poe1"), ...urls("poe2")]) {
      expect(url).toMatch(/^https:\/\//);
    }
  });

  it("describes every page and group", () => {
    for (const lang of ["en", "es"]) {
      const file = `public/data/${lang}/app_i18n.json`;
      const { links } = JSON.parse(readFileSync(file, "utf8"));
      for (const group of LINK_GROUPS) {
        expect(links[`group_${group.id}`], group.id).toBeTruthy();
        for (const { id } of group.links) {
          expect(links[`about_${id}`], `${lang} ${id}`).toBeTruthy();
        }
      }
    }
  });
});
