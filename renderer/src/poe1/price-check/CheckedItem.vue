<template>
  <div v-if="isIdentified" class="layout-column min-h-0 p-4">
    <filter-name :filters="filters" :item="item" />
    <p v-if="amounts.length" class="flex items-center gap-3 pb-4 text-base">
      <span v-if="isBase" class="text-gray-400">{{
        t("trade_result.base_item")
      }}</span>
      <currency-amount v-for="a in amounts" :key="a.currency" v-bind="a" />
      <a
        :href="price!.url"
        target="_blank"
        class="ml-auto text-sm text-gray-400"
        >{{ t("panel.week", [change]) }} · poe.ninja</a
      >
    </p>
    <filters-block
      :filters="filters"
      :stats="stats"
      :item="item"
      :presets="presetTabs"
      @preset="presets.active = $event"
      @submit="results?.search()"
    />
    <trade-results
      ref="results"
      :item="item"
      :filters="filters"
      :stats="stats"
      :api="api"
      :get-link="getLink"
      :is-without-stats="isWithoutStats"
      :currencies="currencies"
      :run-search="runSearch"
    />
    <dust-value v-if="item.dustEquivalent" :item="item" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { dataLanguage } from "@/poe1/languages";
import { ItemRarity, type ParsedItem } from "@/poe1/parser";
import type { Poe1Price } from "@/poe1/prices";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { AppConfig } from "@/web/Config";
import type { PriceCheckWidget } from "@/web/overlay/widgets";
import { inCurrencies } from "@/web/price-check/compact-price";
import { tradeSiteLink } from "@/web/price-check/trade/common";
import {
  runBulk,
  runSearch as runTradeSearch,
  type SearchControl,
} from "@/web/price-check/trade/listings";
import TradeResults from "@/web/price-check/trade/TradeResults.vue";
import CurrencyAmount from "@/web/ui/CurrencyAmount.vue";
import type { CommonCurrency } from "@/web/ui/currencies";
import DustValue from "./DustValue.vue";
import { createPresets } from "./filters/create-presets";
import FilterName from "./filters/FilterName.vue";
import FiltersBlock from "./filters/FiltersBlock.vue";
import type { FilterPreset } from "./filters/interfaces";
import { createBulkRequest, createTradeRequest } from "./trade-request";

const props = defineProps<{ item: ParsedItem; price?: Poe1Price }>();

const { t } = useI18n();
const leagues = useLeagues();
const { divineRates } = usePoeninja();
const results = shallowRef<InstanceType<typeof TradeResults> | null>(null);

const presets = ref<{ active: string; presets: FilterPreset[] }>(null!);
const preset = computed(() =>
  presets.value.presets.find(({ id }) => id === presets.value.active)!,
);
const filters = computed(() => preset.value.filters);
const stats = computed(() => preset.value.stats);
const presetTabs = computed(() =>
  presets.value.presets.map(({ id }) => ({
    id,
    active: id === presets.value.active,
  })),
);

watch(
  () => props.item,
  async (item) => {
    const widget = AppConfig<PriceCheckWidget>("price-check")!;
    const { language, realm, preferredTradeSite } = AppConfig();
    presets.value = createPresets(item, {
      league: leagues.selectedId.value!,
      listingType: widget.listingType,
      collapseListings: widget.collapseListings,
      activateStockFilter: widget.activateStockFilter,
      searchStatRange: widget.searchStatRange,
      useEn:
        dataLanguage(language) === "en" ||
        preferredTradeSite === "www" ||
        (language === "cmn-Hant" && realm === "pc-ggg"),
      // The pair of the other game
      currency:
        widget.defaultCurrency === "exalted_divine"
          ? "chaos_divine"
          : widget.defaultCurrency,
    });
    // One search for each item that the player checks
    await nextTick();
    await results.value?.search();
  },
  { immediate: true },
);

/** The price is that of the base, not of its stats. */
const isBase = computed(
  () =>
    Boolean(props.item.info.craftable) &&
    props.item.rarity !== ItemRarity.Unique,
);
const isIdentified = computed(
  () =>
    props.item.rarity !== ItemRarity.Unique ||
    !props.item.isUnidentified ||
    props.item.info.unique != null,
);
const isOff = computed(() =>
  stats.value.every((stat) => (stat.group ? stat.meta : stat).disabled),
);
const isWithoutStats = computed(
  () => isOff.value && props.item.rarity === ItemRarity.Rare,
);
const api = computed(() =>
  isOff.value && props.item.info.tradeTag ? "bulk" : "trade",
);

// The exchange has no "instant buyout".
watch(
  [api, filters],
  () => {
    const { trade } = filters.value;
    const isInstant =
      trade.listingType === "securable" || trade.listingType === "available";
    if (api.value === "bulk" ? isInstant : trade.listingType === "onlineleague")
      trade.listingType = "online";
  },
  { immediate: true },
);

const amounts = computed(() =>
  props.price
    ? inCurrencies(props.price.primaryValue, divineRates.value, "poe1")
    : [],
);
const change = computed(() => {
  const rounded = Math.round(props.price!.change7d);
  return (rounded > 0 ? "+" : "") + rounded;
});

const currencies = computed(() => {
  const order: CommonCurrency[] =
    props.price && props.price.primaryValue >= 1
      ? ["divine", "chaos"]
      : ["chaos", "divine"];
  return order.filter((c) => c !== props.item.info.tradeTag);
});

function getLink() {
  const isBulk = api.value === "bulk";
  return tradeSiteLink(
    isBulk ? "exchange" : "search",
    filters.value.trade.league,
    isBulk
      ? createBulkRequest(filters.value, props.item, currencies.value)
      : createTradeRequest(filters.value, stats.value),
    "poe1",
  );
}

async function runSearch(
  kind: "trade" | "bulk",
  currency: CommonCurrency,
  control: SearchControl,
) {
  const { league } = filters.value.trade;
  if (kind === "bulk") {
    const body = createBulkRequest(filters.value, props.item, [currency]);
    return await runBulk("poe1", league, body, currency, control);
  }
  const body = createTradeRequest(filters.value, stats.value);
  return await runTradeSearch("poe1", league, body, control);
}
</script>
