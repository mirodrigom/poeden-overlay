<template>
  <div v-if="updateInfo" class="mx-4 mt-2 rounded bg-gray-900 px-2 py-1">
    <p>{{ updateInfo.str1 }}</p>
    <p class="text-gray-500">{{ updateInfo.str2 }}</p>
  </div>
  <div
    v-if="account.isDisconnected.value"
    class="mx-4 mt-4 rounded bg-gray-900 p-2"
  >
    <connect-poeden />
  </div>
  <div v-else-if="leagues.isLoading.value" class="px-4 pt-2">
    <i class="fas fa-info-circle text-gray-600"></i>
    {{ t("app.leagues_loading") }}
  </div>
  <ui-error-box class="mx-4 mt-4" v-else-if="leagues.error.value">
    <template #name>{{ t("app.leagues_failed") }}</template>
    <p>{{ leagues.error.value }}</p>
    <template #actions>
      <button class="btn" @click="leagues.load">{{ t("Retry") }}</button>
    </template>
  </ui-error-box>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useLeagues } from "@/web/background/Leagues";
import { Host } from "@/web/background/IPC";
import { usePoedenAccount } from "@/web/background/Poeden";
import ConnectPoeden from "@/web/services/ConnectPoeden.vue";
import UiErrorBox from "@/web/ui/UiErrorBox.vue";

const { t } = useI18n();
const account = usePoedenAccount();
const leagues = useLeagues();
const updateInfo = computed(() => {
  const rawInfo = Host.updateInfo.value;
  switch (rawInfo.state) {
    case "update-downloaded":
      return {
        str1: t("updates.available", [rawInfo.version]),
        str2: t("updates.installed_on_exit"),
      };
    case "update-available":
      return rawInfo.noDownloadReason
        ? {
            str1: t("updates.available", [rawInfo.version]),
            str2:
              rawInfo.noDownloadReason === "not-supported"
                ? t("updates.download_manually")
                : t("updates.download_disabled"),
          }
        : null;
    default:
      return null;
  }
});
</script>
