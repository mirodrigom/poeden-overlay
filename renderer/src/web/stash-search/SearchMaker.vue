<template>
  <div class="flex flex-1 flex-col gap-2">
    <div class="flex flex-wrap gap-1">
      <button
        v-for="name in [WAYSTONES, ...TABLETS, VENDOR]"
        :key="name"
        class="btn"
        :class="{ '!bg-gold-400 !text-gray-900': name === search.kind }"
        :aria-pressed="name === search.kind"
        @click="choose(name)"
      >
        {{ kindName(name) }}
      </button>
    </div>
    <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
      <button v-if="isVendor" class="btn" @click="chooseUsual">
        {{ t(":choose_usual") }}
      </button>
      <label v-else class="flex items-center gap-2">
        {{ search.kind === WAYSTONES ? t(":min_tier") : t(":min_uses") }}
        <input
          v-model.number="search.min"
          class="setting-text w-14 py-0.5 text-center"
          type="number"
          min="1"
          :max="search.kind === WAYSTONES ? 16 : 99"
        />
      </label>
      <label class="flex items-center gap-2">
        <input v-model="search.needsAll" type="checkbox" />
        {{ t(":needs_all") }}
      </label>
      <input
        v-model="filter"
        class="setting-text ml-auto w-64 py-0.5"
        type="search"
        spellcheck="false"
        :placeholder="t(':filter')"
        :aria-label="t(':filter')"
      />
    </div>
    <div
      v-if="isTablet"
      class="rounded-sm border border-gray-700 bg-gray-900 px-3 py-2"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <min-price-input :value="from" :label="t(':valuable_from')" />
        <button
          class="btn"
          :disabled="isSearching || !!found"
          @click="lookAtExpensive(false)"
        >
          <i
            v-if="asking === EXPENSIVE"
            class="fas fa-circle-notch fa-spin"
            aria-hidden="true"
          />
          <i v-else-if="found" class="fas fa-check" aria-hidden="true" />
          {{ t(":see_expensive") }}
        </button>
        <button
          v-if="found"
          class="btn-icon h-8 w-8"
          :disabled="isSearching"
          :aria-label="tListings(':refresh')"
          :title="tListings(':refresh')"
          @click="lookAtExpensive(true)"
        >
          <i class="fas fa-sync-alt" aria-hidden="true" />
        </button>
        <button
          class="btn"
          :disabled="!valuable.length"
          @click="chooseValuable"
        >
          {{ t(":choose_valuable", [valuable.length]) }}
        </button>
      </div>
      <p v-if="secondsLeft" class="mt-1.5 text-red-400" role="status">
        {{ tListings(":waiting", [secondsLeft]) }}
      </p>
      <p v-else-if="isSearching" class="mt-1.5 text-gray-400" role="status">
        {{ tListings(":searching") }}
      </p>
      <p v-else-if="failure" class="mt-1.5 text-red-400" role="alert">
        {{ tListings(`:error_${failure.reason}`) }}
      </p>
      <p v-else class="mt-1.5 text-gray-400" role="status">
        {{
          !found
            ? t(":price_help")
            : found.seen
              ? t(valuable.length ? ":then_choose" : ":expensive_help", [
                  found.seen,
                ])
              : t(":expensive_none")
        }}
      </p>
    </div>
    <ul class="flex-1 basis-0 overflow-y-auto pr-2" style="min-height: 9rem">
      <li
        v-for="mod in shownMods"
        :key="mod.text"
        class="flex items-center gap-2 border-b border-gray-800 py-1"
      >
        <button
          v-for="isWanted in [true, false]"
          :key="String(isWanted)"
          class="btn-icon h-7 w-7 shrink-0"
          :class="stateOf(mod, isWanted)"
          :aria-pressed="wishFor(mod)?.isWanted === isWanted"
          :aria-label="`${isWanted ? t(':want') : t(':avoid')}: ${mod.text}`"
          :title="isWanted ? t(':want') : t(':avoid')"
          @click="toggle(mod, isWanted)"
        >
          <i :class="isWanted ? 'fas fa-check' : 'fas fa-ban'"></i>
        </button>
        <span class="flex-1" :class="{ 'text-gray-400': !wishFor(mod) }">{{
          mod.text
        }}</span>
        <label v-if="mod.max && wishFor(mod)?.isWanted" class="shrink-0">
          ≥
          <input
            v-model.number="wishFor(mod)!.min"
            class="setting-text w-14 py-0.5 text-center"
            type="number"
            min="1"
            :aria-label="t(':at_least', [mod.text])"
          />
        </label>
        <template v-if="isTablet">
          <span
            v-if="found?.seen"
            class="w-14 shrink-0 text-right"
            :class="countOf(mod) ? 'text-gold-400' : 'text-gray-600'"
            :title="t(':have_it', [countOf(mod), found.seen])"
            >{{ countOf(mod) }}/{{ found.seen }}</span
          >
          <button
            class="w-32 shrink-0 text-right"
            :class="{
              'text-gray-400 hover:text-gray-100':
                !priceOf(mod) && !isCandidate(mod),
              'text-gold-400 underline': !priceOf(mod) && isCandidate(mod),
            }"
            :disabled="isSearching"
            :aria-label="`${t(':see_price')}: ${mod.text}`"
            :title="t(':see_price')"
            @click="seePrice(onlyWith(clean, mod.text), mod.text)"
          >
            <i
              v-if="asking === mod.text"
              class="fas fa-circle-notch fa-spin text-gold-400"
              aria-hidden="true"
            />
            <price-found v-else-if="priceOf(mod)" :price="priceOf(mod)!" />
            <template v-else>{{ t(":see_price") }}</template>
          </button>
        </template>
      </li>
      <li v-if="!shownMods.length" class="py-2 text-gray-400" role="status">
        {{ t(":no_match") }}
      </li>
    </ul>
    <div>
      <p class="mb-1 text-gray-400" :class="{ 'text-red-400': isTooLong }">
        {{ t(":length", [text.length, MAX_LENGTH]) }}
        <template v-if="isTooLong">{{ t(":too_long") }}</template>
        <span v-else class="text-gray-500">{{
          isVendor ? t(":vendor_help") : t(":in_english")
        }}</span>
      </p>
      <p
        class="select-text break-all rounded-sm border border-gray-700 bg-gray-900 px-2 py-1.5 font-mono"
      >
        {{ text }}
      </p>
    </div>
    <div v-if="saved.length" class="flex flex-wrap items-center gap-1">
      <span class="mr-1 text-gray-400">{{ t(":saved_ones") }}</span>
      <button
        v-for="entry in saved"
        :key="entry.id"
        class="btn max-w-xs truncate"
        :title="entry.text"
        @click="$emit('search', entry.text)"
      >
        {{ entry.name || entry.text }}
      </button>
    </div>
    <div
      class="sticky bottom-0 flex items-center gap-2 py-1"
      style="background: rgb(18 21 24)"
    >
      <button
        class="btn shrink-0 whitespace-nowrap"
        :disabled="isTooLong || !text"
        @click="$emit('search', text)"
      >
        {{ isVendor ? t(":search_vendor") : t(":search") }}
      </button>
      <button
        class="btn shrink-0"
        :disabled="isTooLong || isSaved || !text"
        @click="save"
      >
        {{ isSaved ? t(":saved") : t(":save") }}
      </button>
      <template v-if="isTablet && search.wishes.length">
        <button
          class="btn shrink-0"
          :disabled="isSearching"
          @click="seePrice(clean, CHOSEN)"
        >
          {{ t(":see_price") }}
        </button>
        <price-found v-if="chosenPrice" :price="chosenPrice" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, shallowRef, watch } from "vue";
