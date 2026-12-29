import { beforeEach, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createFilters } from "@/web/price-check/filters/create-item-filters";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions } from "@specs/helper";
import { tradeSiteLink } from "@/web/price-check/trade/common";
import { setupTests } from "@specs/vitest.setup";
import { HeartOfTheWell } from "@specs/Parser/items";

// FIXME: dont do integration here. change to creating item & passing in
describe("unrevealed mods count", () => {
  function unrevealedFilter(body: ReturnType<typeof createTradeRequest>) {
    return body.query.stats[0].filters.find(
      (f) => f.id === "pseudo.pseudo_number_of_unrevealed_mods",
    );
  }

  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("uses the count shown in the filter", () => {
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    const filters = createFilters(item, createTestCreateOptions());
    expect(filters.veiled?.value).toBe(5);
    expect(filters.veiled?.disabled).toBe(false);

    filters.veiled!.value = 2;
    const body = createTradeRequest(filters, [], item);
    expect(unrevealedFilter(body)?.value).toEqual({ min: 2 });
    expect(body.query.filters.misc_filters?.filters.veiled?.option).toBe(
      "true",
    );
  });

  it("drops the count when it is 0", () => {
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    const filters = createFilters(item, createTestCreateOptions());

    filters.veiled!.value = 0;
    const body = createTradeRequest(filters, [], item);
    expect(unrevealedFilter(body)).toBeUndefined();
    expect(body.query.filters.misc_filters?.filters.veiled?.option).toBe(
      "true",
    );
  });
});

describe("tradeSiteLink", () => {
  it("carries the whole search in the link", () => {
    const query = { query: { type: "Twig & Circlet #1", stats: [] } };
    const link = new URL(tradeSiteLink("search", "Rise of the Abyssal", query));

    expect(link.host).toBe("www.pathofexile.com");
    expect(link.pathname).toBe("/trade2/search/poe2/Rise%20of%20the%20Abyssal");
    expect(JSON.parse(link.searchParams.get("q")!)).toEqual(query);
  });
});
