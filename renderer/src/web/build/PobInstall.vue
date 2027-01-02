<template>
  <div v-if="info" class="mt-1" role="status">
    <template v-if="info.isInstalled">
      <span class="text-green-400">{{ t(":app_installed") }}</span>
      <button class="btn ml-3" :disabled="isSending" @click="send('open')">
        {{ t(":app_open") }}
      </button>
      <p v-if="info.needsRestart" class="mt-1 text-orange-300">
        {{ t(":app_restart") }}
      </p>
    </template>
    <span v-else-if="info.step === 'looking'">{{ t(":app_looking") }}</span>
    <div v-else-if="info.step === 'downloading'" class="flex items-center gap-3">
      <progress class="w-48 accent-gold-400" max="100" :value="info.percent"></progress>
      <span>{{ info.percent }}%</span>
      <button class="btn" @click="send('cancel')">
        {{ t(":app_cancel") }}
      </button>
    </div>
    <span v-else-if="info.step === 'installing'">{{
      t(":app_installing")
    }}</span>
    <template v-else-if="info.canInstall">
      <p v-if="info.step === 'failed'" class="mb-1 text-orange-300">
        {{ t(":app_failed") }}
      </p>
      <template v-if="info.found">
        <p class="mb-1">
          {{ t(":app_found", [info.found.version, size]) }}
        </p>
        <button class="btn" :disabled="isSending" @click="send('install')">
          {{ t(":app_download") }}
        </button>
      </template>
      <button v-else class="btn" :disabled="isSending" @click="send('look')">
        {{ t(":app_install") }}
      </button>
    </template>
    <p v-if="hasFailed && info.step !== 'failed'" class="text-orange-300">
      {{ t(":app_not_open") }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from "vue";
import type { PobAppInfo } from "@ipc/types";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";

const props = defineProps<{ port: number }>();
/** It was installed or opened from here */
const emit = defineEmits<{ (e: "ready"): void }>();
const { t } = useI18nNs("build");

const info = shallowRef<PobAppInfo | null>(null);
const isSending = shallowRef(false);
const hasFailed = shallowRef(false);
const size = computed(() =>
  Math.round((info.value?.found?.size ?? 0) / 1_000_000),
);

async function send(action?: "look" | "install" | "cancel" | "open") {
  isSending.value = action !== undefined;
  hasFailed.value = false;
  try {
    const response = await Host.pobApp(action, props.port);
    if (!response.ok) throw new Error(`${response.status}`);
    const next = (await response.json()) as PobAppInfo;
    const isNew = info.value && !info.value.isInstalled && next.isInstalled;
    info.value = next;
    if (isNew || action === "open") emit("ready");
  } catch {
    hasFailed.value = action !== undefined;
  } finally {
    isSending.value = false;
  }
}

send();
// The download goes on in the app, also with this page closed.
const timer = setInterval(() => {
  if (!isSending.value) send();
}, 1000);
onUnmounted(() => clearInterval(timer));
</script>
