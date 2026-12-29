<template>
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
import { useI18n } from "vue-i18n";
import { useLeagues } from "@/web/background/Leagues";
import { usePoedenAccount } from "@/web/background/Poeden";
import ConnectPoeden from "@/web/services/ConnectPoeden.vue";
import UiErrorBox from "@/web/ui/UiErrorBox.vue";

const { t } = useI18n();
const account = usePoedenAccount();
const leagues = useLeagues();
</script>
