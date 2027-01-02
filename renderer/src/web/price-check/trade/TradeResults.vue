<template>
  <section class="layout-column min-h-0" :aria-label="t(':title')">
    <div class="mb-2 flex items-center gap-2">
      <button
        class="btn"
        :class="{ [$style.stale]: isStale }"
        :disabled="isSearching"
        @click="search()"
        @mouseenter="searchSoon"
        @mouseleave="cancelSoon"
      >
        {{ t(":search") }}
      </button>
      <online-filter :filters="filters" :api="api" />
      <div v-if="api === 'bulk'" class="flex gap-1">
        <button
          v-for="c in currencies"
          :key="c"
          class="rounded border px-1"
          :class="c === currency ? 'border-gold-700' : 'border-transparent'"
          :aria-pressed="c === currency"
          @click="choose(c)"
        >
          <img
            :src="currencyIcon(c)"
            :alt="CURRENCIES[c].name"
            :title="CURRENCIES[c].name"
            class="h-5 w-5 object-contain"
          />
        </button>
      </div>
      <span class="flex-1 text-right text-gray-500">
        <template v-if="found">{{ t(":total", [found.total]) }}</template>
        <button
          v-if="minutesOld"
          class="ml-1 text-gray-400 hover:text-gray-100"
          :title="t(':refresh')"
          @click="search(true)"
        >
          · {{ t(":saved", [minutesOld]) }} <i class="fas fa-redo text-xs"></i>
        </button>
      </span>
      <trade-links ref="links" class="h-7" :get-link="getLink" />
    </div>

    <p
      v-if="isSearching"
      class="py-2"
      :class="secondsLeft ? 'text-red-400' : 'text-gray-400'"
      role="status"
    >
      {{ secondsLeft ? t(":waiting", [secondsLeft]) : t(":searching") }}
    </p>
    <div
      v-else-if="failure"
      class="rounded border border-red-700 p-2"
      role="alert"
    >
      <p>{{ t(`:error_${failure.reason}`) }}</p>
      <p v-if="failure.message" class="text-gray-500">{{ failure.message }}</p>
      <button
        v-if="failure.reason === 'sign_in' || failure.reason === 'blocked'"
        class="btn mt-2"
        @click="links?.search()"
      >
        {{ t(":open_site") }}
      </button>
    </div>
    <template v-else-if="found">
      <p v-if="wasWithoutStats" class="mb-2 text-orange-400">
        {{ t(":no_stats") }}
      </p>
      <p v-if="!found.listed.length" class="py-2 text-gray-400">
        {{ t(":none") }}
      </p>
      <ul v-else :class="$style.list">
        <li v-for="r in found.listed" :key="r.id" :class="$style.row">
          <component
            :is="canOpen(r) ? 'button' : 'div'"
            class="flex w-full items-center gap-2 px-2 py-1 text-left"
            :aria-expanded="canOpen(r) ? opened === r.id : undefined"
            @click="canOpen(r) && toggle(r.id)"
          >
            <span class="flex w-32 shrink-0 items-center gap-1">
              <currency-amount
                v-if="r.price && isCommon(r.price.currency)"
                :amount="r.price.amount"
                :currency="r.price.currency"
              />
              <span
                v-else-if="r.price"
                class="inline-flex min-w-0 items-center gap-1 text-gold-400"
                :title="`${displayRounding(r.price.amount)} ${currencyName(r.price.currency)}`"
              >
                <template v-if="converted(r.price)"
                  >≈<currency-amount v-bind="converted(r.price)!"
                /></template>
                <span v-else class="truncate"
                  >{{ displayRounding(r.price.amount) }}
                  {{ currencyName(r.price.currency) }}</span
                >
              </span>
              <span v-else class="text-gray-500">{{ t(":no_price") }}</span>
              <span v-if="r.count > 1" class="text-gray-500"
                >×{{ r.count }}</span
              >
            </span>
            <span v-if="filters.itemLevel" class="w-12 shrink-0 text-gray-400"
              >iLvl {{ r.itemLevel }}</span
            >
            <span
              v-if="r.stock"
              class="w-12 shrink-0 text-right text-gray-400"
              >{{ t(":stock", [r.stock]) }}</span
            >
            <span
              class="w-4 shrink-0 text-center"
              :title="
                t(r.isInstant ? ':instant' : r.isOnline ? ':online' : ':away')
              "
              ><i
                class="fas text-xs"
                :class="
                  r.isInstant
                    ? 'fa-bolt text-gold-400'
                    : r.isOnline
                      ? 'fa-circle text-green-500'
                      : 'fa-circle text-gray-600'
                "
            /></span>
            <span class="min-w-0 flex-1 truncate text-gray-400">{{
              r.seller
            }}</span>
            <span class="shrink-0 text-xs text-gray-500">{{ r.age }}</span>
          </component>
          <div v-if="opened === r.id" class="px-2 pb-2">
            <p v-for="(mod, i) in r.mods" :key="i" class="flex gap-2">
              <span class="flex-1 text-blue-300">{{ mod.text }}</span>
              <span class="text-gray-500">{{ mod.tier }}</span>
            </p>
            <button v-if="r.whisper" class="btn mt-1" @click="write(r.whisper)">
              {{ t(":write") }}
            </button>
          </div>
        </li>
      </ul>
    </template>
    <p v-else class="py-2 text-gray-400">{{ t(":not_yet") }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watch } from "vue";
