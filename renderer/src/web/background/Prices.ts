import { shallowRef, watch, readonly, computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { poeden, PoedenError, usePoedenAccount } from "./Poeden";
import { useLeagues } from "./Leagues";
import { AppConfig, type Config, type Game } from "../Config";
import { PriceCheckWidget } from "../overlay/widgets";
import { ITEM_BY_REF } from "@/assets/data";

interface PriceCategory {
  /** PoEden's name for it */
  key: string;
  ns: "ITEM" | "GEM" | "UNIQUE";
  /** page on poe.ninja */
  url: string;
}

const PRICE_CATEGORIES: PriceCategory[] = [
  // first, because it has the exchange rates
  { key: "currency", ns: "ITEM", url: "currency" },
  { key: "fragments", ns: "ITEM", url: "fragments" },
  { key: "abyss", ns: "ITEM", url: "abyssal-bones" },
  { key: "uncutGems", ns: "ITEM", url: "uncut-gems" },
  { key: "lineageGems", ns: "GEM", url: "lineage-support-gems" },
  { key: "essences", ns: "ITEM", url: "essences" },
  { key: "soulCores", ns: "ITEM", url: "soul-cores" },
  { key: "idols", ns: "ITEM", url: "idols" },
  { key: "runes", ns: "ITEM", url: "runes" },
  { key: "ritual", ns: "ITEM", url: "omens" },
  { key: "expedition", ns: "ITEM", url: "expedition" },
  { key: "delirium", ns: "ITEM", url: "distilled-emotions" },
  { key: "breach", ns: "ITEM", url: "breach-catalyst" },
  { key: "verisium", ns: "ITEM", url: "verisium" },
  { key: "uniqueWeapons", ns: "UNIQUE", url: "unique-weapons" },
  { key: "uniqueArmours", ns: "UNIQUE", url: "unique-armours" },
  { key: "uniqueAccessories", ns: "UNIQUE", url: "unique-accessories" },
  { key: "uniqueFlasks", ns: "UNIQUE", url: "unique-flasks" },
  { key: "uniqueCharms", ns: "UNIQUE", url: "unique-charms" },
  { key: "uniqueJewels", ns: "UNIQUE", url: "unique-jewels" },
  { key: "uniqueRelics", ns: "UNIQUE", url: "unique-relics" },
  { key: "uniqueTablets", ns: "UNIQUE", url: "unique-tablets" },
  { key: "precursorTablets", ns: "ITEM", url: "precursor-tablets" },
];

export interface PoedenPrice {
  name: string;
  variant: string | null;
  baseType: string | null;
  corrupted: boolean;
  chaosValue: number;
  exaltedValue: number | null;
  divineValue: number | null;
  change7d: number;
  detailsId: string;
  /** When PoEden got it from poe.ninja */
  fetchedAt?: string | null;
}

interface PriceEntry {
  name: string;
  /** in divines */
  primaryValue: number;
  /** % over the last 7 days */
  change7d: number;
  detailsId: string;
  url: string;
  fetchedAt?: string | null;
}
const RETRY_INTERVAL_MS = 4 * 60 * 1000;
const UPDATE_INTERVAL_MS = 10 * 60 * 1000;
const INTEREST_SPAN_MS = 20 * 60 * 1000;
// PoEden allows 60 requests a minute, and a full load takes one per category.
const PARALLEL_REQUESTS = 4;

interface DbQuery {
  ns: string;
  name: string;
  variant?: string;
}

export interface CurrencyValue {
  min: number;
  max: number;
  currency: "chaos" | "exalted" | "div";
}

export interface CoreCurrency {
  id: "exalted" | "chaos" | "div";
  abbrev: string;
  ref: string;
  text: string;
  icon: string;
}

function getAvailableCoreCurrencies(): CoreCurrency[] {
  return [
    {
      id: "exalted",
      abbrev: "ex",
      ref: "Exalted Orb",
      text: "Exalted Orb",
      icon: "/images/exa.png",
    },
    {
      id: "chaos",
      abbrev: "c",
      ref: "Chaos Orb",
      text: "Chaos Orb",
      icon: "/images/chaos.png",
    },
  ];
}
export const DivCurrency: CoreCurrency = {
  id: "div",
  abbrev: "div",
  ref: "Divine Orb",
  text: "Divine Orb",
  icon: "/images/div.png",
};

export const usePoeninja = createGlobalState(() => {
  const leagues = useLeagues();

  const account = usePoedenAccount();

  const availableCoreCurrencies = shallowRef<CoreCurrency[]>([]);
  const selectedCoreCurrencyId = computed<"exalted" | "chaos">({
    get() {
      return availableCoreCurrencies.value.length
        ? AppConfig<PriceCheckWidget>("price-check")!.coreCurrency
        : "exalted";
    },
    set(id) {
      AppConfig<PriceCheckWidget>("price-check")!.coreCurrency = id;
    },
  });

  const selectedCoreCurrency = computed(() => {
    const { coreCurrency } = AppConfig<PriceCheckWidget>("price-check")!;
    if (!availableCoreCurrencies.value || !coreCurrency) return undefined;
    const listed = availableCoreCurrencies.value.find(
      (currency) => currency.id === coreCurrency,
    );
    return listed;
  });

  /**
   * core/div
   */
  const xchgRate = shallowRef<number | undefined>(undefined);
  /**
   * Current core currency
   */
  const xchgRateCurrency = shallowRef<"chaos" | "exalted" | undefined>(
    undefined,
  );

  /** Units of each currency in one divine */
  const divineRates = shallowRef<{ chaos?: number; exalted?: number }>({});

  const isLoading = shallowRef(false);
  // replaced as a whole on every load, so views refresh when prices arrive
  const PRICES_DB = shallowRef(new Map<string, PriceEntry>());
  let lastUpdateTime = 0;
  let downloadController: AbortController | undefined;
  let lastInterestTime = 0;

  let priceCache = new Map<string, CurrencyValue>();

  async function load(force: boolean = false) {
    const league = leagues.selected.value;
    if (!account.connected.value) return;
    if (!league || !league.isPopular || league.realm !== "pc-ggg") return;
    if (
      !force &&
      (Date.now() - lastUpdateTime < UPDATE_INTERVAL_MS ||
        Date.now() - lastInterestTime > INTEREST_SPAN_MS)
    )
      return;
    if (downloadController) downloadController.abort();
    const controller = (downloadController = new AbortController());
    const { game } = AppConfig();
    try {
      isLoading.value = true;
      availableCoreCurrencies.value = getAvailableCoreCurrencies().map(
        (currency) => ({
          ...currency,
          text: ITEM_BY_REF("ITEM", currency.ref)![0].name,
        }),
      );
      const haveCurrency = availableCoreCurrencies.value.some(
        (currency) => currency.id === selectedCoreCurrencyId.value,
      );
      if (!haveCurrency) {
        selectedCoreCurrencyId.value = "exalted";
      }

      const prices = await loadAllPrices(game, league.id, controller.signal);
      const divine = prices
        .get("currency")
        ?.find((price) => price.name === "Divine Orb");

      const rates =
        game === "poe1"
          ? ratesFromAny(prices.get("currency"))
          : divine && {
              exalted: divine.exaltedValue ?? 0,
              chaos: divine.chaosValue,
            };
      divineRates.value = rates ?? {};
      if (game === "poe1") {
        lastUpdateTime = Date.now();
        return;
      }
      PRICES_DB.value = indexPrices(prices, selectedLeagueToUrl());
      const preferred = selectedCoreCurrency.value;

      if (rates && Object.values(rates).some((v) => v >= 10)) {
        if (preferred && preferred.id !== "div" && rates[preferred.id] >= 5) {
          xchgRate.value = rates[preferred.id];
          xchgRateCurrency.value = preferred.id;
        } else {
          xchgRate.value = rates.exalted;
          xchgRateCurrency.value = "exalted";
        }
      }

      // Clear cache
      priceCache = new Map<string, CurrencyValue>();

      lastUpdateTime = Date.now();
    } catch (e) {
      if (!controller.signal.aborted) console.warn(e);
    } finally {
      if (downloadController === controller) isLoading.value = false;
    }
  }

  function queuePricesFetch() {
    lastInterestTime = Date.now();
    load();
  }

  function selectedLeagueToUrl(): string {
    const league = leagues.selectedId.value!;
    switch (league) {
      case "Standard":
        return "standard";
      case "Hardcore":
        return "hardcore";
    }
    const ninjaLeague = league.toLowerCase().replaceAll(" ", "");
    if (ninjaLeague.startsWith("hc")) {
      return ninjaLeague.slice(2) + "hc";
    }
    return ninjaLeague;
  }

  function findPriceByQuery(query: DbQuery) {
    return PRICES_DB.value.get(priceKey(query.ns, query.name, query.variant));
  }

  /** In divines. Some have several bases, so it is the cheapest one. */
  function findUniquePrice(name: string): number | undefined {
    const start = JSON.stringify(["UNIQUE", name]).slice(0, -1) + ",";
    let lowest: number | undefined;
    let lowestReforged: number | undefined;
    for (const [key, { primaryValue }] of PRICES_DB.value) {
      if (!key.startsWith(start)) continue;
      // Players make these ones, and they can cost a lot more.
      if (/^"Rune(forged|mastered) /.test(key.slice(start.length))) {
        lowestReforged = Math.min(lowestReforged ?? Infinity, primaryValue);
      } else {
        lowest = Math.min(lowest ?? Infinity, primaryValue);
      }
    }
    return lowest ?? lowestReforged;
  }

  /**
   * Converts item value from divines to current core currency
   * @param value item value in divines
   * @returns Value in core currency or div
   */
  function autoCurrency(
    value: number | [number, number],
    coreOnly: boolean = false,
  ): CurrencyValue {
    if (Array.isArray(value)) {
      const coreValue = value.map(divineToCore);
      if (coreValue[0] > (xchgRate.value || 9999) && !coreOnly) {
        return {
          min: value[0],
          max: value[1],
          currency: "div",
        };
      }
      if (selectedCoreCurrency.value?.id) {
        return {
          min: coreValue[0],
          max: coreValue[1],
          currency: selectedCoreCurrency.value.id,
        };
      }
      // this should never run, assuming we have loaded a currency
      return { min: value[0], max: value[1], currency: "div" };
    }
    const coreValue = divineToCore(value);
    if (coreValue > (xchgRate.value || 9999) * 0.94 && !coreOnly) {
      if (coreValue < (xchgRate.value || 9999) * 1.06) {
        return { min: 1, max: 1, currency: "div" };
      } else {
        return {
          min: value,
          max: value,
          currency: "div",
        };
      }
    }
    if (selectedCoreCurrency.value?.id) {
      return {
        min: coreValue,
        max: coreValue,
        currency: selectedCoreCurrency.value.id,
      };
    }
    // this should never run, assuming we have loaded a currency
    return { min: value, max: value, currency: "div" };
  }

  function divineToCore(count: number) {
    return count * (xchgRate.value || 9999);
  }

  function cachedCurrencyByQuery(query: DbQuery, count: number) {
    // variant should always be undefined for currencies
    const key = `${query.ns}:${query.name}:${query.variant ?? ""}:${count}`;
    if (priceCache.has(key)) {
      return priceCache.get(key)!;
    }

    const price = findPriceByQuery(query);
    if (!price) {
      return;
    }
    const currency = autoCurrency(price.primaryValue * count);
    priceCache.set(key, currency);
    return currency;
  }

  function toDivine(value: CurrencyValue): CurrencyValue {
    if (value.currency === "div") return value;
    if (xchgRate.value) {
      if (xchgRateCurrency.value !== value.currency) {
        throw new Error(
          `Cannot convert ${value.currency} to div, current core currency is ${xchgRateCurrency.value}`,
        );
      }

      return {
        min: value.min / xchgRate.value,
        max: value.max / xchgRate.value,
        currency: "div",
      };
    }
    return value;
  }

  function addPrice(
    addend1: CurrencyValue,
    addend2: CurrencyValue,
  ): CurrencyValue {
    const addend1Div = toDivine(addend1);
    const addend2Div = toDivine(addend2);

    return autoCurrency([
      addend1Div.min + addend2Div.min,
      addend1Div.max + addend2Div.max,
    ]);
  }

  function subtractPrice(
    minuend: CurrencyValue,
    subtrahend: CurrencyValue,
  ): CurrencyValue {
    const minuendDiv = toDivine(minuend);
    const subtrahendDiv = toDivine(subtrahend);

    return autoCurrency([
      minuendDiv.min - subtrahendDiv.max,
      minuendDiv.max - subtrahendDiv.min,
    ]);
  }

  function comparePrice(
    left: CurrencyValue,
    op: ">" | ">=" | "==" | "===" | "<=" | "<",
    right: CurrencyValue,
  ): boolean {
    const leftDiv = toDivine(left);
    const rightDiv = toDivine(right);

    switch (op) {
      case ">":
        return leftDiv.min > rightDiv.max;
      case ">=":
        return leftDiv.min >= rightDiv.max;
      case "==":
        return leftDiv.min === rightDiv.max && leftDiv.max === rightDiv.min;
      case "===":
        return (
          left.currency === right.currency &&
          leftDiv.min === rightDiv.max &&
          leftDiv.max === rightDiv.min
        );
      case "<=":
        return leftDiv.max <= rightDiv.min;
      case "<":
        return leftDiv.max < rightDiv.min;
    }
  }

  setInterval(() => {
    load();
  }, RETRY_INTERVAL_MS);

  watch(account.connected, (isConnected) => {
    if (isConnected) {
      load(true);
    } else {
      downloadController?.abort();
      xchgRate.value = undefined;
      PRICES_DB.value = new Map();
      divineRates.value = {};
    }
  });

  // Both games have a "Standard".
  watch(
    [() => (AppConfig() as Config | null)?.game, leagues.selectedId],
    () => {
      xchgRate.value = undefined;
      PRICES_DB.value = new Map();
      divineRates.value = {};
      load(true);
    },
  );

  watch(selectedCoreCurrencyId, (curr, prev) => {
    if (curr === prev) return;
    xchgRateCurrency.value = curr ?? "exalted";
    xchgRate.value = undefined;
    PRICES_DB.value = new Map();
    divineRates.value = {};
    load(true);
  });

  return {
    divineRates: readonly(divineRates),
    xchgRate: readonly(xchgRate),
    xchgRateCurrency: readonly(selectedCoreCurrency),
    findPriceByQuery,
    findUniquePrice,
    autoCurrency,
    queuePricesFetch,
    cachedCurrencyByQuery,
    initialLoading: () => isLoading.value && !PRICES_DB.value.size,
    availableCoreCurrencies: readonly(availableCoreCurrencies),
    // math
    addPrice,
    subtractPrice,
    comparePrice,
  };
});

function priceKey(ns: string, name: string, variant?: string) {
  return JSON.stringify([ns, name, variant ?? null]);
}

async function loadAllPrices(game: Game, league: string, signal: AbortSignal) {
  const out = new Map<string, PoedenPrice[]>();
  // The items of the overlay are those of Path of Exile 2.
  const queue =
    game === "poe2"
      ? [...PRICE_CATEGORIES]
      : PRICE_CATEGORIES.filter(({ key }) => key === "currency");
  let failure: unknown;

  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const { prices, fetchedAt } = await poeden<{
          prices: PoedenPrice[];
          fetchedAt?: string | null;
        }>(
          "prices",
          { realm: game, league, category: next.key, limit: 1000 },
          { signal },
        );
        out.set(
          next.key,
          prices.map((price) => ({ ...price, fetchedAt })),
        );
      } catch (e) {
        failure = e;
        // The rest would fail the same way. Anything else is one category.
        const isFatal =
          signal.aborted ||
          (e instanceof PoedenError && [401, 403, 429].includes(e.status));
        if (isFatal) queue.length = 0;
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));

  // Without currency there are no exchange rates to show the others with.
  if (signal.aborted || !out.has("currency")) throw failure;
  return out;
}

