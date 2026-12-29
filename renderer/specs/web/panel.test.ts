import { describe, expect, it } from "vitest";
import "@specs/vitest.setup";
import { existsSync } from "node:fs";
import type { ImageStripWidget, Widget } from "@/web/overlay/widgets";
import {
  cheatSheetUrl,
  currentCheatSheet,
  listCheatSheets,
} from "@/web/panel/cheat-sheets";
import { PANEL_TABS, syncHostedWidgets, tabOf } from "@/web/panel/tabs";
import { inCurrencies } from "@/web/price-check/compact-price";

function widget(wmType: string, over: Partial<ImageStripWidget> = {}): Widget {
  return {
    wmId: 1,
    wmType,
    wmTitle: "",
    wmWants: "hide",
    wmZorder: null,
    wmFlags: [],
    ...over,
  } as Widget;
}

describe("panel tabs", () => {
  it("shows the widgets of one tab, and leaves the windows alone", () => {
    const widgets = [
      widget("services", { wmWants: "show" }),
      widget("temple"),
      widget("price-check", { wmWants: "show" }),
      widget("settings"),
    ];
    syncHostedWidgets(widgets, "temple");
    expect(widgets.map((w) => w.wmWants)).toEqual([
      "hide",
      "show",
      "show",
      "hide",
    ]);
  });

  it("does not host what needs a window of its own", () => {
    expect(tabOf("stash-search")).toBe("search");
    for (const type of ["panel", "price-check", "item-check", "settings"]) {
      expect(tabOf(type), type).toBeUndefined();
    }
  });

  it("has an image for every tab", () => {
    for (const { icon } of PANEL_TABS) {
      expect(existsSync(`public${icon}`), icon).toBe(true);
    }
  });
});

describe("cheat sheets", () => {
  const widgets = [
    widget("image-strip", { wmId: 1, images: [{ id: 1, url: "a.png" }] }),
    widget("services"),
    widget("image-strip", { wmId: 2, images: [{ id: 1, url: "b.png" }] }),
  ];

  it("joins the images of all the strips", () => {
    expect(listCheatSheets(widgets)).toEqual([
      { id: 1, url: "a.png", stripId: 1 },
      { id: 1, url: "b.png", stripId: 2 },
    ]);
  });

  it("falls back to the first one when the chosen one is gone", () => {
    expect(currentCheatSheet(widgets, "b.png")?.url).toBe("b.png");
    expect(currentCheatSheet(widgets, "gone.png")?.url).toBe("a.png");
    expect(currentCheatSheet([], "b.png")).toBeUndefined();
  });

  it("tells uploaded images from the ones of the app", () => {
    const hash = "0123456789abcdef0123456789abcdef.png";
    expect(cheatSheetUrl(hash)).toBe(`/uploads/${hash}`);
    expect(cheatSheetUrl("a.png")).toMatch(/images\/a\.png$/);
  });
});

describe("price in currencies", () => {
  const rates = { exalted: 400, chaos: 36 };

  it("puts first the one that is easier to read", () => {
    expect(inCurrencies(2, rates)).toEqual([
      { amount: 2, currency: "divine" },
      { amount: 800, currency: "exalted" },
    ]);
    expect(inCurrencies(0.25, rates)[0]).toEqual({
      amount: 100,
      currency: "exalted",
    });
  });

  it("leaves out fractions of a divine that say nothing", () => {
    expect(inCurrencies(0.01, rates)).toHaveLength(1);
  });

  it("uses chaos without a rate for exalted, or only divines", () => {
    expect(inCurrencies(2, { exalted: 0, chaos: 36 })[1].currency).toBe(
      "chaos",
    );
    expect(inCurrencies(2, {})).toEqual([{ amount: 2, currency: "divine" }]);
  });
});
