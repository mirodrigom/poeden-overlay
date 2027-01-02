<template>
  <div
    v-if="isRequired"
    class="flex flex-wrap items-center gap-3 rounded-sm border border-red-700 bg-red-900/40 p-3 text-gray-100"
    role="alert"
  >
    <i class="fas fa-exclamation-triangle text-red-400"></i>
    <p class="min-w-0 flex-1">
      {{ t("updates.required", [Host.version.value]) }}
      <template v-if="info.state === 'downloading'">{{
        t("updates.progress", [info.version, info.percent])
      }}</template>
    </p>
    <button v-if="canUpdate" class="btn" @click="update">
      {{ t("updates.update_now") }}
    </button>
    <a
      v-else-if="info.state !== 'downloading'"
      class="btn"
      href="https://poeden.com/overlay"
      target="_blank"
      >{{ t("updates.downloads_page") }}</a
    >
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";
import { useUpdateRequired } from "@/web/background/Poeden";

const { t } = useI18n();
const isRequired = useUpdateRequired();
const info = computed(() => Host.updateInfo.value);
const canUpdate = computed(
  () =>
    info.value.state === "update-failed" ||
    (info.value.state === "update-available" && info.value.canInstall),
);

function update() {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "update-and-restart" },
  });
}
</script>
