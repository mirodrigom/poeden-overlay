<template>
  <fieldset class="flex items-center gap-1">
    <legend class="sr-only">{{ label ?? t(":show_from") }}</legend>
    <span aria-hidden="true" class="mr-1 text-gray-400">{{
      label ?? t(":show_from")
    }}</span>
    <button
      class="btn-icon h-7 w-7"
      :aria-label="t(':less')"
      :disabled="min.amount <= 0"
      @click="step(-1)"
    >
      <i class="fas fa-minus"></i>
    </button>
    <input
      :value="min.amount"
      class="setting-text w-14 py-0.5 text-center"
      inputmode="decimal"
      :aria-label="label ?? t(':show_from')"
      @change="type"
    />
    <button class="btn-icon h-7 w-7" :aria-label="t(':more')" @click="step(1)">
      <i class="fas fa-plus"></i>
    </button>
    <button
      v-for="(orb, currency) in CURRENCIES"
      :key="currency"
      class="h-8 w-8 rounded-sm border p-1"
      :class="
        currency === min.currency
          ? 'border-gold-400 bg-gray-800'
          : 'border-transparent opacity-60 hover:opacity-100'
      "
      :aria-pressed="currency === min.currency"
      :title="orb.name"
      @click="min.currency = currency"
    >
      <img
        :src="currencyIcon(currency)"
        :alt="orb.name"
        class="h-full w-full object-contain"
      />
    </button>
  </fieldset>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { CURRENCIES, currencyIcon } from "../ui/currencies";
import type { MinPrice } from "./prices";

const props = defineProps<{ value: MinPrice; label?: string }>();
// Part of the settings, which save what changes in them
const min = computed(() => props.value);

const { t } = useI18nNs("screen_prices");

function step(direction: 1 | -1) {
  const { amount } = min.value;
  // 1 by 1 is slow for the large ones, and too much for the small ones.
  const base = direction > 0 ? amount : amount - 0.001;
  const size = base >= 50 ? 10 : base >= 10 ? 5 : base >= 1 ? 1 : 0.1;
  const next = Math.max(0, amount + direction * size);
  min.value.amount = Number(next.toFixed(1));
}

function type(e: Event) {
  const input = e.target as HTMLInputElement;
  const amount = Number(input.value.replace(",", "."));
  if (input.value.trim() && Number.isFinite(amount) && amount >= 0) {
    min.value.amount = amount;
  }
  input.value = String(min.value.amount);
}
</script>
