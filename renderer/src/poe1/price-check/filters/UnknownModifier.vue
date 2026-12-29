<template>
  <div class="flex flex-col border-b border-gray-700 py-2">
    <div class="flex items-baseline pb-1">
      <i class="fas fa-exclamation-triangle w-5 shrink-0 text-orange-400"></i>
      <div
        class="search-text relative mr-1 flex min-w-0"
        style="line-height: 1rem"
      >
        <span class="truncate"><ItemModifierText :text="stat.text" /></span>
        <span class="search-text-full cursor-default whitespace-pre-wrap"
          ><ItemModifierText :text="stat.text"
        /></span>
      </div>
    </div>
    <div class="ml-5 text-xs leading-none">
      <span class="text-gray-600">{{ t(stat.type) }} &mdash; </span>
      <span class="text-orange-400">{{ t("Not recognized modifier") }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "@/poe1/i18n";
import { ParsedItem } from "@/poe1/parser";

import ItemModifierText from "@/web/ui/ItemModifierText.vue";

defineProps<{
  stat: ParsedItem["unknownModifiers"][number];
}>();

const { t } = useI18n();
</script>
