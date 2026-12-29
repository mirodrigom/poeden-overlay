<template>
  <div v-if="oils.length" class="flex">
    <img
      v-for="(oil, i) in oils"
      :key="i"
      class="h-8 w-8"
      :src="oil.icon"
      :title="oil.name"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ITEM_BY_REF } from "@/poe1/data";
import { StatFilter } from "./interfaces";

const props = defineProps<{ filter: StatFilter }>();

const oils = computed(() =>
  (props.filter.oils ?? []).flatMap((name) => ITEM_BY_REF("ITEM", name) ?? []),
);
</script>
