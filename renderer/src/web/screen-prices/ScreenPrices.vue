<template>
  <div>
    <p
      v-for="(tag, i) in tags"
      :key="i"
      :class="[$style.tag, { [$style.best]: tag.isBest }]"
      :style="tag.style"
      :title="tag.title"
    >
      <template v-if="tag.price">
        <span v-if="tag.isUpTo" class="mr-1">{{ t(":up_to") }}</span>
        <span v-else-if="tag.isAbout" class="mr-0.5 text-gray-400">~</span>
        <currency-amount
          :amount="tag.price.amount"
          :currency="tag.price.currency"
        />
        <span v-if="tag.isUncounted" class="ml-1 text-orange-300">× ?</span>
      </template>
      <span v-else class="text-gray-400">?</span>
    </p>

    <section :class="$style.card" :style="cardStyle" :aria-label="title">
      <h2 class="font-poe-sc px-3 pt-2 text-base text-gold-400">{{ title }}</h2>
      <div v-if="stash" class="px-3 pb-2">
        <p class="text-gray-400">{{ t(":tab_total") }}</p>
        <p class="text-2xl"><currency-amount v-bind="show(total.value)" /></p>
        <p v-if="stash.isPartlyHidden" class="text-orange-300" role="status">
          {{ t(":tab_hidden") }}
        </p>
        <p v-if="total.missing" class="text-xs text-orange-300">
          {{ t(":missing", [total.missing]) }}
        </p>
        <p
          v-if="!isWhole || hasNotSaved"
          class="text-xs text-orange-300"
          role="status"
        >
          {{ t(":not_saved") }}
        </p>
      </div>
      <div
        v-if="stash && history.length > 1"
        class="border-t border-gray-700 px-3 py-2"
      >
        <p class="mb-1 flex justify-between gap-2">
          <span class="text-gray-400">{{ t(":over_time") }}</span>
          <span>{{ change(sinceFirst) }} div</span>
        </p>
        <wealth-chart :points="history" :label="t(':over_time')" is-small />
      </div>
      <min-price-input :value="min" class="border-y border-gray-700 p-2" />
      <p
        v-if="!best.length && unknown < priced.length"
        class="px-3 py-2 text-gray-400"
        role="status"
      >
        {{ t(":nothing") }}
      </p>
      <p v-if="hasMarked" class="px-3 pt-1.5 text-xs text-gold-400">
        {{ stash ? t(":gold_stash", [MARKED]) : t(":gold_ritual") }}
      </p>
      <ol v-if="best.length">
        <template v-for="item in best" :key="item.name">
          <li v-if="item.options" class="border-t border-gray-800 px-3 py-1">
            <p class="text-xs text-orange-300">{{ t(":one_of") }}</p>
            <ul class="text-gray-400">
              <li
                v-for="{ name, value } in priceOptions(item.options)"
                :key="name"
                class="flex items-center justify-between gap-3"
              >
                <span class="truncate" :title="name">{{ nameOf(name) }}</span>
                <currency-amount
                  v-if="value !== undefined"
                  class="shrink-0"
                  v-bind="show(value)"
                />
                <span v-else>?</span>
              </li>
            </ul>
          </li>
          <li v-else :class="$style.row">
            <span class="truncate" :title="item.name">
              <template v-if="item.count > 1">{{ item.count }}× </template
              >{{ nameOf(item.name) }}
            </span>
            <span class="flex shrink-0 items-center gap-2">
              <price-change :percent="entryOf(item.name)?.change7d" />
              <currency-amount v-bind="show(item.value)" />
            </span>
          </li>
        </template>
      </ol>
      <p
        v-if="unknown"
        class="border-t border-gray-700 px-3 py-1.5 text-xs text-gray-400"
      >
        {{ t(":unknown", [unknown]) }}
      </p>
      <p
        v-if="ritual?.isPartlyHidden"
        class="border-t border-gray-700 px-3 py-1.5 text-xs text-orange-300"
        role="status"
      >
        {{ t(":partly_hidden") }}
      </p>
      <template v-if="stash && tabs.length > 1">
        <h3
          class="font-poe-sc border-t border-gray-700 px-3 pt-2 text-gold-400"
        >
          {{ t(":all_tabs") }}
        </h3>
        <dl>
          <div v-for="tab in tabs" :key="tab.name" :class="$style.row">
            <dt>{{ tab.name }}</dt>
            <dd><currency-amount v-bind="show(tab.value)" /></dd>
          </div>
          <div :class="$style.row" class="text-gray-100">
            <dt>{{ t(":total") }}</dt>
            <dd><currency-amount v-bind="show(allTabs)" /></dd>
          </div>
        </dl>
        <button
          class="w-full border-t border-gray-700 px-3 py-1.5 text-left text-gray-400 hover:text-gray-100"
          @click="forgetTabs(league)"
        >
          {{ t(":start_again") }}
        </button>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import type { RitualOnScreen, StashOnScreen } from "@ipc/types";
import { ITEM_BY_REF } from "@/assets/data";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import { toCurrency } from "../expedition/remnants";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { change } from "../wealth/format";
import {
  loadHistory,
  readingsOf,
  saveReading,
  wealthPoints,
} from "../wealth/history";
import WealthChart from "../wealth/WealthChart.vue";
import MinPriceInput from "./MinPriceInput.vue";
import PriceChange from "./PriceChange.vue";
import { priceItems, rankItems, sumUp, type MinPrice } from "./prices";
import { forgetTabs, tabName, tabsOf } from "./stash-tabs";

const NO_BOX = { x: 0, y: 0, width: 0, height: 0 };
const SHORT_LIST = 6;
/** Stacks of the stash that stand out */
const MARKED = 3;
/** Of the width of the screen: with less, the card goes to the other side. */
const CARD_SPACE = 0.75;

