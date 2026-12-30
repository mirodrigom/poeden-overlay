<template>
  <div
    style="top: 0; left: 0; height: 100%; width: 100%; position: absolute"
    class="pointer-events-none flex h-full grow"
    :class="{
      'flex-row': clickPosition === 'stash' || isBrowserShown,
      'flex-row-reverse': clickPosition === 'inventory' && !isBrowserShown,
    }"
  >
    <div
      v-if="!isBrowserShown"
      class="layout-column shrink-0"
      style="width: var(--game-panel)"
    ></div>
    <compact-price
      v-if="compact"
      :item="compact.item"
      :price="compact.price"
      class="mx-2 shrink-0 self-start"
      :style="{ marginTop: compactTop }"
      @close="closePriceCheck"
      @expand="isExpanded = true"
    />
    <div
      v-else
      id="price-window"
      :class="$style.window"
      class="layout-column pointer-events-auto shrink-0 text-gray-200"
      style="width: 28.75rem"
    >
      <AppTitleBar
        @close="closePriceCheck"
        @click="openLeagueSelection"
        :title="title"
      >
        <ui-popover
          v-if="stableOrbCost && xchgRateCurrency?.id"
          trigger="click"
          boundary="#price-window"
        >
          <template #target>
            <button>
              <i class="fas fa-exchange-alt" /> {{ stableOrbCost }}
            </button>
          </template>
          <template #content>
            <item-quick-price
              class="text-base"
              :price="{
                min: stableOrbCost,
                max: stableOrbCost,
                currency: xchgRateCurrency.id,
              }"
              item-img="/images/divine.png"
            />
            <div v-for="i in 9" :key="i">
              <div class="pl-1">
                {{ i / 10 }} div ⇒ {{ Math.round((stableOrbCost * i) / 10) }}
                {{ xchgRateCurrency.abbrev }}
              </div>
            </div>
          </template>
        </ui-popover>
        <i v-else-if="xchgRateLoading()" class="fas fa-dna fa-spin px-2" />
        <div v-else class="w-8" />
      </AppTitleBar>
      <div class="layout-column min-h-0 grow">
        <background-info />
        <check-position-circle
          v-if="showCheckPos"
          :position="checkPosition"
          style="z-index: -1"
        />
        <wrong-language
          v-if="item?.isErr() && item.error.gameLanguage"
          :language="item.error.gameLanguage"
          :hold-key="isFollowingMouse ? config.hotkeyHold : undefined"
          @switched="checkItem(item.error.rawText)"
        />
        <template v-else-if="item?.isErr()">
          <ui-error-box class="m-4">
            <template #name>{{ t(item.error.name) }}</template>
            <p>{{ t(item.error.message) }}</p>
          </ui-error-box>
          <pre
            class="m-4 min-h-0 overflow-y-auto whitespace-pre-wrap break-words rounded bg-gray-900 p-2"
            >{{ item.error.rawText }}</pre>
        </template>
        <template v-else-if="item?.isOk()">
          <unidentified-resolver
            :item="item.value"
            @identify="handleIdentification($event)"
          />
          <checked-item
            v-if="isLeagueSelected"
            :item="item.value"
            :advanced-check="advancedCheck"
          />
        </template>
        <template v-else-if="poe1">
          <poe1-unidentified-resolver
            :item="poe1.item"
            @identify="identifyPoe1($event)"
          />
          <poe1-checked-item
            v-if="isLeagueSelected"
            :item="poe1.item"
            :price="poe1.price"
          />
        </template>
        <p v-else-if="isReading" class="m-4 text-gray-400" role="status">
          {{ t("please_wait") }}
        </p>
        <div v-if="isBrowserShown" class="truncate bg-gray-900 px-6 py-2">
          <i18n-t keypath="app.toggle_browser_hint" tag="div">
            <span class="rounded bg-gray-400 px-1 text-gray-900">{{
              overlayKey
            }}</span>
          </i18n-t>
        </div>
      </div>
    </div>
    <webview
      v-if="isBrowserShown"
      ref="iframeEl"
      partition="persist:poeden-trade"
      @did-navigate="handleBrowserNavigate"
      class="pointer-events-auto h-full min-w-0 flex-1"
      style="max-width: 72rem"
    />
    <div v-else class="layout-column min-w-0 flex-1">
      <div
        class="flex"
        :class="{
          'flex-row': clickPosition === 'stash',
          'flex-row-reverse': clickPosition === 'inventory',
        }"
      >
        <related-items
          v-if="item?.isOk() && !compactPrice"
          class="pointer-events-auto"
          :item="item.value"
          :click-position="clickPosition"
        />
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import {
  defineAsyncComponent,
  defineComponent,
  inject,
  PropType,
  shallowRef,
  watch,
  computed,
  nextTick,
  provide,
  ref,
} from "vue";
import { Result, ok, err } from "neverthrow";
import { useI18n } from "vue-i18n";
import { gameLanguageOf } from "@/parser/game-language";
import UiErrorBox from "@/web/ui/UiErrorBox.vue";
import UiPopover from "@/web/ui/Popover.vue";
import CheckedItem from "./CheckedItem.vue";
import CompactPrice from "./CompactPrice.vue";
import { createSearchKeeper } from "./trade/common";
import { getDetailsId, isValuableBasetype } from "./trends/getDetailsId";
import BackgroundInfo from "./BackgroundInfo.vue";
import { MainProcess, Host } from "@/web/background/IPC";
import { usePoeninja } from "../background/Prices";
import { usePoedenAccount } from "../background/Poeden";
import { useLeagues } from "@/web/background/Leagues";
import { AppConfig } from "@/web/Config";
import { ItemCategory, ItemRarity, parseClipboard, ParsedItem } from "@/parser";
import RelatedItems from "./related-items/RelatedItems.vue";
import UnidentifiedResolver from "./unidentified-resolver/UnidentifiedResolver.vue";
import CheckPositionCircle from "./CheckPositionCircle.vue";
import WrongLanguage from "./WrongLanguage.vue";
import AppTitleBar from "@/web/ui/AppTitlebar.vue";
import { openSettings } from "../settings/sections";
import ItemQuickPrice from "@/web/ui/ItemQuickPrice.vue";
import {
  PriceCheckWidget,
  WidgetManager,
  WidgetSpec,
} from "../overlay/interfaces";
import { loadUltraLateItems } from "@/assets/data";
import type { ParsedItem as Poe1Item } from "@/poe1/parser";
import type { Poe1Price } from "@/poe1/prices";

