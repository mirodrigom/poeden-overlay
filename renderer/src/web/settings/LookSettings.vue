<template>
  <setting-group :title="t(':window')">
    <setting-row :label="t(':opacity')" :help="t(':opacity_help')">
      <input
        v-model.number="app.windowOpacity"
        type="range"
        min="30"
        max="100"
        step="5"
        class="w-48 cursor-pointer accent-gold-400"
      />
      <span class="w-10 text-right text-gold-400"
        >{{ app.windowOpacity }}%</span
      >
    </setting-row>
    <setting-number
      v-model="app.fontSize"
      :label="t(':text_size')"
      :help="t(':text_size_help')"
      :min="12"
      :max="26"
      unit="px"
    />
    <setting-switch v-model="dimGame" :label="t(':dim_game')" />
    <setting-switch
      v-model="app.overlayBackgroundClose"
      :label="t(':click_outside')"
    />
    <setting-switch
      v-model="app.showAttachNotification"
      :label="t(':ready_notice')"
    />
  </setting-group>
  <setting-group :title="t(':language')">
    <setting-row
      :label="t(':language_of_game')"
      :help="t(':language_of_game_help')"
    >
      <select v-model="language" class="setting-select">
        <option v-for="(name, id) in LANGUAGES" :key="id" :value="id">
          {{ name }}
        </option>
      </select>
    </setting-row>
    <setting-switch
      v-if="app.language !== 'en'"
      v-model="useInternationalSite"
      :label="t(':international_trade')"
      :help="t(':international_trade_help')"
    />
    <setting-switch
      v-if="app.language === 'cmn-Hant'"
      v-model="isGarena"
      label="Hotcool (pathofexile.tw)"
    />
  </setting-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig, defaultConfig, type Config } from "../Config";
import SettingGroup from "./SettingGroup.vue";
import SettingNumber from "./SettingNumber.vue";
import SettingRow from "./SettingRow.vue";
import SettingSwitch from "./SettingSwitch.vue";

const LANGUAGES: Record<Config["language"], string> = {
  "en": "English",
  "ru": "Русский",
  "cmn-Hant": "正體中文",
  "ko": "한국어",
  "ja": "日本語",
  "de": "Deutsch",
  "es": "Español",
  "pt": "Português (Brasil)",
  "fr": "Français",
  "th": "ภาษาไทย",
};
const CLEAR = "rgba(255, 255, 255, 0)";

const { t } = useI18nNs("options");
const app = computed(() => AppConfig());

const dimGame = computed({
  get: () => app.value.overlayBackground !== CLEAR,
  set(isDim) {
    app.value.overlayBackground = isDim
      ? defaultConfig().overlayBackground
      : CLEAR;
  },
});
const language = computed({
  get: () => app.value.language,
  set(value) {
    app.value.language = value;
    if (value !== "cmn-Hant") app.value.realm = "pc-ggg";
  },
});
const useInternationalSite = computed({
  get: () => app.value.preferredTradeSite === "www",
  set(isOn) {
    app.value.preferredTradeSite = isOn ? "www" : "default";
  },
});
const isGarena = computed({
  get: () => app.value.realm === "pc-garena",
  set(isOn) {
    app.value.realm = isOn ? "pc-garena" : "pc-ggg";
  },
});
</script>
