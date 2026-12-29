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
    />
    <stack-value :filters="itemFilters" :item="item" />
    <div v-if="showSupportLinks" class="mt-auto border border-dashed p-2">
      <!-- <div class="mb-1">
        {{ t("Support development on") }}
        <a
          href="https://patreon.com/awakened_poe_trade"
          class="inline-flex align-middle animate__animated animate__fadeInRight"
          target="_blank"
          ><img class="inline h-5" src="/images/Patreon.svg"
        /></a>
      </div> -->
      <i18n-t keypath="app.thanks_3rd_party" tag="div">
        <a
          href="https://poe.ninja/support"
          target="_blank"
          class="rounded bg-gray-900 px-1"
          >poe.ninja</a
        >
      </i18n-t>
    </div>
    <tip v-else-if="showTip" :selected="showTip" />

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
import { apiToSatisfySearch, tradeSiteLink } from "./trade/common";
import PriceTrend from "./trends/PriceTrend.vue";
import FiltersBlock from "./filters/FiltersBlock.vue";
import { createPresets } from "./filters/create-presets";
import StackValue from "./stack-value/StackValue.vue";
import FilterName from "./filters/FilterName.vue";
import Tip from "../help/Tip.vue";
import { createTradeRequest } from "./trade/pathofexile-trade";
import { createTradeRequest as createBulkRequest } from "./trade/pathofexile-bulk";
import { AppConfig, TipsFrequency } from "@/web/Config";
import { FilterPreset } from "./filters/interfaces";
import { PriceCheckWidget } from "../overlay/interfaces";
import { useLeagues } from "@/web/background/Leagues";
import { randomTip, TIP_FREQUENCY_MAP } from "../help/tips";
import ItemCheckLinks from "../item-check/ItemCheckLinks.vue";

let _showSupportLinksCounter = 0;
let _showTipCounter = 15;

export default defineComponent({
  name: "CheckedItem",
  emits: ["item-editor-selection"],
  components: {
    TradeResults,
    PriceTrend,
    FiltersBlock,
    FilterName,
    StackValue,
    Tip,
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
    const showTip = ref(0);
    watch(
      () => props.item,
      (cItem, pItem) => {
        if (_showSupportLinksCounter >= 13) {
          showSupportLinks.value = true;
          _showSupportLinksCounter = 0;
        } else {
          showSupportLinks.value = false;
          if (
            AppConfig().tipsFrequency !== TipsFrequency.Never &&
            (AppConfig().tipsFrequency === TipsFrequency.Always ||
              _showTipCounter >= TIP_FREQUENCY_MAP[AppConfig().tipsFrequency])
          ) {
            _showTipCounter = 0;
            showTip.value = randomTip();
          } else {
            showTip.value = 0;
            if (cItem !== pItem) {
              _showTipCounter += 1;
            }
          }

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
      tradeResults,
      showTip,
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
