<template>
  <p class="mb-4 text-gray-500">{{ t("options.searches_help") }}</p>
  <section v-for="widget in searches" :key="widget.wmId" class="mb-8">
    <stash-search-editor :config="widget" />
  </section>
  <button class="btn" @click="wm.create('stash-search')">
    {{ t("options.add_list") }}
  </button>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import type { WidgetManager } from "../overlay/interfaces";
import type { StashSearchWidget } from "../stash-search/widget";
import StashSearchEditor from "./StashSearchEditor.vue";

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18n();

// A new one has no entries until its view in the search tab prepares it.
const searches = computed(
  () =>
    wm.widgets.value.filter(
      (w) => w.wmType === "stash-search" && "entries" in w,
    ) as StashSearchWidget[],
);
</script>
