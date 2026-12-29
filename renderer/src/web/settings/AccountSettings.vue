<template>
  <setting-group title="PoEden">
    <connect-poeden />
  </setting-group>
  <setting-group :title="t('options.privacy')">
    <p class="text-gray-400">{{ t("poeden.privacy") }}</p>
  </setting-group>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import ConnectPoeden from "../services/ConnectPoeden.vue";
import SettingGroup from "./SettingGroup.vue";

const { t } = useI18n();
</script>
