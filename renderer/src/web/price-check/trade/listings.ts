import { DateTime } from "luxon";
import { ParsedItem } from "@/parser";
import { parseAffixStrings } from "@/parser/Parser";
import { Host } from "@/web/background/IPC";
import { poeWebApi, type Game } from "@/web/Config";
import type { ItemFilters, StatFilter } from "../filters/interfaces";
import { createTradeRequest as createBulkRequest } from "./pathofexile-bulk";
import { createTradeRequest } from "./pathofexile-trade";
import { RequestLimit } from "./request-limit";

export interface Listing {
  id: string;
  /** `null` when the seller did not set one */
  price: { amount: number; currency: string } | null;
  age: string;
  seller: string;
  isInstant: boolean;
  isOnline: boolean;
  /** Times that the same seller has it at the same price */
  count: number;
  itemLevel?: number;
  stock?: number;
  /** With its tier, such as "P4" or "S1" */
  mods: Array<{ text: string; tier?: string }>;
  /** For sellers who are not "instant" */
  whisper?: string;
}

export interface Listings {
  total: number;
  listed: Listing[];
  /** When the site answered */
  at: number;
}

export type SearchFailure =
  "sign_in" | "blocked" | "limited" | "unreachable" | "rejected";

export class SearchError extends Error {
  constructor(
    readonly reason: SearchFailure,
    message = "",
  ) {
    super(message);
  }
}

/** Another search took its place, so its result is not wanted. */
export class Superseded extends Error {}

export interface SearchControl {
  isCurrent: () => boolean;
  /** The limits of the site: when the search will go on */
  onWait: (until: number | null) => void;
  /** Ask the site even if there is a saved answer */
  isRefresh?: boolean;
}

const LIMITS = {
  search: new RequestLimit(),
  exchange: new RequestLimit(),
  fetch: new RequestLimit(),
};
const PAGE_SIZE = 10;
const SHOWN = 20;
const BULK_SHOWN = 20;
/** In this computer only: PoEden's servers never get the listings. */
const CACHE_MS = 15 * 60_000;
const cache = new Map<string, Listings>();

interface FetchedMod {
  description: string;
  mods?: Array<{ tier?: string }>;
}
type Mods = Array<string | FetchedMod>;

export interface FetchedListing {
  id: string;
  listing: {
    indexed: string;
    fee?: number;
    price?: { amount: number; currency: string } | null;
    account: { name: string; online?: { status?: string } | null };
    whisper?: string;
  };
  item: {
    ilvl?: number;
    stackSize?: number;
    enchantMods?: Mods;
    runeMods?: Mods;
    implicitMods?: Mods;
    fracturedMods?: Mods;
    explicitMods?: Mods;
    desecratedMods?: Mods;
    craftedMods?: Mods;
  };
}

export interface ExchangeListing {
  id: string;
  listing: {
    indexed: string;
    account: FetchedListing["listing"]["account"];
    offers: Array<{
      exchange: { currency: string; amount: number };
      item: { amount: number; stock: number };
    }>;
  };
}

const age = (indexed: string) =>
  DateTime.fromISO(indexed).toRelative({ style: "short" }) ?? "";

export function toListing({ id, listing, item }: FetchedListing): Listing {
  const mods = [
    item.enchantMods,
    item.runeMods,
    item.implicitMods,
    item.fracturedMods,
    item.explicitMods,
    item.desecratedMods,
    item.craftedMods,
  ].flatMap((group) => group ?? []);
  return {
    id,
    price: listing.price
      ? { amount: listing.price.amount, currency: listing.price.currency }
      : null,
    age: age(listing.indexed),
    seller: listing.account.name,
    isInstant: listing.fee != null,
    isOnline: listing.account.online != null,
    count: 1,
    itemLevel: item.ilvl,
    stock: item.stackSize,
    mods: mods.map((mod) =>
      typeof mod === "string"
        ? { text: parseAffixStrings(mod) }
        : {
            text: parseAffixStrings(mod.description),
            tier: mod.mods?.[0]?.tier,
          },
    ),
    whisper: listing.fee == null ? listing.whisper : undefined,
  };
}

/** One seller with the same price many times counts once. */
export function groupListings(listings: Listing[]): Listing[] {
  const groups = new Map<string, Listing>();
  for (const listing of listings) {
    const { seller, price } = listing;
    const key = JSON.stringify([seller, price?.amount, price?.currency]);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { ...listing });
  }
  return [...groups.values()];
}

/**
 * Price of one unit, the cheapest first of each currency. The site sorts them
 * by the amount, whatever the currency is, so they are not mixed here either.
 */