import { useNow } from "@vueuse/core";
import { TRADE_TAG_TO_REF } from "@/assets/data";
import { AppConfig } from "@/web/Config";
import { Host } from "@/web/background/IPC";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import CurrencyAmount from "@/web/ui/CurrencyAmount.vue";
import {
  CURRENCIES,
  currencyIcon,
  type CommonCurrency,
} from "@/web/ui/currencies";
import type { ItemFilters } from "../filters/interfaces";
import {
  SearchError,
  Superseded,
  type Listing,
  type Listings,
  type SearchControl,
} from "./listings";
import OnlineFilter from "./OnlineFilter.vue";
import TradeLinks from "./TradeLinks.vue";

const props = defineProps<{
  item: object;
  filters: Pick<ItemFilters, "trade" | "itemLevel">;
  stats: object[];
  api: "trade" | "bulk";
  getLink: () => string;
  /** A rare is searched with none of its stats */
  isWithoutStats: boolean;
  /** The ones to pay with in the exchange, the most useful first */
  currencies: CommonCurrency[];
  runSearch: (
    api: "trade" | "bulk",
    currency: CommonCurrency,
    control: SearchControl,
  ) => Promise<Listings>;
}>();

const { t } = useI18nNs("listings");

const links = shallowRef<InstanceType<typeof TradeLinks> | null>(null);
const found = shallowRef<Listings | null>(null);
const failure = shallowRef<SearchError | null>(null);
const isSearching = shallowRef(false);
/** Nothing was searched with these filters. */
const isStale = shallowRef(true);
const wasWithoutStats = shallowRef(false);
const opened = shallowRef<string | null>(null);

const waitUntil = shallowRef<number | null>(null);
const now = useNow({ interval: 500 });
const secondsLeft = computed(() =>
  waitUntil.value === null
    ? 0
    : Math.max(0, Math.ceil((waitUntil.value - now.value.getTime()) / 1000)),
);

/** The answer comes from a search like this one, made a while ago. */
const minutesOld = computed(() =>
  found.value
    ? Math.max(0, Math.floor((now.value.getTime() - found.value.at) / 60_000))
    : 0,
);

const isCommon = (tag: string): tag is CommonCurrency =>
  Object.hasOwn(CURRENCIES, tag);

const { cachedCurrencyByQuery } = usePoeninja();
const currencyName = (tag: string) => TRADE_TAG_TO_REF.get(tag) ?? tag;

/** Some ask for other orbs, such as Greater Exalted ones. */
function converted(price: { amount: number; currency: string }) {
  // The prices of Path of Exile 1 are not by name here.
  if (AppConfig().game === "poe1") return undefined;
  const name = TRADE_TAG_TO_REF.get(price.currency);
  const value =
    name && cachedCurrencyByQuery({ ns: "ITEM", name }, price.amount);
  if (!value) return undefined;
  const { min, currency } = value;
  return {
    amount: min,
    currency: currency === "div" ? ("divine" as const) : currency,
  };
}

const currency = shallowRef<CommonCurrency>("exalted");
watch(
  () => props.item,
  () => {
    currency.value = props.currencies[0];
  },
  { immediate: true },
);

async function choose(chosen: CommonCurrency) {
  currency.value = chosen;
  await search();
}

let searchId = 0;
onUnmounted(() => {
  searchId++;
  cancelSoon();
});

/** So passing over the button on the way to another place does not search */
const HOVER_MS = 150;
let hover: ReturnType<typeof setTimeout> | undefined;

/** Only once for the same filters: without changing them, the answer is the same. */
function searchSoon() {
  cancelSoon();
  hover = setTimeout(() => {
    if (isStale.value && !isSearching.value) search();
  }, HOVER_MS);
}

function cancelSoon() {
  clearTimeout(hover);
}

async function search(isRefresh = false) {
  const id = ++searchId;
  found.value = null;
  failure.value = null;
  opened.value = null;
  waitUntil.value = null;
  isStale.value = false;
  isSearching.value = true;
  wasWithoutStats.value = props.api === "trade" && props.isWithoutStats;
  const control = {
    isRefresh,
    isCurrent: () => id === searchId,
    onWait: (until: number | null) => {
      if (id === searchId) waitUntil.value = until;
    },
  };
  try {
    const result = await props.runSearch(props.api, currency.value, control);
    if (id === searchId) found.value = result;
  } catch (e) {
    if (e instanceof Superseded || id !== searchId) return;
    if (!(e instanceof SearchError)) throw e;
    failure.value = e;
  } finally {
    if (id === searchId) isSearching.value = false;
  }
}

watch(
  () => [props.filters, props.stats],
  () => {
    isStale.value = true;
  },
  { deep: true },
);

// Checking an item does not search: the player chooses the filters first.
watch(
  () => props.item,
  () => {
    searchId++;
    cancelSoon();
    found.value = null;
    failure.value = null;
    waitUntil.value = null;
    isSearching.value = false;
    isStale.value = true;
  },
);

const canOpen = (r: Listing) => r.mods.length > 0 || Boolean(r.whisper);
const toggle = (id: string) => {
  opened.value = opened.value === id ? null : id;
};

/** It is written in the chat; the player sends it. */
function write(text: string) {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "write-whisper", text },
  });
}

defineExpose({ search });
</script>

<style lang="postcss" module>
.list {
  @apply overflow-y-auto border border-gray-700;
  min-height: 8rem;
}

.row {
  &:nth-child(odd) {
    background: rgb(255 255 255 / 0.03);
  }

  & > button:hover {
    background: rgb(255 255 255 / 0.08);
  }
}

.stale {
  @apply bg-gold-700 text-gray-900;
}
</style>
