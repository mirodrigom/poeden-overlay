<template>
  <price-found v-if="found" :price="found" />
  <span v-else-if="!isGem" class="text-gray-500">{{ t(":no_price") }}</span>
  <span v-else-if="asking === reward" role="status">
    <i class="fas fa-circle-notch fa-spin text-gold-400" aria-hidden="true" />
    <span class="ml-1" :class="{ 'text-red-400': secondsLeft }">{{
      secondsLeft
        ? t(":waiting_for_trade", [secondsLeft])
        : t(":asking_for_price")
    }}</span>
  </span>
  <button
    v-else
    class="text-gold-300 underline hover:text-gold-400 disabled:text-gray-500 disabled:no-underline"
    :disabled="asking !== null"
    :title="t(':see_price_hint')"
    @click="askGemPrice(league, reward, divineRates)"
  >
    {{ t(":see_price") }}
  </button>
  <p
    v-if="failure?.reward === reward"
    class="w-60 whitespace-normal text-xs text-red-400"
    role="alert"
  >
    {{ listingsT(`:error_${failure.error.reason}`) }}
  </p>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useNow } from "@vueuse/core";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import PriceFound from "../stash-search/PriceFound.vue";
import {
  askGemPrice,
  asking,
  failure,
  gemOf,
  gemPrice,
  waitUntil,
} from "./gem-prices";

const props = defineProps<{ reward: string }>();

const { t } = useI18nNs("expedition");
const { t: listingsT } = useI18nNs("listings");
const { divineRates } = usePoeninja();
const leagues = useLeagues();
const league = computed(() => leagues.selectedId.value ?? "");

const isGem = computed(() => gemOf(props.reward) !== null);
const found = computed(() => gemPrice(league.value, props.reward));

const now = useNow({ interval: 500 });
const secondsLeft = computed(() =>
  waitUntil.value === null
    ? 0
    : Math.max(0, Math.ceil((waitUntil.value - now.value.getTime()) / 1000)),
);
</script>
