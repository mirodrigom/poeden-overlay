<template>
  <p class="mb-4 text-gray-400">{{ t(":what") }}</p>
  <setting-group :title="t(':title')">
    <label class="mb-3 flex items-center justify-between gap-4">
      {{ t(":area") }}
      <select v-model="area" class="setting-text">
        <option v-for="(_, id) in AREAS" :key="id" :value="id">
          {{ t(`:area_${id}`) }}
        </option>
      </select>
    </label>
    <label>
      {{ t(":text") }}
      <textarea
        v-model="text"
        class="setting-text mt-1 w-full p-2"
        rows="6"
        maxlength="3000"
        :placeholder="t(':text_example')"
      ></textarea>
    </label>
    <setting-switch
      v-model="hasLog"
      class="mt-2"
      :label="t(':log')"
      :help="t(':log_help')"
    />
    <pre
      v-if="hasLog"
      class="max-h-40 select-text overflow-auto whitespace-pre-wrap rounded-sm bg-gray-800 p-2 text-xs text-gray-400"
      >{{ log }}</pre>
  </setting-group>
  <button class="btn" :disabled="!text.trim()" @click="open">
    {{ t(":open") }}
  </button>
  <p v-if="result" ref="notice" class="mt-2 text-green-400" role="status">
    {{ t(result) }}
  </p>
  <div v-if="rest" class="mt-2">
    <button class="btn" @click="copy">{{ t(":copy") }}</button>
  </div>
  <p class="mt-4 text-gray-500">{{ t(":public") }}</p>
</template>

<script lang="ts">
import { shallowRef } from "vue";
import type { Area } from "./report";

// What was written stays when the player goes to look at another tab.
const text = shallowRef("");
const area = shallowRef<Area>("prices");
</script>

<script setup lang="ts">
import { computed, nextTick } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import { AREAS, publicLog, reportLink, systemOf } from "./report";
import SettingGroup from "./SettingGroup.vue";
import SettingSwitch from "./SettingSwitch.vue";

const { t } = useI18nNs("report");

const hasLog = shallowRef(true);
const log = computed(() => publicLog(Host.logs.value));
const rest = shallowRef("");
const result = shallowRef<string | null>(null);
const notice = shallowRef<HTMLElement | null>(null);

async function open() {
  const link = reportLink({
    area: area.value,
    text: text.value,
    version: Host.version.value,
    game: AppConfig().game,
    system: systemOf(Host.logs.value),
    log: hasLog.value ? log.value : "",
  });
  rest.value = link.rest;
  result.value = ":opened";
  if (link.rest) await copy();
  // With a long log it is below what can be seen.
  await nextTick();
  notice.value?.scrollIntoView({ block: "center" });
  window.open(link.url, "_blank", "noopener");
}

async function copy() {
  try {
    await navigator.clipboard.writeText(rest.value);
    result.value = ":opened_copied";
  } catch {
    result.value = ":opened_not_copied";
  }
}
</script>
