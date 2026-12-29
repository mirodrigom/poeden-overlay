<template>
  <input
    v-model="list.wmTitle"
    class="setting-text mb-2 w-64 text-gold-400"
    :placeholder="t('options.list_name')"
    :aria-label="t('options.list_name')"
  />
  <dnd-container
    tag="div"
    class="flex flex-col gap-y-2"
    v-model="list.entries"
    item-key="id"
    handle="[data-qa=drag-handle]"
    :animation="200"
    :force-fallback="true"
  >
    <template #item="{ element: entry }">
      <div class="flex items-center gap-2">
        <span
          class="cursor-move px-1 text-gray-600"
          data-qa="drag-handle"
          aria-hidden="true"
        >
          <i class="fas fa-grip-vertical"></i>
        </span>
        <input
          v-model="entry.text"
          :placeholder="t('stash_search.search_text')"
          :aria-label="t('stash_search.search_text')"
          class="setting-text min-w-0 flex-1"
          :class="{ '!border-red-500': entry.text.length > 250 }"
        />
        <input
          v-model="entry.name"
          :placeholder="t('stash_search.friendly_name')"
          :aria-label="t('stash_search.friendly_name')"
          class="setting-text w-40"
        />
        <hotkey-input
          v-model="entry.hotkey"
          class="w-36 py-1"
          :aria-label="t('options.command_key')"
        />
        <button
          class="btn-icon h-8 w-8"
          :aria-label="t('panel.remove')"
          :title="t('panel.remove')"
          @click="removeEntry(entry.id)"
        >
          <i class="fas fa-trash"></i>
        </button>
      </div>
    </template>
  </dnd-container>
  <button class="btn mt-2" @click="addEntry">
    {{ t("options.add_search") }}
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import DndContainer from "vuedraggable";
import type { StashSearchWidget } from "../stash-search/widget";
import HotkeyInput from "./HotkeyInput.vue";

const props = defineProps<{ config: StashSearchWidget }>();

const { t } = useI18n();
const list = computed(() => props.config);

function addEntry() {
  const { entries } = list.value;
  entries.push({
    id: Math.max(0, ...entries.map((_) => _.id)) + 1,
    text: "",
    name: "",
    hotkey: null,
  });
}
function removeEntry(id: number) {
  list.value.entries = list.value.entries.filter((_) => _.id !== id);
}
</script>
