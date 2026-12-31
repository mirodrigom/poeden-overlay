/**
 * The price of the gems that only come from Expedition, from the listings of the
 * trade site: the sites with prices do not have them. The player asks for each
 * one with a click.
 */
import { shallowRef } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import {
  runSearch,
  SearchError,
  Superseded,
} from "../price-check/trade/listings";
import { lowestPrice, type FoundPrice } from "../stash-search/mod-prices";

/** `null` if the reward is not a gem */
export function gemOf(reward: string) {
  const [, name = reward, level] = /^(.+) \(Level (\d+)\)$/.exec(reward) ?? [];
  if (!ITEM_BY_REF("GEM", name)) return null;
  return { name, level: level ? Number(level) : null };
}

export function gemSearch({
  name,
  level,
}: NonNullable<ReturnType<typeof gemOf>>) {
  return {
    query: {
      status: { option: "securable" },
      type: name,
      stats: [{ type: "and", filters: [] }],
      filters: {
        misc_filters: {
          filters: {
            corrupted: { option: "false" },
            ...(level ? { gem_level: { min: level } } : {}),
          },
        },
        trade_filters: { filters: { collapse: { option: "true" } } },
      },
    },
    sort: { price: "asc" },
  };
}

const keyOf = (league: string, reward: string) =>
  JSON.stringify([league, reward]);

/** Until the overlay closes */
const prices = shallowRef(new Map<string, FoundPrice>());

export const gemPrice = (league: string, reward: string) =>
  prices.value.get(keyOf(league, reward));

/** One at a time, for all the cards */
export const asking = shallowRef<string | null>(null);
export const waitUntil = shallowRef<number | null>(null);
export const failure = shallowRef<{
  reward: string;
  error: SearchError;
} | null>(null);

let askId = 0;

/** What the player asked about is no longer on the screen. */
export function forgetQuestion() {
  askId++;
  asking.value = null;
  waitUntil.value = null;
  failure.value = null;
}

export async function askGemPrice(
  league: string,
  reward: string,
  rates: Parameters<typeof lowestPrice>[1],
) {
  const gem = gemOf(reward);
  if (!gem || asking.value) return;
  forgetQuestion();
  const id = askId;
  asking.value = reward;
  try {
    const { total, listed } = await runSearch("poe2", league, gemSearch(gem), {
      isCurrent: () => id === askId,
      onWait: (until) => {
        if (id === askId) waitUntil.value = until;
      },
    });
    prices.value = new Map(prices.value).set(keyOf(league, reward), {
      value: lowestPrice(listed, rates),
      total,
    });
  } catch (e) {
    if (e instanceof Superseded || id !== askId) return;
    if (!(e instanceof SearchError)) throw e;
    failure.value = { reward, error: e };
  } finally {
    if (id === askId) {
      asking.value = null;
      waitUntil.value = null;
    }
  }
}
