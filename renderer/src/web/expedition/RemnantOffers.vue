<template>
  <div>
    <p v-if="!offers.length" class="p-2 text-gray-400">
      {{ t(":no_recipes") }}
    </p>
    <ol v-else>
      <li
        v-for="({ recipe, price, isFromTrade }, i) in shown"
        :key="i"
        class="border-t border-gray-700 px-2 py-1 first:border-t-0"
      >
        <div class="flex items-center justify-between gap-3">
          <span class="truncate" :title="recipe.reward">
            <template v-if="recipe.count > 1">{{ recipe.count }}× </template
            >{{ nameOf(recipe.reward) }}
          </span>
          <span v-if="price" class="shrink-0">
            <span v-if="estimateGem(recipe.reward)" class="text-gray-400"
              >~
            </span>
            <span v-else-if="isFromTrade" class="text-gray-400"
              >{{ t(":from") }}&nbsp;</span
            >
            <currency-amount
              :amount="price.amount"
              :currency="price.currency"
            />
          </span>
          <span v-else class="shrink-0 text-right">
            <missing-price :reward="recipe.reward" />
          </span>
        </div>
        <div class="flex">
          <img
            v-for="(rune, slot) in recipe.runes"
            :key="slot"
            :src="runeImage(rune)"
            :alt="rune"
            :title="`${slot + 1}. ${rune}`"
            :class="[$style.rune, { [$style.known]: isKnown(slot + 1) }]"
          />
        </div>
      </li>
    </ol>
    <button
      v-if="offers.length > SHORT_LIST"
      class="w-full border-t border-gray-700 px-2 py-1 text-left text-gray-400 hover:text-gray-100"
      @click="isExpanded = !isExpanded"
    >
      {{
        isExpanded
          ? t(":show_less")
          : t(":show_more", [offers.length - SHORT_LIST])
      }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { gemPrice } from "./gem-prices";
import MissingPrice from "./MissingPrice.vue";
import {
  estimateGem,
  runeImage,
  toCurrency,
  type KnownRune,
  type Offer,
} from "./remnants";

const SHORT_LIST = 3;

const props = defineProps<{
  offers: Offer[];
  runes: readonly KnownRune[];
}>();

const { t } = useI18nNs("expedition");
const { divineRates } = usePoeninja();
const leagues = useLeagues();

const isExpanded = shallowRef(false);
const shown = computed(() =>
  props.offers
    .slice(0, isExpanded.value ? undefined : SHORT_LIST)
    .map(({ recipe, value }) => ({
      recipe,
      price: value === null ? null : toCurrency(value, divineRates.value),
      isFromTrade: Boolean(
        gemPrice(leagues.selectedId.value ?? "", recipe.reward),
      ),
    })),
);

function nameOf(reward: string) {
  return ITEM_BY_REF("ITEM", reward)?.[0].name ?? reward;
}

function isKnown(slot: number) {
  return props.runes.some((rune) => rune.slot === slot);
}
</script>

<style lang="postcss" module>
.rune {
  width: 1.6em;
  height: 1.6em;
  opacity: 0.75;
}

.known {
  @apply rounded-full bg-gold-700;
  opacity: 1;
}
</style>
