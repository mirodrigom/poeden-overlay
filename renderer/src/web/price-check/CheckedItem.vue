<template>
  <div v-if="noUniqueSelection" class="layout-column min-h-0 p-4">
    <filter-name :filters="itemFilters" :item="item" />
    <price-trend :item="item" :filters="itemFilters" />
    <filters-block
      :filters="itemFilters"
      :stats="itemStats"
      :item="item"
      :presets="presets"
      @preset="selectPreset"
      @submit="tradeResults?.search()"
    />
    <trade-results
      ref="tradeResults"
      :item="item"
      :filters="itemFilters"
      :stats="itemStats"
      :api="tradeAPI"
      :get-link="makeTradeLink"
      :is-without-stats="isWithoutStats"
      :currencies="currencies"
      :run-search="runSearch"
    />
    <stack-value :filters="itemFilters" :item="item" />
    <div v-if="showSupportLinks" class="mt-auto border border-dashed p-2">
      <i18n-t keypath="app.thanks_3rd_party" tag="div">
        <a
          href="https://poe.ninja/support"
          target="_blank"
          class="rounded bg-gray-900 px-1"
          >poe.ninja</a
        >
      </i18n-t>
    </div>

    <item-check-links
      v-if="showItemCheck"
      class="mt-auto"
      :item="item"
      :native="false"
    />
  </div>
</template>

