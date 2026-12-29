<template>
  <span class="inline-flex items-center gap-1 font-semibold text-gold-400">
    {{ text
    }}<img
      :src="CURRENCIES[currency].icon"
      :alt="CURRENCIES[currency].name"
      :title="CURRENCIES[currency].name"
      class="shrink-0 object-contain"
      style="width: 1.6em; height: 1.6em"
    />
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { displayRounding } from "@/web/background/Prices";
import { CURRENCIES, type CommonCurrency } from "./currencies";

const props = defineProps<{
  amount: number;
  currency: CommonCurrency;
}>();

const text = computed(() => displayRounding(props.amount));
</script>
