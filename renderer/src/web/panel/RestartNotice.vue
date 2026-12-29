<template>
  <div
    v-if="(Host.isElectron || Host.isPanelWindow) && title !== startedWith"
    class="relative flex items-center gap-3 border-b border-gray-700 bg-gold-700/20 px-4 py-2 text-gray-100"
    role="status"
  >
    <span class="flex-1">{{ t(":restart_for", [title]) }}</span>
    <button class="btn" @click="restart">{{ t(":restart") }}</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { AppConfig, saveConfig } from "../Config";

const { t } = useI18nNs("panel");
// The app keeps looking for the window that had this title when it started,
// which is when the panel of the overlay is mounted.
const startedWith = Host.trackedTitle ?? AppConfig().windowTitle;
const title = computed(() => AppConfig().windowTitle);

function restart() {
  saveConfig();
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "restart" },
  });
}
</script>
