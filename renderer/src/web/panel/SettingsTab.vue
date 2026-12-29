<template>
  <div class="flex h-full max-w-xl flex-col gap-6 overflow-y-auto pr-2">
    <label class="block">
      <span class="flex">
        <span class="flex-1">{{ t(":opacity") }}</span>
        <span class="font-semibold text-gold-400"
          >{{ app.windowOpacity }}%</span
        >
      </span>
      <input
        v-model.number="app.windowOpacity"
        type="range"
        min="30"
        max="100"
        step="5"
        :class="$style.slider"
        @change="saveConfig()"
      />
      <span class="text-gray-500">{{ t(":opacity_help") }}</span>
    </label>

    <div class="flex flex-col gap-3">
      <div class="flex items-center">
        <span class="flex-1">{{ t(":open_panel") }}</span>
        <hotkey-input v-model="overlayKey" required class="w-48 py-1" />
      </div>
      <div class="flex items-center">
        <span class="flex-1">{{ t(":hold_sheet") }}</span>
        <hotkey-input v-model="cheatSheetKey" no-mod-keys class="w-48 py-1" />
      </div>
    </div>

    <connect-poeden />

    <button class="btn self-start py-2" @click="openSettings(wm)">
      {{ t(":all_settings") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig, pushHostConfig, saveConfig } from "../Config";
import type { PanelWidget, WidgetManager } from "../overlay/interfaces";
import ConnectPoeden from "../services/ConnectPoeden.vue";
import HotkeyInput from "../settings/HotkeyInput.vue";
import { openSettings } from "./open-settings";

const props = defineProps<{ config: PanelWidget }>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("panel");
const app = computed(() => AppConfig());

function save() {
  saveConfig();
  pushHostConfig();
}
const overlayKey = computed({
  get: () => app.value.overlayKey,
  set(key) {
    app.value.overlayKey = key;
    save();
  },
});
const cheatSheetKey = computed({
  get: () => props.config.cheatSheetKey,
  set(key) {
    props.config.cheatSheetKey = key;
    save();
  },
});
</script>

<style lang="postcss" module>
.slider {
  @apply my-1 block h-8 w-full cursor-pointer;
  accent-color: theme("colors.gold.400");
}
</style>
