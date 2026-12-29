<template>
  <p class="mb-4 text-gray-500">{{ t(":chat_help") }}</p>
  <div
    v-for="(command, i) in app.commands"
    :key="i"
    class="flex items-center gap-3 border-b border-gray-700/60 py-2"
  >
    <input
      v-model.trim="command.text"
      placeholder="/hideout"
      :aria-label="t(':command')"
      class="setting-text min-w-0 flex-1"
    />
    <hotkey-input
      v-model="command.hotkey"
      class="w-40 py-1"
      :aria-label="t(':command_key')"
    />
    <ui-checkbox v-model="command.send">{{ t(":command_send") }}</ui-checkbox>
    <button
      class="btn-icon h-8 w-8"
      :aria-label="t('panel.remove')"
      :title="t('panel.remove')"
      @click="app.commands.splice(i, 1)"
    >
      <i class="fas fa-trash"></i>
    </button>
  </div>
  <button
    class="btn mt-4"
    @click="app.commands.push({ text: '', hotkey: null, send: true })"
  >
    {{ t(":add_command") }}
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import { AppConfig } from "../Config";
import HotkeyInput from "./HotkeyInput.vue";

const { t } = useI18nNs("options");
const app = computed(() => AppConfig());
</script>