<script lang="ts">
import { defineComponent, PropType, watch, ref, computed, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import { ItemRarity, ParsedItem } from "@/parser";
import TradeResults from "./trade/TradeResults.vue";
import { apiToSatisfySearch, tradeSiteLink, tradeTag } from "./trade/common";
import {
  searchBulk,
  searchListings,
  type SearchControl,
} from "./trade/listings";
import { getDetailsId } from "./trends/getDetailsId";
import type { CommonCurrency } from "../ui/currencies";
import { usePoeninja } from "../background/Prices";
import PriceTrend from "./trends/PriceTrend.vue";
import FiltersBlock from "./filters/FiltersBlock.vue";
import { createPresets } from "./filters/create-presets";
import StackValue from "./stack-value/StackValue.vue";
import FilterName from "./filters/FilterName.vue";
import { createTradeRequest } from "./trade/pathofexile-trade";
import { createTradeRequest as createBulkRequest } from "./trade/pathofexile-bulk";
import { AppConfig } from "@/web/Config";
import { FilterPreset } from "./filters/interfaces";
import { PriceCheckWidget } from "../overlay/interfaces";
import { useLeagues } from "@/web/background/Leagues";
import ItemCheckLinks from "../item-check/ItemCheckLinks.vue";

let _showSupportLinksCounter = 0;

export default defineComponent({
  name: "CheckedItem",
  emits: ["item-editor-selection"],
  components: {
    TradeResults,
    PriceTrend,
    FiltersBlock,
    FilterName,
    StackValue,
    ItemCheckLinks,
  },
  props: {
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    advancedCheck: {
      type: Boolean,
      required: true,
    },
  },
  setup(props, ctx) {
    const widget = computed(() => AppConfig<PriceCheckWidget>("price-check")!);
    const leagues = useLeagues();

    const presets = ref<{ active: string; presets: FilterPreset[] }>(null!);
    const itemFilters = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.filters,
    );
    const itemStats = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.stats,
    );
    const tradeAPI = computed(() =>
      apiToSatisfySearch(props.item, itemStats.value, itemFilters.value),
    );
    const { findPriceByQuery } = usePoeninja();
    const currencies = computed(() => {
      const query = getDetailsId(props.item);
      const divines = (query && findPriceByQuery(query)?.primaryValue) || 0;
      const order: CommonCurrency[] =
        divines >= 1
          ? ["divine", "exalted", "chaos"]
          : ["exalted", "chaos", "divine"];
      return order.filter((c) => c !== tradeTag(props.item));
    });
    const tradeResults = ref<InstanceType<typeof TradeResults> | null>(null);

    watch(
      () => props.item,
      (item, prevItem) => {
        performance.mark("checked-item-item-changed");
        const prevCurrency =
          presets.value != null ? itemFilters.value.trade.currency : null;

        presets.value = createPresets(item, {
          league: leagues.selectedId.value!,
          collapseListings: widget.value.collapseListings,
          activateStockFilter: widget.value.activateStockFilter,
          searchStatRange: widget.value.searchStatRange,
          useEn:
            (AppConfig().language === "cmn-Hant" &&
              AppConfig().realm === "pc-ggg") ||
            AppConfig().preferredTradeSite === "www",
          currency:
            prevItem &&
            item.info.namespace === prevItem.info.namespace &&
            item.info.refName === prevItem.info.refName
              ? prevCurrency
              : widget.value.defaultCurrency,
          listingType: widget.value.listingType,
          defaultAllSelected: widget.value.defaultAllSelected,
        });

        performance.mark("checked-item-switch-item-end");
      },
      { immediate: true, deep: true },
    );

    // One search for each item that the player checks. After changing the
    // filters, it waits for them to ask again.
    watch(
      () => props.item,
      async () => {
        await nextTick();
        await tradeResults.value?.search();
      },
      { immediate: true },
    );

    // The exchange has no "instant buyout".
    watch(
      [tradeAPI, itemFilters],
      () => {
        const { trade } = itemFilters.value;
        if (
          tradeAPI.value === "bulk" &&
          (trade.listingType === "securable" ||
            trade.listingType === "available")
        ) {
          trade.listingType = "online";
        } else if (
          tradeAPI.value === "trade" &&
          trade.listingType === "onlineleague"
        ) {
          trade.listingType = "online";
        }
      },
      { immediate: true },
    );

    const noUniqueSelection = computed(() => {
      return !(
        props.item.rarity === ItemRarity.Unique &&
        props.item.isUnidentified &&
        props.item.info.unique == null
      );
    });

    const showSupportLinks = ref(false);
    watch(
      () => props.item,
      (cItem, pItem) => {
        if (_showSupportLinksCounter >= 13) {
          showSupportLinks.value = true;
          _showSupportLinksCounter = 0;
        } else {
          showSupportLinks.value = false;
          if (cItem !== pItem) {
            _showSupportLinksCounter += 1;
          }
        }
      },
    );

    watch(
      () => itemFilters.value.itemEditorSelection,
      (val) => {
        ctx.emit("item-editor-selection", val);
      },
      { deep: true },
    );

    const { t } = useI18n();

    return {
      t,
      itemFilters,
      itemStats,
      tradeAPI,
      currencies,
      isWithoutStats: computed(
        () =>
          props.item.rarity === ItemRarity.Rare &&
          itemStats.value.every((stat) => stat.disabled),
      ),
      runSearch: async (
        api: "trade" | "bulk",
        currency: CommonCurrency,
        control: SearchControl,
      ) =>
        api === "bulk"
          ? await searchBulk(props.item, itemFilters.value, currency, control)
          : await searchListings(
              props.item,
              itemFilters.value,
              itemStats.value,
              control,
            ),
      tradeResults,
      noUniqueSelection,
      showSupportLinks,
      presets: computed(() =>
        presets.value.presets.map((preset) => ({
          id: preset.id,
          active: preset.id === presets.value.active,
        })),
      ),
      selectPreset(id: string) {
        presets.value.active = id;
      },
      makeTradeLink() {
        const { league } = itemFilters.value.trade;
        const isBulk = tradeAPI.value === "bulk";
        const query = isBulk
          ? createBulkRequest(itemFilters.value, props.item, [
              "exalted",
              "divine",
            ])
          : createTradeRequest(itemFilters.value, itemStats.value, props.item);
        return tradeSiteLink(isBulk ? "exchange" : "search", league, query);
      },
      showItemCheck: computed(() => widget.value.showItemCheck),
    };
  },
});
</script>
