<template>
  <div
    class="mt-2 rounded border border-dashed border-gray-600 p-2 leading-none text-gray-400"
  >
    {{ t("item.disenchanting") }}
    <i class="fas fa-arrow-right px-1 text-xs text-gray-600"></i>
    {{ item.dustEquivalent!.toLocaleString() }} <span class="font-sans">×</span>
    <img src="/images/poe1/dust.png" class="-my-5 inline-block w-5" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "@/poe1/i18n";
import { ParsedItem } from "@/poe1/parser";

defineProps<{
  item: ParsedItem;
}>();

const { t } = useI18n();
</script>
