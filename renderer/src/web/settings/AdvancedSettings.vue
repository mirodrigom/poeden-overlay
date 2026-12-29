<template>
  <setting-group :title="t(':game_files')">
    <setting-switch
      v-model="app.readClientLog"
      :label="t(':read_log')"
      :help="t(':read_log_help')"
    />
    <setting-row
      v-if="app.readClientLog"
      :label="t(':log_path')"
      :help="t(':log_path_help')"
    >
      <input
        :value="app.clientLog"
        class="setting-text w-80"
        placeholder=".../Path of Exile 2/logs/Client.txt"
        @change="setLogPath"
      />
    </setting-row>
    <setting-row :label="t(':window_title')" :help="t(':window_title_help')">
      <input v-model.lazy="app.windowTitle" class="setting-text w-80" />
    </setting-row>
  </setting-group>
  <setting-group :title="t(':behavior')">
    <setting-switch
      v-model="app.restoreClipboard"
      :label="t(':keep_clipboard')"
      :help="t(':keep_clipboard_help')"
    />
    <setting-number
      v-model="price.initialDelay"
      :label="t(':copy_delay')"
      :help="t(':copy_delay_help')"
      :min="5"
      :max="400"
      unit="ms"
    />
    <setting-switch
      v-model="app.overlayAlwaysClose"
      :label="t(':always_close')"
    />
    <setting-switch
      v-model="app.hideOverlayOnBlur"
      :label="t(':hide_window')"
      :help="t(':hide_window_help')"
    />
  </setting-group>
  <setting-group :title="t(':experiments')">
    <setting-switch v-model="hasLibrary" :label="t(':experiment_library')" />
    <setting-switch v-model="hasBetaCoe" :label="t(':experiment_coe')" />
  </setting-group>
  <setting-group :title="t(':diagnosis')">
    <setting-switch
      v-model="app.logKeys"
      :label="t(':log_keys')"
      :help="t(':log_keys_help')"
    />
    <pre
      class="mt-2 h-48 select-text overflow-auto rounded-sm border border-gray-700 bg-gray-900 p-2"
      tabindex="0"
      >{{ Host.logs.value }}</pre>
  </setting-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { AppConfig, type Config } from "../Config";
import type { PriceCheckWidget } from "../overlay/widgets";
import SettingGroup from "./SettingGroup.vue";
import SettingNumber from "./SettingNumber.vue";
import SettingRow from "./SettingRow.vue";
import SettingSwitch from "./SettingSwitch.vue";

const { t } = useI18nNs("options");
const app = computed(() => AppConfig());
const price = computed(() => AppConfig<PriceCheckWidget>("price-check")!);

function setLogPath(e: Event) {
  app.value.clientLog = (e.target as HTMLInputElement).value.trim() || null;
}

const experiment = (id: Config["alphas"][number]) =>
  computed({
    get: () => app.value.enableAlphas && app.value.alphas.includes(id),
    set(isOn) {
      const { enableAlphas, alphas } = app.value;
      const others = enableAlphas ? alphas.filter((one) => one !== id) : [];
      app.value.alphas = isOn ? [...others, id] : others;
      app.value.enableAlphas = app.value.alphas.length > 0;
    },
  });
const hasLibrary = experiment("library");
const hasBetaCoe = experiment("beta-coe");
</script>
