<template>
  <div class="pointer-events-none absolute inset-0 text-gray-200">
    <div
      v-for="(row, i) in bookRows"
      :key="`book-${readingId}-${i}`"
      :class="[$style.price, { [$style.best]: row.isBest }]"
      :style="row.style"
      :title="row.names"
    >
      <template v-if="row.price">
        <span v-if="row.isGuess" class="mr-1 text-gray-400">{{
          t(":up_to")
        }}</span>
        <span v-else-if="row.isEstimate" class="mr-1 text-gray-400">~</span>
        <span v-else-if="row.isFromTrade" class="mr-1 text-gray-400">{{
          t(":from")
        }}</span>
        <currency-amount
          :amount="row.price.amount"
          :currency="row.price.currency"
        />
      </template>
      <span v-else-if="row.isGuess" class="text-gray-500">{{
        t(":no_price")
      }}</span>
      <span v-else><missing-price :reward="row.reward" /></span>
    </div>
    <section
      v-for="(card, i) in cards"
      :key="`${readingId}-${i}`"
      :class="[$style.card, { [$style.best]: card.isBest }]"
      :style="card.style"
      :aria-label="t(':remnant', [i + 1])"
    >
      <p v-if="card.isBest" class="bg-gold-700 px-2 text-gold-300">
        {{ t(":best") }}
      </p>
      <p v-if="card.uncertain.length" class="px-2 pt-1 text-orange-300">
        {{ t(":uncertain", [card.uncertain.join(", ")]) }}
      </p>
      <remnant-offers :offers="card.offers" :runes="card.runes" />
    </section>

    <essence-advice
      v-if="essences"
      :key="`essences-${readingId}`"
      :class="$style.card"
      :style="essences.style"
      :advice="essences.advice"
      :is-corrupted="essences.isCorrupted"
    />

    <screen-prices
      v-if="onScreen"
      :key="`prices-${readingId}`"
      :min="onScreen.min"
      :ritual="onScreen.ritual"
      :stash="onScreen.stash"
    />

    <rumour-card
      v-if="rumours"
      :key="`rumours-${readingId}`"
      :rumours="rumours"
      :stars="config.rumourStars"
    />

    <p
      v-if="reading?.status === 'reading'"
      :class="$style.reading"
      :style="readingStyle"
      role="status"
    >
      <i class="fas fa-circle-notch fa-spin text-gold-400" aria-hidden="true" />
      {{ t(":reading") }}
    </p>
    <section
      v-else-if="!hasCard || account.isDisconnected.value || initialLoading()"
      :class="$style.status"
      :aria-label="t(':name')"
    >
      <p v-if="account.isDisconnected.value" class="text-red-400" role="status">
        {{ t(":disconnected") }}
      </p>
      <p v-else-if="initialLoading()" role="status">{{ t(":loading") }}</p>
      <p
        v-if="reading?.status === 'ok' && isBookUnknown"
        class="text-orange-300"
        role="status"
      >
        {{ t(":book_unknown") }}
      </p>
      <p
        v-if="reading && reading.status !== 'ok'"
        class="text-orange-300"
        role="status"
      >
        {{ t(`:read_${reading.status}`) }}
      </p>
      <button
        v-if="canOpenByHand"
        class="text-gray-400 hover:text-gray-100"
        :aria-expanded="isManual"
        @click="isManual = !isManual"
      >
        {{ t(":by_hand") }}
      </button>
      <div v-if="isManual" class="mt-2">
        <div class="mb-2 flex gap-2">
          <label class="flex-1"
            >{{ t(":slots") }}
            <select v-model.number="manual.slots" class="setting-select w-full">
              <option v-for="n in slotCounts" :key="n" :value="n">
                {{ n }}
              </option>
            </select>
          </label>
          <label class="flex-1"
            >{{ t(":position") }}
            <select v-model.number="manual.slot" class="setting-select w-full">
              <option v-for="n in manual.slots" :key="n" :value="n">
                {{ n }}
              </option>
            </select>
          </label>
          <label class="flex-1"
            >{{ t(":rune") }}
            <select v-model="manual.rune" class="setting-select w-full">
              <option v-for="rune in RUNES" :key="rune" :value="rune">
                {{ rune }}
              </option>
            </select>
          </label>
        </div>
        <remnant-offers
          :offers="offersOf(manual.slots, [manual])"
          :runes="[manual]"
        />
      </div>
    </section>
  </div>
</template>

<script lang="ts">
import type { ExpeditionWidget, WidgetSpec } from "../overlay/interfaces";
import { DEFAULT_MIN } from "../screen-prices/prices";

