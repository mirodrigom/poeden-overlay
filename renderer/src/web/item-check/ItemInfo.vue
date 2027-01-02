<template>
  <div class="item-card flex flex-col">
    <h2 class="font-poe-sc px-4 pt-2 text-center text-base text-gold-400">
      {{ itemName }}
    </h2>
    <build-compare
      v-if="canCompare(item.category)"
      :item="item"
      :text="text"
      :config="build"
    />
    <div
      v-if="weaponDPS"
      class="mx-auto my-2 grid gap-x-4"
      style="grid-template-columns: auto auto"
    >
      <div>{{ t("item.physical_dps") }}</div>
      <div class="text-right">{{ weaponDPS.phys }}</div>
      <div>{{ t("item.elemental_dps") }}</div>
      <div class="text-right">{{ weaponDPS.elem }}</div>
      <div>{{ t("item.total_dps") }}</div>
      <div class="text-right">{{ weaponDPS.total }}</div>
    </div>
    <div class="border-t border-gray-700">
      <ItemCheckLinks :item="item" :native="true" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ParsedItem } from "@/parser";
import { canCompare } from "../build/compare";
import BuildCompare from "../build/BuildCompare.vue";
import ItemCheckLinks from "./ItemCheckLinks.vue";
import type { ItemCheckWidget } from "./widget";

const props = defineProps<{
  item: ParsedItem;
  /** As the game wrote it */
  text: string;
  build: ItemCheckWidget["build"];
}>();

const { t } = useI18n();

const weaponDPS = computed(() => {
  const { item } = props;
  if (!item.weaponAS) return undefined;
  const pdps = Math.round(item.weaponAS * (item.weaponPHYSICAL ?? 0));
  const edps = Math.round(item.weaponAS * (item.weaponELEMENTAL ?? 0));
  return { phys: pdps, elem: edps, total: pdps + edps };
});

const itemName = computed(() => props.item.info.name);
</script>

<style scoped lang="postcss">
.item-card {
  @apply border border-gray-700 text-gray-200;
  background: rgb(18 21 24 / 0.96);
  min-width: 22rem;
  max-width: min(100vw - var(--game-panel), 28rem);
}
</style>