export function toBulkListings(
  results: ExchangeListing[],
  currency: string,
): Listing[] {
  return results
    .flatMap(({ id, listing }) => {
      const [offer, ...others] = listing.offers;
      if (!offer || others.length || offer.exchange.currency !== currency) {
        return [];
      }
      return [
        {
          id,
          price: {
            amount: offer.exchange.amount / offer.item.amount,
            currency,
          },
          age: age(listing.indexed),
          seller: listing.account.name,
          isInstant: false,
          isOnline: listing.account.online != null,
          count: 1,
          stock: offer.item.stock,
          mods: [],
        },
      ];
    })
    .sort((a, b) => a.price.amount - b.price.amount)
    .slice(0, BULK_SHOWN);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function request<T>(
  kind: keyof typeof LIMITS,
  path: string,
  control: SearchControl,
  body?: object,
): Promise<T> {
  const limit = LIMITS[kind];
  for (let ms = limit.delay(); ms > 0; ms = limit.delay()) {
    control.onWait(Date.now() + ms);
    // In short steps, so a new search does not leave this one waiting.
    await sleep(Math.min(ms, 500));
    if (!control.isCurrent()) throw new Superseded();
  }
  control.onWait(null);
  limit.use();

  let response: Response;
  try {
    response = await Host.tradeSite(
      `${poeWebApi()}/${path}`,
      body && { method: "POST", body: JSON.stringify(body) },
    );
  } catch {
    throw new SearchError("unreachable");
  }
  limit.update(response.status, response.headers);
  if (!control.isCurrent()) throw new Superseded();

  const data = (await response.json().catch(() => null)) as
    (T & { error?: { message: string } | null }) | null;
  if (response.status === 429) throw new SearchError("limited");
  if (response.status === 502) throw new SearchError("unreachable");
  // The page of Cloudflare that checks the browser is not JSON.
  if (!data) throw new SearchError("blocked");
  if (data.error) {
    const { message } = data.error;
    throw new SearchError(
      response.status === 401 || /log ?in|too complex/i.test(message)
        ? "sign_in"
        : "rejected",
      message,
    );
  }
  return data;
}

/**
 * The same text for searches that find the same: without the stats that are
 * off, and in any order.
 */
export function searchKey(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    Array.isArray(v)
      ? v
          .filter(
            (entry) => !(entry as { disabled?: boolean } | null)?.disabled,
          )
          .map((entry) => searchKey(entry))
          .sort()
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([key, x]) => key !== "disabled" || x)
              .sort(([a], [b]) => (a < b ? -1 : 1)),
          )
        : v,
  );
}

async function cached(
  kind: "search" | "exchange",
  league: string,
  body: object,
  { isRefresh }: SearchControl,
  load: () => Promise<Omit<Listings, "at">>,
): Promise<Listings> {
  const now = Date.now();
  for (const [k, { at }] of cache) if (now - at > CACHE_MS) cache.delete(k);
  const key = `${kind} ${poeWebApi()} ${league} ${searchKey(body)}`;
  const saved = cache.get(key);
  if (saved && !isRefresh) return saved;
  const value = { ...(await load()), at: Date.now() };
  cache.set(key, value);
  return value;
}

export async function searchListings(
  item: ParsedItem,
  filters: ItemFilters,
  stats: StatFilter[],
  control: SearchControl,
): Promise<Listings> {
  const body = createTradeRequest(filters, stats, item);
  return await runSearch("poe2", filters.trade.league, body, control);
}

/** One search and at most two pages: enough to see the price. */
export async function runSearch(
  game: Game,
  leagueId: string,
  body: object,
  control: SearchControl,
): Promise<Listings> {
  const league = `${game}/${encodeURIComponent(leagueId)}`;
  return await cached("search", league, body, control, async () => {
    const found = await request<{
      id: string;
      total: number;
      result: string[];
    }>("search", `search/${league}`, control, body);
    const listed: Listing[] = [];
    const ids = found.result.slice(0, SHOWN);
    for (let i = 0; i < ids.length; i += PAGE_SIZE) {
      const page = ids.slice(i, i + PAGE_SIZE).join(",");
      const { result } = await request<{
        result: Array<FetchedListing | null>;
      }>("fetch", `fetch/${game}/${page}?query=${found.id}`, control);
      listed.push(...result.flatMap((r) => (r ? [toListing(r)] : [])));
    }
    return { total: found.total, listed: groupListings(listed) };
  });
}

export async function searchBulk(
  item: ParsedItem,
  filters: ItemFilters,
  currency: string,
  control: SearchControl,
): Promise<Listings> {
  const body = createBulkRequest(filters, item, [currency]);
  return await runBulk("poe2", filters.trade.league, body, currency, control);
}

export async function runBulk(
  game: Game,
  leagueId: string,
  body: object,
  currency: string,
  control: SearchControl,
): Promise<Listings> {
  const league = `${game}/${encodeURIComponent(leagueId)}`;
  return await cached("exchange", league, body, control, async () => {
    const { total, result } = await request<{
      total: number;
      result: Record<string, ExchangeListing>;
    }>("exchange", `exchange/${league}`, control, body);
    return { total, listed: toBulkListings(Object.values(result), currency) };
  });
}
