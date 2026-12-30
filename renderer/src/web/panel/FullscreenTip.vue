<template>
  <div
    v-if="AppConfig().showFullscreenTip"
    class="relative flex items-center gap-3 border-b border-gray-700 bg-gold-700/20 px-4 py-2 text-gray-100"
    role="status"
  >
    <span class="flex-1">{{ t(":fullscreen_tip") }}</span>
    <button class="btn" @click="dismiss">{{ t(":fullscreen_tip_ok") }}</button>
  </div>
</template>

<script setup lang="ts">
import { useI18nNs } from "@/web/i18n";
import { AppConfig, saveConfig } from "../Config";

// Always the same text: the app does not read the settings of the game, so it
// cannot know the display mode.
const { t } = useI18nNs("panel");

function dismiss() {
  AppConfig().showFullscreenTip = false;
  saveConfig();
}
</script>
