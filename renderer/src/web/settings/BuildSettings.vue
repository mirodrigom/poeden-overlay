<template>
  <p class="mb-4 text-gray-400">{{ t(":what") }}</p>
  <setting-group :title="t(':title')">
    <setting-switch v-model="build.isOn" :label="t(':turn_on')" />
    <setting-row
      v-if="build.isOn"
      :label="t(':port')"
      :help="t(':port_help', [POB_PORT])"
    >
      <input
        v-model.lazy.number="port"
        class="setting-text w-24 text-center"
        type="number"
        min="1024"
        max="65535"
      />
    </setting-row>
  </setting-group>
  <setting-group :title="t(':steps')">
    <ol class="list-decimal pl-5 text-gray-400">
      <li>
        {{ t(":step_install") }}
        <a
          class="text-gold-400 underline"
          href="https://pobredux.com"
          target="_blank"
          >pobredux.com</a
        >
        <pob-install :port="build.port" @ready="build.isOn = true" />
      </li>
      <li>{{ t(":step_open") }}</li>
      <li>{{ t(":step_server") }}</li>
      <li>{{ t(":step_key", [key]) }}</li>
    </ol>
    <div v-if="build.isOn" class="mt-3 flex items-center gap-3">
      <button class="btn" :disabled="isTesting" @click="test">
        {{ t(":test") }}
      </button>
      <span
        v-if="answer"
        :class="answer.isOk ? 'text-green-400' : 'text-orange-300'"
        role="status"
        >{{ answer.text }}</span
      >
    </div>
  </setting-group>
  <p class="text-gray-500">{{ t(":privacy") }}</p>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { BuildError, openBuild } from "../build/compare";
import PobInstall from "../build/PobInstall.vue";
import { AppConfig } from "../Config";
import { POB_PORT, type ItemCheckWidget } from "../item-check/widget";
import SettingGroup from "./SettingGroup.vue";
import SettingRow from "./SettingRow.vue";
import SettingSwitch from "./SettingSwitch.vue";

const { t } = useI18nNs("build");
const itemCheck = computed(() => AppConfig<ItemCheckWidget>("item-check")!);
const build = computed(() => itemCheck.value.build);
const key = computed(() => itemCheck.value.hotkey ?? t(":no_key"));
const port = computed({
  get: () => build.value.port,
  set: (value: unknown) => {
    const isPort = Number.isInteger(value) && Number(value) >= 1024;
    build.value.port =
      isPort && Number(value) <= 65535 ? Number(value) : POB_PORT;
  },
});

const isTesting = shallowRef(false);
const answer = shallowRef<{ isOk: boolean; text: string } | null>(null);

// The player turns things on in the other program: it says when it is ready.
const timer = setInterval(async () => {
  if (!build.value.isOn || isTesting.value || answer.value?.isOk) return;
  try {
    const { name, level } = await openBuild(build.value.port);
    answer.value = { isOk: true, text: t(":connected", [name, level]) };
  } catch {
    // Not yet
  }
}, 5000);
onUnmounted(() => clearInterval(timer));

async function test() {
  isTesting.value = true;
  try {
    const { name, level } = await openBuild(build.value.port);
    answer.value = { isOk: true, text: t(":connected", [name, level]) };
  } catch (e) {
    const reason = e instanceof BuildError ? e.reason : "unavailable";
    answer.value = { isOk: false, text: t(`:error_${reason}`) };
  } finally {
    isTesting.value = false;
  }
}
</script>