/**
 * For Path of Exile 1 the orbs themselves can be missing from the list. Every
 * row has its value in all the currencies, and the most expensive is the most
 * exact.
 */
export function ratesFromAny(rows: PoedenPrice[] = []) {
  const [row] = rows
    .filter(({ divineValue }) => divineValue)
    .sort((a, b) => b.chaosValue - a.chaosValue);
  if (!row) return undefined;
  return {
    chaos: row.chaosValue / row.divineValue!,
    exalted: row.exaltedValue ? row.exaltedValue / row.divineValue! : 0,
  };
}

/** Index by the same keys that `getDetailsId` makes from an item. */
export function indexPrices(
  prices: Map<string, PoedenPrice[]>,
  leagueUrl: string,
): Map<string, PriceEntry> {
  const index = new Map<string, PriceEntry>();

  for (const { key, ns, url } of PRICE_CATEGORIES) {
    // Same item listed more than once: prefer the plain one, then the cheapest.
    const rows = (prices.get(key) ?? [])
      .filter((row) => row.divineValue != null && row.divineValue > 0)
      .sort(
        (a, b) =>
          Number(a.corrupted) - Number(b.corrupted) ||
          Number(a.variant != null) - Number(b.variant != null) ||
          a.divineValue! - b.divineValue!,
      );
    for (const row of rows) {
      let variant = row.variant ?? undefined;
      if (key === "uniqueFlasks") {
        variant = undefined;
      } else if (key === "uniqueRelics") {
        variant = "Relic";
      } else if (ns === "UNIQUE") {
        variant = row.baseType ?? undefined;
      } else if (key === "precursorTablets") {
        variant ??= "Normal";
      }

      const id = priceKey(ns, row.name, variant);
      if (index.has(id)) continue;
      index.set(id, {
        name: row.name,
        primaryValue: row.divineValue!,
        change7d: row.change7d,
        fetchedAt: row.fetchedAt,
        detailsId: row.detailsId,
        url: `https://poe.ninja/poe2/economy/${leagueUrl}/${url}/${row.detailsId}`,
      });
    }
  }
  return index;
}

export function displayRounding(
  value: number,
  fraction: boolean = false,
  truncateLargeNumbers: boolean = false,
): string {
  if (fraction && Math.abs(value) < 1) {
    if (value === 0) return "0";
    const r = `1\u200A/\u200A${displayRounding(1 / value)}`;
    return r === "1\u200A/\u200A1" ? "1" : r;
  }
  if (Math.abs(value) < 10) {
    return Number(value.toFixed(1)).toString().replace(".", "\u200A.\u200A");
  }
  if (truncateLargeNumbers && Math.abs(value) > 2250) {
    if (Math.abs(value) < 1_050_000) {
      // keep 1 decimal 12324 -> 12.3k
      return (
        Number((value / 1000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "k"
      );
    }
    if (Math.abs(value) < 1_050_000_000) {
      return (
        Number((value / 1_000_000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "m"
      );
    }
    if (Math.abs(value) < 1_050_000_000_000) {
      return (
        Number((value / 1_000_000_000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "b"
      );
    }
    return (
      Number((value / 1_000_000_000_000).toFixed(1))
        .toString()
        .replace(".", "\u200A.\u200A") + "t"
    );
  }
  return Math.round(value).toString();
}
