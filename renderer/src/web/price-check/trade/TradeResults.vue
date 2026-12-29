<template>
  <section class="layout-column min-h-0" :aria-label="t(':title')">
    <div class="mb-2 flex items-center gap-2">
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
            :src="CURRENCIES[c].icon"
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
      <button
        class="btn"
        :class="{ [$style.stale]: isStale }"
        :disabled="isSearching"
        @click="search()"
      >
        {{ t(":search") }}
      </button>
      <trade-links ref="links" class="h-7" :get-link="getLink" />
    </div>

    <p v-if="isSearching" class="py-2 text-gray-400" role="status">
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
      <p v-if="isWithoutStats" class="mb-2 text-orange-400">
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
              <span v-else-if="r.price" class="truncate text-gold-400"
                >{{ displayRounding(r.price.amount) }}
                {{ r.price.currency }}</span
              >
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
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watch } from "vue";
import { useNow } from "@vueuse/core";
import { ItemRarity, type ParsedItem } from "@/parser";
import { Host } from "@/web/background/IPC";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import CurrencyAmount from "@/web/ui/CurrencyAmount.vue";
import { CURRENCIES, type CommonCurrency } from "@/web/ui/currencies";
import type { ItemFilters, StatFilter } from "../filters/interfaces";
import { getDetailsId } from "../trends/getDetailsId";
import { tradeTag } from "./common";
import {
  SearchError,
  Superseded,
  searchBulk,
  searchListings,
  type Listing,
  type Listings,
} from "./listings";
import OnlineFilter from "./OnlineFilter.vue";
import TradeLinks from "./TradeLinks.vue";

const props = defineProps<{
  item: ParsedItem;
  filters: ItemFilters;
  stats: StatFilter[];
  api: "trade" | "bulk";
  getLink: () => string;
}>();

const { t } = useI18nNs("listings");
const { findPriceByQuery } = usePoeninja();

const links = shallowRef<InstanceType<typeof TradeLinks> | null>(null);
const found = shallowRef<Listings | null>(null);
const failure = shallowRef<SearchError | null>(null);
const isSearching = shallowRef(false);
/** The filters changed after the search */
const isStale = shallowRef(false);
const isWithoutStats = shallowRef(false);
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

const currencies = computed(() =>
  (["exalted", "chaos", "divine"] as const).filter(
    (c) => c !== tradeTag(props.item),
  ),
);
const currency = shallowRef<CommonCurrency>("exalted");
watch(
  () => props.item,
  (item) => {
    const query = getDetailsId(item);
    const divines = (query && findPriceByQuery(query)?.primaryValue) || 0;
    const [first] = currencies.value;
    currency.value =
      divines >= 1 && currencies.value.includes("divine") ? "divine" : first;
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
});

async function search(isRefresh = false) {
  const id = ++searchId;
  const { item, filters, stats, api } = props;
  found.value = null;
  failure.value = null;
  opened.value = null;
  waitUntil.value = null;
  isStale.value = false;
  isSearching.value = true;
  isWithoutStats.value =
    api === "trade" &&
    item.rarity === ItemRarity.Rare &&
    stats.every((stat) => stat.disabled);
  const control = {
    isRefresh,
    isCurrent: () => id === searchId,
    onWait: (until: number | null) => {
      if (id === searchId) waitUntil.value = until;
    },
  };
  try {
    const result =
      api === "bulk"
        ? await searchBulk(item, filters, currency.value, control)
        : await searchListings(item, filters, stats, control);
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
