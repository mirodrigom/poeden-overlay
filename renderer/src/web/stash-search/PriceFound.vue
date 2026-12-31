<template>
  <span class="whitespace-nowrap">
    <template v-if="shown">
      {{ t(":from") }}
      <currency-amount :amount="shown.amount" :currency="shown.currency" />
    </template>
    <span v-else class="text-gray-400">{{
      price.total ? t(":no_common_price") : t(":nobody")
    }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import { toCurrency } from "../expedition/remnants";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import type { FoundPrice } from "./mod-prices";

const props = defineProps<{ price: FoundPrice }>();
const { t } = useI18nNs("search_maker");
const { divineRates } = usePoeninja();
const shown = computed(() =>
  props.price.value === null
    ? null
    : toCurrency(props.price.value, divineRates.value),
);
</script>
