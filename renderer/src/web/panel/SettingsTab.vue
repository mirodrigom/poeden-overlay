<template>
  <div class="-m-3 flex h-[calc(100%+1.5rem)]">
    <nav
      class="flex w-44 shrink-0 flex-col overflow-y-auto border-r border-gray-700 py-2"
      :aria-label="t('panel.tab_settings')"
    >
      <button
        v-for="item in sections"
        :key="item.id"
        :class="[$style.section, { [$style.on]: section === item.id }]"
        :aria-current="section === item.id ? 'page' : undefined"
        @click="currentSection = item.id"
      >
        <i class="fas w-5 text-center" :class="item.icon"></i>
        {{ t(`options.section_${item.id}`) }}
      </button>
    </nav>
    <div :key="section" class="min-w-0 flex-1 overflow-y-auto px-6 py-4">
      <component :is="PAGES[section]" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { AppConfig } from "../Config";
import {
  currentSection,
  SETTINGS_SECTIONS,
  type SettingsSection,
} from "../settings/sections";
import { useAutoSave } from "../settings/save";
import AboutSettings from "../settings/AboutSettings.vue";
import AccountSettings from "../settings/AccountSettings.vue";
import AdvancedSettings from "../settings/AdvancedSettings.vue";
import BuildSettings from "../settings/BuildSettings.vue";
import ChatSettings from "../settings/ChatSettings.vue";
import KeySettings from "../settings/KeySettings.vue";
import LibrarySettings from "../settings/LibrarySettings.vue";
import LookSettings from "../settings/LookSettings.vue";
import PriceSettings from "../settings/PriceSettings.vue";
import ReportSettings from "../settings/ReportSettings.vue";
import SearchSettings from "../settings/SearchSettings.vue";
import WaystoneSettings from "../settings/WaystoneSettings.vue";

const PAGES: Record<SettingsSection, Component> = {
  account: AccountSettings,
  look: LookSettings,
  keys: KeySettings,
  prices: PriceSettings,
  waystones: WaystoneSettings,
  build: BuildSettings,
  searches: SearchSettings,
  chat: ChatSettings,
  library: LibrarySettings,
  advanced: AdvancedSettings,
  report: ReportSettings,
  about: AboutSettings,
};

const { t } = useI18n();
useAutoSave();

const sections = computed(() => {
  const { enableAlphas, alphas, game } = AppConfig();
  const hasLibrary = enableAlphas && alphas.includes("library");
  return SETTINGS_SECTIONS.filter(({ id }) => {
    if (id === "library") return hasLibrary;
    return !["waystones", "build"].includes(id) || game === "poe2";
  });
});
const section = computed(() =>
  sections.value.some(({ id }) => id === currentSection.value)
    ? currentSection.value
    : "account",
);
</script>

<style lang="postcss" module>
.section {
  @apply flex h-10 shrink-0 items-center gap-3 border-l-2 border-transparent px-4 text-left text-gray-400;

  &:hover {
    @apply bg-gold-700/20 text-gray-100;
  }

  &.on {
    @apply border-gold-400 bg-gold-700/30 text-gold-400;
  }
}
</style>