export default {
  widget: {
    type: "expedition",
    instances: "single",
    initInstance: (): ExpeditionWidget => ({
      wmId: 0,
      wmType: "expedition",
      wmTitle: "",
      wmWants: "hide",
      wmZorder: "exclusive",
      wmFlags: ["hide-on-blur", "menu::skip"],
      hotkey: "Ctrl + E",
      minPrices: { ritual: { ...DEFAULT_MIN }, stash: { ...DEFAULT_MIN } },
      rumourStars: {},
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onUnmounted,
  reactive,
  shallowRef,
  watch,
} from "vue";
import type { ExpeditionReadResult } from "@ipc/types";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { usePoedenAccount } from "@/web/background/Poeden";
import { usePoeninja } from "@/web/background/Prices";
import { useClientLog } from "@/web/client-log/client-log";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import type { WidgetManager } from "../overlay/interfaces";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import RumourCard from "../rumours/RumourCard.vue";
import ScreenPrices from "../screen-prices/ScreenPrices.vue";
import { rememberTab } from "../screen-prices/stash-tabs";
import EssenceAdvice from "./EssenceAdvice.vue";
import { adviseEssences } from "./essences";
import { forgetQuestion, gemPrice } from "./gem-prices";
import MissingPrice from "./MissingPrice.vue";
import RemnantOffers from "./RemnantOffers.vue";
import {
  MAX_SLOTS,
  MIN_SLOTS,
  RUNES,
  estimateGem,
  findRecipes,
  priceBook,
  sortOffers,
  toCurrency,
  type KnownRune,
} from "./remnants";

/** The cards of the remnants under this part of the screen go above them. */
const LOW_PART = 0.62;
/** Of the label of a monster, in parts of the height of the screen */
const LABEL_HALF_WIDTH = 0.2;

const props = defineProps<{ config: ExpeditionWidget }>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("expedition");
const account = usePoedenAccount();
const { findPriceByQuery, queuePricesFetch, initialLoading, divineRates } =
  usePoeninja();
const { areaLevel } = useClientLog();
const leagues = useLeagues();

const reading = shallowRef<ExpeditionReadResult | null>(null);
const readingId = shallowRef(0);
const isManual = shallowRef(false);
const manual = reactive({ slots: 6, slot: 1, rune: RUNES[0] });
const slotCounts = Array.from(
  { length: MAX_SLOTS - MIN_SLOTS + 1 },
  (_, i) => MIN_SLOTS + i,
);
watch(
  () => manual.slots,
  (slots) => {
    manual.slot = Math.min(manual.slot, slots);
  },
);

// It is about what was on the screen, so it does not open with the app.
nextTick(() => {
  props.config.wmWants = "hide";
});

const listener = Host.onEvent("MAIN->OVERLAY::expedition-reading", (e) => {
  reading.value = e;
  forgetQuestion();
  if (e.status === "reading") {
    isManual.value = false;
    // So they are ready with the result
    queuePricesFetch();
    wm.show(props.config.wmId);
    return;
  }
  readingId.value++;
  if (e.status === "ok" && e.stash) {
    rememberTab(leagues.selectedId.value ?? "", e.stash);
  }
  // The key is also for other things, so a screen without anything to value is
  // not a reason to ask for a remnant.
  isManual.value = e.status !== "ok" && e.status !== "not-found";
  queuePricesFetch();
  wm.show(props.config.wmId);
});
onUnmounted(() => {
  listener.abort();
  forgetQuestion();
});

function priceOf(reward: string) {
  const name = estimateGem(reward, knownLevel.value) ?? reward;
  const price =
    findPriceByQuery({ ns: "ITEM", name }) ??
    findPriceByQuery({ ns: "GEM", name });
  return (
    price?.primaryValue ??
    gemPrice(leagues.selectedId.value ?? "", reward)?.value ??
    undefined
  );
}

/** Without the log, the level stays at 1. */
const knownLevel = computed(() =>
  AppConfig().readClientLog && areaLevel.value > 1
    ? areaLevel.value
    : undefined,
);

function offersOf(slots: number, runes: readonly KnownRune[]) {
  return sortOffers(findRecipes(slots, runes, knownLevel.value), priceOf);
}

const bookRows = computed(() => {
  if (reading.value?.status !== "ok") return [];
  const rows = priceBook(reading.value.book, priceOf, knownLevel.value)
    // Nothing is known about a page without discovered recipes.
    .filter(({ offers }) => offers.length);
  const highest = Math.max(...rows.map(({ offers }) => offers[0].value ?? 0));
  return rows.map(({ box, hasSpace, offers }) => {
    const { value } = offers[0];
    const right = box.x + box.width;
    return {
      price: value === null ? null : toCurrency(value, divineRates.value),
      reward: offers[0].recipe.reward,
      isGuess: offers.length > 1,
      isFromTrade: Boolean(
        gemPrice(leagues.selectedId.value ?? "", offers[0].recipe.reward),
      ),
      isEstimate: estimateGem(offers[0].recipe.reward) !== null,
      isBest: rows.length > 1 && highest > 0 && value === highest,
      names: offers
        .map(
          ({ recipe: { reward } }) =>
            estimateGem(reward, knownLevel.value) ?? reward,
        )
        .join(", "),
      style: {
        top: `${(box.y + box.height / 2) * 100}%`,
        ...(hasSpace
          ? { right: `${(1 - right) * 100}%`, marginRight: "0.5em" }
          : { left: `${right * 100}%`, marginLeft: "0.25em" }),
      },
    };
  });
});

const essences = computed(() => {
  if (reading.value?.status !== "ok" || !reading.value.essences) return null;
  const { names, isCorrupted, box } = reading.value.essences;
  // Beside the label of the monster, on the side with more space
  const distance = `${LABEL_HALF_WIDTH * 100}vh`;
  return {
    isCorrupted,
    advice: adviseEssences(names, isCorrupted, priceOf),
    style: {
      // With space for the whole card
      top: `${Math.min(box.y, 0.6) * 100}%`,
      ...(box.x < 0.6
        ? { left: `calc(${box.x * 100}% + ${distance})` }
        : { right: `calc(${(1 - box.x) * 100}% + ${distance})` }),
    },
  };
});

const onScreen = computed(() => {
  if (reading.value?.status !== "ok") return null;
  const { ritual, stash } = reading.value;
  const { minPrices } = props.config;
  if (ritual) return { ritual, stash: undefined, min: minPrices.ritual };
  return stash ? { ritual: undefined, stash, min: minPrices.stash } : null;
});

const rumours = computed(() =>
  reading.value?.status === "ok" ? reading.value.rumours : undefined,
);

/** All about what it read is on its own card. */
const hasCard = computed(() => !!onScreen.value || !!rumours.value);

/** Over what it is reading, or at the top while it does not know what it is */
const readingStyle = computed(() => {
  const box =
    reading.value?.status === "reading" ? reading.value.box : undefined;
  return box
    ? {
        left: `${(box.x + box.width / 2) * 100}%`,
        top: `${(box.y + box.height / 2) * 100}%`,
        transform: "translate(-50%, -50%)",
      }
    : { left: "50%", top: "1rem", transform: "translateX(-50%)" };
});

const canOpenByHand = computed(() => {
  const status = reading.value?.status;
  return status === "not-found" || (status === "ok" && !hasCard.value);
});

const isBookUnknown = computed(
  () =>
    reading.value?.status === "ok" &&
    reading.value.book.length > 0 &&
    !bookRows.value.length,
);

const cards = computed(() => {
  if (reading.value?.status !== "ok") return [];
  const { remnants } = reading.value;
  const all = remnants.map(({ slots, runes, uncertain, box }) => {
    const offers = offersOf(slots, runes);
    const isLow = box.y + box.height > LOW_PART;
    return {
      runes,
      uncertain,
      offers,
      value: offers[0]?.value ?? 0,
      style: {
        left: `${box.x * 100}%`,
        width: `${box.width * 100}%`,
        ...(isLow
          ? { bottom: `${(1 - box.y) * 100}%` }
          : { top: `${(box.y + box.height) * 100}%` }),
      },
    };
  });
  const highest = Math.max(...all.map(({ value }) => value));
  return all.map((card) => ({
    ...card,
    isBest: all.length > 1 && highest > 0 && card.value === highest,
  }));
});
</script>

<style lang="postcss" module>
.card {
  @apply pointer-events-auto absolute overflow-y-auto border border-gray-700;
  background: rgb(18 21 24 / 0.94);
  min-width: 18rem;
  max-height: 60%;

  &:hover,
  &:focus-within {
    z-index: 1;
  }
}

.price {
  @apply pointer-events-auto absolute flex -translate-y-1/2 items-center whitespace-nowrap border border-gray-700 px-2;
  background: rgb(18 21 24 / 0.94);
}

.best {
  @apply border-gold-400;
}

.reading {
  @apply absolute flex items-center gap-3 whitespace-nowrap rounded-sm border border-gold-400 px-4 py-2 text-base;
  background: rgb(18 21 24 / 0.94);
}

.status {
  @apply pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2 border border-gray-700 p-2;
  max-width: 22rem;
  background: rgb(18 21 24 / 0.94);
}
</style>
