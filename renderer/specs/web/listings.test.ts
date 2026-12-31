import { beforeEach, describe, expect, it, vi } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { Host } from "@/web/background/IPC";
import { createFilters } from "@/web/price-check/filters/create-item-filters";
import {
  groupListings,
  searchKey,
  searchListings,
  toBulkListings,
  toListing,
  type ExchangeListing,
  type FetchedListing,
} from "@/web/price-check/trade/listings";
import { RequestLimit } from "@/web/price-check/trade/request-limit";
import { createTestCreateOptions } from "@specs/helper";
import { setupTests } from "@specs/vitest.setup";
import { HeartOfTheWell } from "@specs/Parser/items";

const limitHeaders = (rules: string, state: string) =>
  new Headers({
    "x-rate-limit-rules": "Ip",
    "x-rate-limit-ip": rules,
    "x-rate-limit-ip-state": state,
  });

describe("limits of the trade site", () => {
  it("waits before the request that would go over any of them", () => {
    const limit = new RequestLimit();
    limit.use(0);
    limit.update(200, limitHeaders("2:10:60,3:60:300", "1:10:0,1:60:0"), 0);
    expect(limit.delay(100)).toBe(0);
    limit.use(100);
    expect(limit.delay(200)).toBe(10_800);
    limit.use(11_000);
    expect(limit.delay(22_500)).toBe(38_500);
    expect(limit.delay(61_000)).toBe(0);
  });

  it("counts what the site knows and this window does not", () => {
    const limit = new RequestLimit();
    limit.use(0);
    limit.update(200, limitHeaders("5:10:60", "5:10:0"), 0);
    expect(limit.delay(1)).toBe(10_999);
  });

  it("does not take what was made minutes ago as made now", () => {
    const limit = new RequestLimit();
    limit.use(0);
    // After a restart: one now, and five more in the last 5 minutes
    limit.update(200, limitHeaders("5:10:60,8:300:600", "1:10:0,6:300:0"), 0);
    expect(limit.delay(100)).toBe(0);
    limit.use(100);
    expect(limit.delay(200)).toBe(0);
    limit.use(200);
    // They still count for the 5 minutes, from the latest that they could be.
    expect(limit.delay(300)).toBe(301_000 - 11_000 - 300);
  });

  it("stops for as long as the site says", () => {
    const limit = new RequestLimit();
    limit.update(429, new Headers({ "retry-after": "120" }), 0);
    expect(limit.delay(1000)).toBe(119_000);
    const other = new RequestLimit();
    other.update(200, limitHeaders("5:10:60", "6:10:45"), 0);
    expect(other.delay(0)).toBe(45_000);
  });
});

function fetched(id: string, seller: string, amount: number): FetchedListing {
  return {
    id,
    listing: {
      indexed: "2026-12-29T00:00:00Z",
      fee: 100,
      price: { amount, currency: "exalted" },
      account: { name: seller, online: null },
      whisper: "@Ana hi",
    },
    item: {
      ilvl: 82,
      runeMods: ["36% increased [Physical] Damage"],
      explicitMods: [
        {
          description: "Adds 5 to 9 [Fire|Fire] Damage",
          mods: [{ tier: "P4" }],
        },
      ],
    },
  };
}

describe("listings", () => {
  it("reads both ways that the site writes the mods", () => {
    expect(toListing(fetched("a", "Ana#1", 15))).toMatchObject({
      price: { amount: 15, currency: "exalted" },
      seller: "Ana#1",
      isInstant: true,
      isOnline: false,
      mods: [
        { text: "36% increased Physical Damage" },
        { text: "Adds 5 to 9 Fire Damage", tier: "P4" },
      ],
      whisper: undefined,
    });
  });

  it("counts once the seller who repeats a price", () => {
    const all = [
      fetched("a", "Ana#1", 1),
      fetched("b", "Ana#1", 1),
      fetched("c", "Ana#1", 5),
      fetched("d", "Beto#1", 1),
    ].map(toListing);
    expect(groupListings(all).map(({ id, count }) => [id, count])).toEqual([
      ["a", 2],
      ["c", 1],
      ["d", 1],
    ]);
  });

  it("orders the exchange by the price of one unit", () => {
    const offer = (id: string, pay: number, get: number, currency: string) =>
      ({
        id,
        listing: {
          indexed: "2026-12-29T00:00:00Z",
          account: { name: id, online: {} },
          offers: [
            {
              exchange: { currency, amount: pay },
              item: { amount: get, stock: 40 },
            },
          ],
        },
      }) satisfies ExchangeListing;
    const listed = toBulkListings(
      [
        offer("a", 3, 1, "exalted"),
        offer("b", 5, 2, "exalted"),
        offer("c", 1, 1, "divine"),
      ],
      "exalted",
    );
    expect(listed.map(({ id, price }) => [id, price?.amount])).toEqual([
      ["b", 2.5],
      ["a", 3],
    ]);
  });
});

describe("saved searches", () => {
  const body = (...filters: object[]) => ({
    query: { stats: [{ type: "and", filters }], status: { option: "online" } },
  });
  const life = { id: "life", value: { min: 50 } };
  const fire = { id: "fire", value: { min: 20 } };

  it("counts as the same search what finds the same", () => {
    const key = searchKey(body({ ...life, disabled: false }, fire));
    expect(searchKey(body(fire, life))).toBe(key);
    expect(searchKey(body(life, fire, { id: "cold", disabled: true }))).toBe(
      key,
    );
  });

  it("does not mix searches that find something else", () => {
    const key = searchKey(body(life, fire));
    expect(searchKey(body(life))).not.toBe(key);
    expect(searchKey(body({ ...life, value: { min: 51 } }, fire))).not.toBe(
      key,
    );
  });
});

describe("a search", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("makes one search and two pages at most, and is remembered", async () => {
    const calls: string[] = [];
    const headers = limitHeaders("50:10:60", "1:10:0");
    Host.tradeSite = vi.fn(async (path: string) => {
      calls.push(path.replace(/fetch\/.*/, "fetch"));
      const body = path.includes("/fetch/")
        ? { result: [fetched(path, path, 1), null] }
        : { id: "q", total: 90, result: Array(90).fill("id") };
      return new Response(JSON.stringify(body), { headers });
    });
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    const filters = createFilters(item, createTestCreateOptions());
    filters.trade.league = "Rise of the Abyssal";
    const control = {
      isCurrent: () => true,
      onWait: () => {},
      isRefresh: false,
    };
    const run = async () => await searchListings(item, filters, [], control);

    expect((await run()).total).toBe(90);
    await run();
    expect(calls).toEqual([
      "www.pathofexile.com/search/poe2/Rise%20of%20the%20Abyssal",
      "www.pathofexile.com/fetch",
      "www.pathofexile.com/fetch",
    ]);

    control.isRefresh = true;
    await run();
    expect(calls).toHaveLength(6);
    control.isRefresh = false;

    // The page that checks the browser
    vi.mocked(Host.tradeSite).mockResolvedValue(
      new Response("<html>", { status: 403, headers }),
    );
    filters.trade.league = "Standard";
    await expect(run()).rejects.toMatchObject({ reason: "blocked" });
  });
});