import { useNow } from "@vueuse/core";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import {
  SearchError,
  Superseded,
  type SearchControl,
} from "../price-check/trade/listings";
import MinPriceInput from "../screen-prices/MinPriceInput.vue";
import { toDivines, type MinPrice } from "../screen-prices/prices";
import {
  expensive,
  expensiveKey,
  findExpensive,
  findPrice,
  onlyWith,
  priceKey,
  prices,
} from "./mod-prices";
import PriceFound from "./PriceFound.vue";
import type { StashSearchWidget } from "./widget";
import {
  MAX_LENGTH,
  modsOf,
  TABLETS,
  VENDOR,
  VENDOR_USUAL,
  WAYSTONES,
  writeSearch,
  type Search,
  type StashMod,
} from "./search-text";

defineProps<{ saved: StashSearchWidget["entries"] }>();
const emit = defineEmits<{
  (e: "search", text: string): void;
  (e: "save", name: string, text: string): void;
}>();
const { t } = useI18nNs("search_maker");

const search = reactive<Search>({
  kind: TABLETS[0],
  min: null,
  needsAll: false,
  wishes: [],
});
const isVendor = computed(() => search.kind === VENDOR);
const isTablet = computed(() => search.kind !== WAYSTONES && !isVendor.value);

function kindName(kind: string) {
  if (kind === WAYSTONES) return t(":waystones");
  return kind === VENDOR ? t(":vendor") : kind.replace(" Tablet", "");
}
/** The ones of the most expensive tablets go first. */
const mods = computed(() => {
  const all = modsOf(search.kind);
  return found.value?.seen
    ? [...all].sort((a, b) => countOf(b) - countOf(a))
    : all;
});
const filter = shallowRef("");
/** With all the words, in any order */
const shownMods = computed(() => {
  const words = filter.value.toLowerCase().split(/\s+/);
  return mods.value.filter(({ text: line }) =>
    words.every((word) => line.toLowerCase().includes(word)),
  );
});
// An empty box is "", and part of a number is not a minimum.
const whole = (n: unknown) =>
  typeof n === "number" && n >= 1 ? Math.floor(n) : null;
