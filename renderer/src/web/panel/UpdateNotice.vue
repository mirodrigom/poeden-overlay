<template>
  <div
    v-if="notice"
    class="relative flex items-center gap-3 border-b border-gray-700 bg-gold-700/20 px-4 py-2 text-gray-100"
    role="status"
  >
    <span class="flex-1">{{ notice.text }}</span>
    <template v-if="notice.action">
      <button class="btn" @click="update">{{ notice.action }}</button>
      <button class="btn" @click="dismissed = notice.version">
        {{ t("updates.later") }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";

const { t } = useI18n();
/** Until the next start, which asks again. */
const dismissed = shallowRef("");

const notice = computed(() => {
  const info = Host.updateInfo.value;
  if (!("version" in info)) return null;
  const { version } = info;
  if (info.state === "downloading") {
    return { version, text: t("updates.progress", [version, info.percent]) };
  }
  if (dismissed.value === version) return null;
  if (info.state === "update-failed") {
    return {
      version,
      text: t("updates.failed", [version]),
      action: t("updates.retry"),
    };
  }
  return {
    version,
    text: t("updates.available", [version]),
    action: t(
      info.canInstall ? "updates.update_now" : "updates.downloads_page",
    ),
  };
});

function update() {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "update-and-restart" },
  });
}
</script>