const props = defineProps<{
  ritual?: RitualOnScreen;
  stash?: StashOnScreen;
  min: MinPrice;
}>();

const { t } = useI18nNs("screen_prices");
const { findPriceByQuery, findUniquePrice, divineRates, initialLoading } =
  usePoeninja();
const leagues = useLeagues();
const league = computed(() => leagues.selectedId.value ?? "");

type Item = StashOnScreen["items"][number] & {
  isUnique?: boolean;
  options?: string[];
};

/** Of the most valuable one, if it can be several */
function priceOf({ name, isUnique, options }: Item): number | undefined {
  if (!name) {
    const values = priceOptions(options ?? []).map(({ value }) => value ?? 0);
    return Math.max(0, ...values) || undefined;
  }
  return isUnique ? findUniquePrice(name) : entryOf(name)?.primaryValue;
}

const entryOf = (name: string) =>
  findPriceByQuery({ ns: "ITEM", name }) ??
  findPriceByQuery({ ns: "ITEM", name, variant: "Normal" }) ??
  findPriceByQuery({ ns: "GEM", name });

const priceOptions = (names: string[]) =>
  names
    .map((name) => ({ name, value: priceOf({ name, count: 1, box: NO_BOX }) }))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

const show = (divines: number) => toCurrency(divines, divineRates.value);

const nameOf = (name: string) =>
  (ITEM_BY_REF("ITEM", name) ?? ITEM_BY_REF("UNIQUE", name))?.[0]?.name ?? name;

const priced = computed(() =>
  priceItems<Item>(
    (props.ritual ?? props.stash)?.items ?? [],
    priceOf,
    props.min,
    divineRates.value,
  ),
);
const best = computed(() => rankItems(priced.value, SHORT_LIST));
const unknown = computed(
  () => priced.value.filter(({ value }) => value === null).length,
);
const total = computed(() => sumUp(priced.value));

/** A total without some of the stacks would look like a loss. */
const isWhole = computed(
  () =>
    !!props.stash &&
    !props.stash.isPartlyHidden &&
    props.stash.items.every(({ count }) => count !== null),
);
const history = computed(() => wealthPoints(readingsOf(league.value)));
const sinceFirst = computed(
  () => (history.value.at(-1)?.value ?? 0) - (history.value[0]?.value ?? 0),
);
const hasNotSaved = shallowRef(false);
watch(
  [() => props.stash, league, () => total.value.value, () => initialLoading()],
  async ([stash, id, value, isLoading], [lastStash]) => {
    if (!stash || !id) return;
    try {
      if (isWhole.value && value && !isLoading) {
        await saveReading(id, { at: Date.now(), tab: stash.tab, value });
      } else if (stash !== lastStash) await loadHistory(id);
      hasNotSaved.value = false;
    } catch {
      hasNotSaved.value = true;
    }
  },
  { immediate: true },
);

const tags = computed(() => {
  const highest = priced.value
    .map(({ item, value }) => (item.count === null ? 0 : (value ?? 0)))
    .sort((a, b) => b - a);
  // In the stash, almost all the stacks can be worth a divine.
  const lowestBest = props.stash
    ? highest[MARKED - 1]
    : Math.min(1, highest[0]);
  return priced.value
    .filter(({ isShown }) => isShown)
    .map(({ item, value }) => ({
      price: value === null ? null : show(value),
      // Uniques have different rolls.
      isUpTo: item.name === null,
      isAbout: item.isUnique === true,
      isUncounted: item.count === null,
      isBest: !!value && item.count !== null && value >= (lowestBest ?? 0),
      title: item.name
        ? nameOf(item.name)
        : (item.options?.map(nameOf).join(", ") ?? t(":not_recognized")),
      style: {
        left: `${(item.box.x + item.box.width / 2) * 100}%`,
        top: `${(item.box.y + item.box.height) * 100}%`,
      },
    }));
});

const hasMarked = computed(() => tags.value.some(({ isBest }) => isBest));

const title = computed(() =>
  props.stash ? tabName(props.stash.tab) : t(":ritual"),
);

const tabs = computed(() =>
  tabsOf(league.value).map(({ tab, items }) => ({
    name: tabName(tab),
    value: sumUp(priceItems(items, priceOf, props.min, divineRates.value))
      .value,
  })),
);
const allTabs = computed(() =>
  tabs.value.reduce((sum, { value }) => sum + value, 0),
);

const cardStyle = computed(() => {
  const boxes = props.ritual
    ? [props.ritual.box]
    : (props.stash?.items ?? []).map(({ box }) => box);
  const left = Math.min(1, ...boxes.map(({ x }) => x));
  const right = Math.max(0, ...boxes.map(({ x, width }) => x + width));
  const top = Math.min(0.5, ...boxes.map(({ y }) => y));
  return {
    top: `${top * 100}%`,
    ...(right < CARD_SPACE
      ? { left: `calc(${right * 100}% + 3vh)` }
      : { right: `calc(${(1 - left) * 100}% + 3vh)` }),
  };
});
</script>

<style lang="postcss" module>
.card {
  @apply pointer-events-auto absolute overflow-y-auto border border-gray-700;
  background: rgb(18 21 24 / 0.94);
  width: 21rem;
  max-height: 75%;
}

.row {
  @apply flex items-center justify-between gap-3 border-t border-gray-800 px-3 py-1;
}

.tag {
  @apply absolute flex items-center whitespace-nowrap rounded-sm border border-gray-700 px-1 text-sm leading-tight;
  background: rgb(18 21 24 / 0.94);
  transform: translate(-50%, -100%);
}

.best {
  @apply border-gold-400 bg-gold-700;
}
</style>
