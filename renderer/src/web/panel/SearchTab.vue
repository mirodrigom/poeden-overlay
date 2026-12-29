<template>
  <div class="flex h-full gap-6">
    <div
      v-if="AppConfig().game === 'poe2'"
      class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto"
    >
      <component
        :is="registry.getWidgetComponent('item-search')"
        v-if="itemSearch"
        :config="itemSearch"
      />
      <label class="mt-auto block">
        <span class="mb-1 block text-gray-400">{{ t(":paste_item") }}</span>
        <textarea
          class="block w-full resize-none rounded-sm border border-gray-700 bg-gray-900 px-2 py-1.5"
          rows="1"
          spellcheck="false"
          placeholder="Ctrl + V"
          @input="checkPasted"
        ></textarea>
      </label>
    </div>
    <div class="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto">
      <div class="flex items-center">
        <h2 class="font-poe-sc text-base text-gold-400">
          {{ t(":stash_searches") }}
        </h2>
        <button class="btn ml-auto" @click="wm.create('stash-search')">
          {{ t(":add") }}
        </button>
      </div>
      <component
        :is="registry.getWidgetComponent('stash-search')"
        v-for="widget in stashSearches"
        :key="widget.wmId"
        :config="widget"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import type { WidgetManager } from "../overlay/interfaces";
import { registry } from "../overlay/widget-registry";

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("panel");

const itemSearch = computed(() =>
  wm.widgets.value.find((w) => w.wmType === "item-search"),
);
const stashSearches = computed(() =>
  wm.widgets.value.filter((w) => w.wmType === "stash-search"),
);

function checkPasted(e: Event) {
  const target = e.target as HTMLTextAreaElement;
  const box = target.getBoundingClientRect();
  Host.selfDispatch({
    name: "MAIN->CLIENT::item-text",
    payload: {
      clipboard: target.value,
      position: {
        x: window.screenX + box.x + box.width / 2,
        y: window.screenY + box.y + box.height / 2,
      },
      focusOverlay: true,
      target: "price-check",
    },
  });
  target.value = "";
}
</script>
