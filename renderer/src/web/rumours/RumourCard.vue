<template>
  <section :class="$style.card" :style="style" :aria-label="t(':name')">
    <h2 class="font-poe-sc px-3 pt-2 text-base text-gold-400">
      {{ t(":name") }}
    </h2>
    <p v-if="!rated.length" class="px-3 pb-2 text-orange-300" role="status">
      {{ t(":nothing") }}
    </p>
    <ol>
      <li
        v-for="(rumour, i) in sorted"
        :key="i"
        class="border-t border-gray-700 px-3 py-2"
        :class="{ [$style.best]: rumour.isBest }"
      >
        <p v-if="!rumour.island" class="text-gray-400">
          {{ t(":not_recognized") }}
        </p>
        <template v-else>
          <div class="flex items-center justify-between gap-3">
            <p class="text-gray-100">
              {{ rumour.island.name }}
              <strong v-if="rumour.isBest" class="ml-1 text-gold-300">{{
                t(":best")
              }}</strong>
            </p>
            <div
              class="flex shrink-0"
              role="group"
              :aria-label="t(':stars', [rumour.island.name])"
            >
              <button
                v-for="n in MAX_STARS"
                :key="n"
                class="px-0.5"
                :class="n <= rumour.stars ? 'text-gold-400' : 'text-gray-600'"
                :aria-label="t(':give', [n])"
                :aria-pressed="n === rumour.stars"
                @click="chooseStars(own, rumour.text!, n)"
              >
                <i class="fas fa-star" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          <p class="italic text-gold-300">{{ rumour.text }}</p>
          <p class="text-gray-400">{{ t(`:${rumour.island.about}`) }}</p>
          <p
            v-if="rumour.drop"
            class="mt-0.5 flex items-center justify-between gap-3"
          >
            <span>{{ t(":can_drop", [rumour.drop.name]) }}</span>
            <currency-amount
              class="shrink-0"
              v-bind="toCurrency(rumour.drop.value, divineRates)"
            />
          </p>
        </template>
      </li>
    </ol>
    <p class="border-t border-gray-700 px-3 py-1.5 text-xs text-gray-500">
      {{ t(":note") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { RumoursOnScreen } from "@ipc/types";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import { toCurrency } from "../expedition/remnants";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import {
  chooseStars,
  MAX_STARS,
  rateRumours,
  type RumourStars,
} from "./rumours";

const WIDTH = 23;

const props = defineProps<{ rumours: RumoursOnScreen; stars: RumourStars }>();
// Part of the settings, which save what changes in them
const own = computed(() => props.stars);

const { t } = useI18nNs("rumours");
const { findPriceByQuery, divineRates } = usePoeninja();

const rated = computed(() =>
  rateRumours(
    props.rumours.lines.map(({ text }) => text),
    own.value,
    (name) =>
      (
        findPriceByQuery({ ns: "ITEM", name }) ??
        findPriceByQuery({ ns: "GEM", name })
      )?.primaryValue,
  ),
);

/** The best one first */
const sorted = computed(() =>
  [...rated.value].sort((a, b) => b.stars - a.stars),
);

// The game hides the panel when the overlay opens, so this takes its place.
const style = computed(() => {
  const { x, y, width } = props.rumours.box;
  const center = `${(x + width / 2) * 100}%`;
  // With space for the whole card
  const top = Math.min(0.5, Math.max(0, y)) * 100;
  return {
    left: `clamp(0px, calc(${center} - ${WIDTH / 2}rem), calc(100% - ${WIDTH}rem))`,
    top: `${top}%`,
    width: `${WIDTH}rem`,
    maxHeight: `${100 - top}%`,
  };
});
</script>

<style lang="postcss" module>
.card {
  @apply pointer-events-auto absolute overflow-y-auto border border-gray-700;
  background: rgb(18 21 24 / 0.94);
}

.best {
  box-shadow: inset 3px 0 theme("colors.gold.400");
}
</style>
