<template>
  <div class="flex items-center gap-2">
    <p class="min-w-0 flex-1 truncate text-gray-100" :title="request.service">
      {{ request.service }}
    </p>
    <currency-amount
      v-if="request.price.amount"
      :amount="request.price.amount"
      :currency="request.price.currency"
      class="shrink-0"
    />
    <span v-else class="shrink-0 font-semibold text-gold-400">{{
      t(request.price.amount === 0 ? ":free" : ":ask_price")
    }}</span>
  </div>
  <p class="truncate text-xs text-gray-400">{{ details }}</p>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import type { ReceivedRequest } from "./requests";

const props = defineProps<{ request: ReceivedRequest }>();

const { t } = useI18nNs("poeden");

const details = computed(() => {
  const { buyer, league, ageSeconds } = props.request;
  const minutes = Math.floor(ageSeconds / 60);
  return [
    buyer.character,
    buyer.vouches
      ? t(":vouches", [buyer.positive, buyer.negative])
      : t(":no_vouches"),
    league,
    minutes ? t(":minutes_ago", [minutes]) : t(":just_now"),
  ]
    .filter(Boolean)
    .join(", ");
});
</script>