/** With no answer after this, the listings are shown. */
const PRICE_WAIT_MS = 1500;

type ParseError = {
  name: string;
  message: string;
  rawText: ParsedItem["rawText"];
  /** Only if it is not the one of the overlay */
  gameLanguage?: string;
};

export default defineComponent({
  widget: {
    type: "price-check",
    instances: "single",
    initInstance: (): PriceCheckWidget => {
      return {
        wmId: 0,
        wmType: "price-check",
        wmTitle: "",
        wmWants: "hide",
        wmZorder: "exclusive",
        wmFlags: ["hide-on-blur", "menu::skip"],
        showRateLimitState: false,
        apiLatencySeconds: 2,
        collapseListings: "api",
        smartInitialSearch: true,
        lockedInitialSearch: true,
        activateStockFilter: false,
        tradeInOverlay: true,
        hotkey: "D",
        hotkeyHold: "Ctrl",
        hotkeyLocked: "Ctrl + Alt + D",
        showSeller: false,
        searchStatRange: 10,
        showCursor: true,
        requestPricePrediction: false,
        // New Settings EE2
        defaultAllSelected: false,
        itemHoverTooltip: "keybind",
        alwaysShowTier: false,
        coreCurrency: "exalted",
        currencyVolume: "both",
        initialDelay: 48,
        defaultCurrency: null,
        listingType: "securable",
        savedAugments: {},
        showItemCheck: true,
      };
    },
  } satisfies WidgetSpec,
  components: {
    AppTitleBar,
    CheckedItem,
    CompactPrice,
    UnidentifiedResolver,
    // Only for the players of that game
    Poe1CheckedItem: defineAsyncComponent(
      async () => await import("@/poe1/price-check/CheckedItem.vue"),
    ),
    Poe1UnidentifiedResolver: defineAsyncComponent(
      async () => await import("@/poe1/price-check/UnidentifiedResolver.vue"),
    ),
    BackgroundInfo,
    RelatedItems,
    CheckPositionCircle,
    ItemQuickPrice,
    UiErrorBox,
    UiPopover,
    WrongLanguage,
  },
  props: {
    config: {
      type: Object as PropType<PriceCheckWidget>,
      required: true,
    },
  },
  setup(props) {
    const leagueId = computed(() => AppConfig().leagueId);

    watch(
      () => leagueId.value,
      () => {
        // still need this for when leagueId changes
        loadUltraLateItems();
      },
      { immediate: true },
    );

    const wm = inject<WidgetManager>("wm")!;
    const {
      xchgRate,
      xchgRateCurrency,
      initialLoading: xchgRateLoading,
      queuePricesFetch,
      findPriceByQuery,
      divineRates,
    } = usePoeninja();
    const account = usePoedenAccount();

    nextTick(() => {
      props.config.wmWants = "hide";
      props.config.wmFlags = ["hide-on-blur", "menu::skip"];
    });

    const item = ref<null | Result<ParsedItem, ParseError>>(null);
    const poe1 = shallowRef<{ item: Poe1Item; price?: Poe1Price } | null>(null);
    const isReading = shallowRef(false);
    let checkId = 0;
    const advancedCheck = shallowRef(false);
    /** The player asked for the filters of an item that has a known price */
    const isExpanded = shallowRef(false);
    const checkPosition = shallowRef({ x: 1, y: 1 });

    MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
      if (e.target !== "price-check") return;
      performance.mark("price-check-event");

      if (Host.isElectron && !e.focusOverlay) {
        // everything in CSS pixels
        const width = 28.75 * AppConfig().fontSize;
        const screenX =
          e.position.x - window.screenX > window.innerWidth / 2
            ? window.screenX +
              window.innerWidth -
              wm.poePanelWidth.value -
              width
            : window.screenX + wm.poePanelWidth.value;
        MainProcess.sendEvent({
          name: "OVERLAY->MAIN::track-area",
          payload: {
            holdKey: props.config.hotkeyHold,
            closeThreshold: 2.5 * AppConfig().fontSize,
            from: e.position,
            area: {
              x: screenX,
              y: window.screenY,
              width,
              height: window.innerHeight,
            },
            dpr: window.devicePixelRatio,
          },
        });
      }
      closeBrowser();
      isExpanded.value = false;
      wm.show(props.config.wmId);
      checkPosition.value = e.position;
      advancedCheck.value = e.focusOverlay;
      performance.mark("price-check-start-handling-item");
      checkItem(e.clipboard, e.item as ParsedItem | undefined);
      performance.mark("price-check-event-end");
    });

    function checkItem(clipboard: string, parsed?: ParsedItem) {
      checkId++;
      poe1.value = null;
      isReading.value = false;
      if (AppConfig().game === "poe1") {
        item.value = null;
        checkPoe1(clipboard);
        return;
      }
      item.value = handleItemPaste(clipboard, parsed);

      if (item.value.isOk()) {
        queuePricesFetch();
      }
    }

    function toParseError(error: string, rawText: string): ParseError {
      const gameLanguage = gameLanguageOf(error);
      return {
        name: error,
        message: `${error}_help`,
        rawText,
        gameLanguage,
      };
    }

    async function checkPoe1(clipboard: string) {
      const id = checkId;
      isReading.value = true;
      queuePricesFetch();
      try {
        const [{ loadData }, { parseClipboard }] = await Promise.all([
          import("@/poe1/data"),
          import("@/poe1/parser"),
        ]);
        await loadData(AppConfig().language);
        const parsed = parseClipboard(clipboard);
        if (id !== checkId) return;
        if (parsed.isErr()) {
          item.value = err(toParseError(parsed.error, clipboard));
        } else {
          await showPoe1(parsed.value, id);
        }
      } catch (e) {
        if (id !== checkId) return;
        console.error(e);
        item.value = err(toParseError("item.parse_error", clipboard));
      } finally {
        if (id === checkId) isReading.value = false;
      }
    }

    async function showPoe1(parsed: Poe1Item, id: number) {
      const search = findPoe1Price(parsed);
      const price = await Promise.race([
        search,
        new Promise<"late">((resolve) =>
          setTimeout(() => resolve("late"), PRICE_WAIT_MS),
        ),
      ]);
      if (id !== checkId) return;
      if (price !== "late") {
        poe1.value = { item: parsed, price };
        return;
      }
      // The listings are already on the screen: the price goes above them.
      isExpanded.value = true;
      poe1.value = { item: parsed };
      const found = await search;
      if (id === checkId && found) poe1.value = { item: parsed, price: found };
    }

    async function findPoe1Price(parsed: Poe1Item) {
      const league = leagues.selected.value;
      if (!account.connected.value || !league?.isPopular) return undefined;
      try {
        const { findPrice } = await import("@/poe1/prices");
        return await findPrice(parsed, league.id, divineRates.value.chaos);
      } catch (e) {
        // The listings do not need it.
        console.warn(e);
        return undefined;
      }
    }

    async function identifyPoe1(identified: Poe1Item) {
      await showPoe1(identified, ++checkId);
    }

    function handleItemPaste(
      clipboard: string,
      parsed?: ParsedItem,
    ): Result<ParsedItem, ParseError> {
      const newItem = (parsed ? ok(parsed) : parseClipboard(clipboard))
        .andThen((item) =>
          (item.category === ItemCategory.HeistContract &&
            item.rarity !== ItemRarity.Unique) ||
          (item.category === ItemCategory.Sentinel &&
            item.rarity !== ItemRarity.Unique)
            ? err("item.unknown")
            : ok(item),
        )
        .mapErr((error) => toParseError(error, clipboard));
      performance.mark("price-check-parse-end");
      return newItem;
    }

    function handleIdentification(identified: ParsedItem) {
      item.value = ok(identified);
    }

    MainProcess.onEvent("MAIN->OVERLAY::hide-exclusive-widget", () => {
      wm.hide(props.config.wmId);
    });

    watch(
      () => props.config.wmWants,
      (state) => {
        if (state === "hide") {
          closeBrowser();
        }
      },
    );

    const leagues = useLeagues();
    const title = computed(() => leagues.selectedId.value || "PoEden Overlay");
    const stableOrbCost = computed(() =>
      xchgRate.value ? Math.round(xchgRate.value) : null,
    );
    const isBrowserShown = computed(() =>
      props.config.wmFlags.includes("has-browser"),
    );
    const overlayKey = computed(() => AppConfig().overlayKey);
    /** Rares have no reference price: for those the filters are what matters. */
    const compact = computed(() => {
      if (poe1.value) {
        const { item, price } = poe1.value;
        const isHidden = isExpanded.value || isBrowserShown.value;
        return price && !isHidden && !isPoe1Base(item)
          ? { item, price }
          : undefined;
      }
      return compactPrice.value && item.value?.isOk()
        ? { item: item.value.value as ParsedItem, price: compactPrice.value }
        : undefined;
    });
    const isPoe1Base = (item: Poe1Item) =>
      Boolean(item.info.craftable) && item.rarity !== "Unique";
    const compactPrice = computed(() => {
      if (isExpanded.value || isBrowserShown.value) return undefined;
      if (!item.value?.isOk()) return undefined;
      const parsed = item.value.value as ParsedItem;
      if (isValuableBasetype(parsed)) return undefined;
      const query = getDetailsId(parsed);
      return query && findPriceByQuery(query);
    });
    /** Level with the item, without leaving the screen */
    const compactTop = computed(() => {
      const y = checkPosition.value.y - window.screenY;
      return `clamp(1rem, ${Math.round(y)}px - 3rem, 100vh - 22rem)`;
    });
    const showCheckPos = computed(
      () => wm.active.value && props.config.showCursor,
    );
    /** Until the mouse reaches the window */
    const isFollowingMouse = computed(() => !wm.active.value);
    const isLeagueSelected = computed(() => Boolean(leagues.selectedId.value));
    const clickPosition = computed(() => {
      return checkPosition.value.x > window.screenX + window.innerWidth / 2
        ? "inventory"
        : "stash";
      // or {chat, vendor, center of screen}
    });

    watch(isBrowserShown, (isShown) => {
      if (isShown) {
        wm.setFlag(props.config.wmId, "hide-on-blur", false);
        wm.setFlag(props.config.wmId, "invisible-on-blur", true);
      } else {
        wm.setFlag(props.config.wmId, "invisible-on-blur", false);
        wm.setFlag(props.config.wmId, "hide-on-blur", true);
      }
    });

    function closePriceCheck() {
      if (AppConfig().overlayAlwaysClose) {
        Host.sendEvent({
          name: "OVERLAY->MAIN::focus-game",
          payload: undefined,
        });
      } else if (!Host.isElectron) {
        wm.hide(props.config.wmId);
      } else {
        // With the browser, losing the focus does not hide it.
        if (isBrowserShown.value) wm.hide(props.config.wmId);
        Host.sendEvent({
          name: "OVERLAY->MAIN::focus-game",
          payload: undefined,
        });
      }
    }

    function openLeagueSelection() {
      openSettings(wm, "prices");
    }

    const iframeEl = shallowRef<HTMLIFrameElement | null>(null);

    let tradeLink = "";
    let shouldReopen = createSearchKeeper(AppConfig().game);

    function handleBrowserNavigate(e: Event & { url: string }) {
      if (shouldReopen(e.url)) iframeEl.value!.src = tradeLink;
    }

    function showBrowser(url: string) {
      tradeLink = url;
      shouldReopen = createSearchKeeper(AppConfig().game);
      wm.setFlag(props.config.wmId, "has-browser", true);
      nextTick(() => {
        iframeEl.value!.src = url;
      });
    }

    function closeBrowser() {
      wm.setFlag(props.config.wmId, "has-browser", false);
    }

    provide<(url: string) => void>("builtin-browser", showBrowser);

    const { t } = useI18n();

    return {
      t,
      clickPosition,
      isBrowserShown,
      iframeEl,
      handleBrowserNavigate,
      closePriceCheck,
      title,
      stableOrbCost,
      xchgRateCurrency,
      xchgRateLoading,
      showCheckPos,
      checkPosition,
      item,
      checkItem,
      isFollowingMouse,
      isExpanded,
      compactPrice,
      compact,
      poe1,
      isReading,
      identifyPoe1,
      compactTop,
      advancedCheck,
      handleIdentification,
      overlayKey,
      isLeagueSelected,
      openLeagueSelection,
    };
  },
});
</script>

<style lang="postcss" module>
.window {
  @apply border-x border-gold-700;
  background: rgb(29 33 37 / var(--window-alpha));
}
</style>