const clean = computed<Search>(() => ({
  ...search,
  min: whole(search.min),
  wishes: search.wishes.map((wish) => ({ ...wish, min: whole(wish.min) })),
}));
const text = computed(() => writeSearch(clean.value));
const isTooLong = computed(() => text.value.length > MAX_LENGTH);
const isSaved = shallowRef(false);
watch(text, () => {
  isSaved.value = false;
});

const { t: tListings } = useI18nNs("listings");
const leagues = useLeagues();
const league = computed(() => leagues.selectedId.value ?? "");
const { divineRates, queuePricesFetch } = usePoeninja();
queuePricesFetch();

/** From this price on, a tablet is worth selling. */
const from = reactive<MinPrice>({ amount: 1, currency: "divine" });
const found = computed(() =>
  expensive.value.get(expensiveKey(league.value, search.kind, from)),
);
const countOf = (mod: StashMod) => found.value?.counts.get(mod.text) ?? 0;
const priceOf = (mod: StashMod) =>
  prices.value.get(priceKey(league.value, onlyWith(clean.value, mod.text)));
const chosenPrice = computed(() =>
  prices.value.get(priceKey(league.value, clean.value)),
);
const valuable = computed(() => {
  const lowest = toDivines(from, divineRates.value);
  if (lowest === null || !isTablet.value) return [];
  return modsOf(search.kind).filter(
    (mod) => (priceOf(mod)?.value ?? -1) >= lowest,
  );
});

const EXPENSIVE = "expensive";
const CHOSEN = "chosen";
/** Which button is waiting for its answer: one of these, or a modifier */
const asking = shallowRef<string | null>(null);
const isSearching = computed(() => asking.value !== null);
/** The first ones of the expensive tablets, whose price should be seen next */
const CANDIDATES = 5;
const isCandidate = (mod: StashMod) =>
  countOf(mod) > 0 && mods.value.indexOf(mod) < CANDIDATES;
const failure = shallowRef<SearchError | null>(null);
const waitUntil = shallowRef<number | null>(null);
const now = useNow({ interval: 500 });
const secondsLeft = computed(() =>
  waitUntil.value === null
    ? 0
    : Math.max(0, Math.ceil((waitUntil.value - now.value.getTime()) / 1000)),
);
let isGone = false;
onUnmounted(() => {
  isGone = true;
});

/** One click, one search */
async function ask(
  what: string,
  run: (control: SearchControl) => Promise<void>,
) {
  if (isSearching.value) return;
  asking.value = what;
  failure.value = null;
  try {
    await run({
      isCurrent: () => !isGone,
      onWait: (until) => {
        waitUntil.value = until;
      },
    });
  } catch (e) {
    if (e instanceof Superseded) return;
    if (!(e instanceof SearchError)) throw e;
    failure.value = e;
  } finally {
    asking.value = null;
    waitUntil.value = null;
  }
}

const seePrice = (what: Search, button: string) =>
  ask(button, (control) =>
    findPrice(league.value, what, divineRates.value, control),
  );
/** The same search again shows the saved answer, unless it is a refresh. */
const lookAtExpensive = (isRefresh: boolean) =>
  ask(EXPENSIVE, (control) =>
    findExpensive(league.value, search.kind, { ...from }, divineRates.value, {
      ...control,
      isRefresh,
    }),
  );

/** Any of them is enough to look at the tablet. */
function chooseValuable() {
  const wishes = valuable.value.map(
    ({ text: name }) =>
      search.wishes.find((wish) => wish.text === name && wish.isWanted) ?? {
        text: name,
        min: null,
        isWanted: true,
      },
  );
  const avoided = search.wishes.filter(
    (wish) => !wish.isWanted && !wishes.some(({ text: x }) => x === wish.text),
  );
  Object.assign(search, { needsAll: false, wishes: [...wishes, ...avoided] });
}

function chooseUsual() {
  const wishes = VENDOR_USUAL.map((name) => ({
    text: name,
    min: null,
    isWanted: true,
  }));
  Object.assign(search, { needsAll: false, wishes });
}

function choose(kind: string) {
  Object.assign(search, { kind, min: null, wishes: [] });
  filter.value = "";
}

function wishFor(mod: StashMod) {
  return search.wishes.find((wish) => wish.text === mod.text);
}

function toggle(mod: StashMod, isWanted: boolean) {
  const wish = wishFor(mod);
  if (!wish) search.wishes.push({ text: mod.text, min: null, isWanted });
  else if (wish.isWanted !== isWanted) wish.isWanted = isWanted;
  else search.wishes.splice(search.wishes.indexOf(wish), 1);
}

function stateOf(mod: StashMod, isWanted: boolean) {
  if (wishFor(mod)?.isWanted !== isWanted) return "!text-gray-600";
  return isWanted
    ? "!bg-gray-800 !text-gold-400"
    : "!bg-gray-800 !text-red-400";
}

function save() {
  const wanted = search.wishes.find((wish) => wish.isWanted);
  const what = wanted?.text.replace(/[+-]?#%? ?/g, "").trim();
  emit(
    "save",
    [kindName(search.kind), what].filter(Boolean).join(": "),
    text.value,
  );
  isSaved.value = true;
}
</script>
