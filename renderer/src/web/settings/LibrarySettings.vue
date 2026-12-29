<template>
  <setting-group :title="t('panel.tab_library')">
    <setting-row :label="t('library.log_item_key')">
      <hotkey-input v-model="library.logItemKey" class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t('library.output_folder')">
      <input
        v-model.lazy.trim="library.libraryOutputPath"
        class="setting-text w-80"
        placeholder=".../poeden-overlay/apt-data/csv-data"
      />
    </setting-row>
  </setting-group>
  <profile-settings selected-profile="chaos" :profiles="library.profiles" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { AppConfig } from "../Config";
import ProfileSettings from "../library/ProfileSettings.vue";
import type { LibraryWidget } from "../library/widget";
import HotkeyInput from "./HotkeyInput.vue";
import SettingGroup from "./SettingGroup.vue";
import SettingRow from "./SettingRow.vue";

const { t } = useI18n();
const library = computed(() => AppConfig<LibraryWidget>("library")!);
</script>
