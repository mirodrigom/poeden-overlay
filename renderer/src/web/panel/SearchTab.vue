<template>
  <div class="flex h-full">
    <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto">
      <button
        v-if="AppConfig().game === 'poe2'"
        class="btn self-start"
        @click="isMaking = !isMaking"
      >
        {{ isMaking ? t(":back_to_items") : t(":make_search") }}
      </button>
      <search-maker
        v-if="isMaking && AppConfig().game === 'poe2'"
        :saved="saved"
        @search="searchStash"
        @save="save"
      />
      <component
        :is="registry.getWidgetComponent('item-search')"
        v-else-if="itemSearch && AppConfig().game === 'poe2'"
        :config="itemSearch"
      />
      <label v-if="!isMaking" class="mt-auto block">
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
  </div>
</template>

<script setup lang="ts">
import { computed, inject, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host, MainProcess } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import type { WidgetManager } from "../overlay/interfaces";
import type { Widget } from "../overlay/widgets";
import { registry } from "../overlay/widget-registry";
import SearchMaker from "../stash-search/SearchMaker.vue";
import type { StashSearchWidget } from "../stash-search/widget";

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("panel");

const itemSearch = computed(() =>
  wm.widgets.value.find((w) => w.wmType === "item-search"),
);
/** The list of the searches made here. The others are in the settings. */
const isMade = (w: Widget) =>
  w.wmType === "stash-search" && w.wmTitle === t(":made_searches");
const saved = computed(
  () =>
    (wm.widgets.value.find(isMade) as StashSearchWidget | undefined)?.entries ??
    [],
);

const isMaking = shallowRef(false);

function searchStash(text: string) {
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "stash-search", text },
  });
}

function save(name: string, text: string) {
  const wmTitle = t(":made_searches");
  let list = AppConfig().widgets.find(isMade) as StashSearchWidget | undefined;
  if (!list) {
    wm.create("stash-search");
    list = AppConfig().widgets.at(-1) as StashSearchWidget;
    Object.assign(list, {
      wmTitle,
      wmFlags: ["invisible-on-blur"],
      anchor: { pos: "tl", x: 30, y: 30 },
      enableHotkeys: true,
      entries: [],
    });
  }
  const id = Math.max(0, ...list.entries.map((entry) => entry.id)) + 1;
  list.entries.push({ id, name, text, hotkey: null });
}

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
