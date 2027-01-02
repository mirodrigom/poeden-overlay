<template>
  <aside
    v-if="whispers.data.value"
    class="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto text-gray-200"
    :aria-label="t(':whispers')"
  >
    <p v-if="error" class="text-xs text-red-400" role="alert">{{ error }}</p>
    <section>
      <h2 class="font-poe-sc mb-2 text-base text-gold-400">
        {{ t(":contacted_you") }}
        <span class="text-gray-500">{{ received.length || "" }}</span>
      </h2>
      <p v-if="!received.length" class="text-xs text-gray-500">
        {{ t(":contacted_you_empty") }}
      </p>
      <ul class="flex flex-col gap-2">
        <li v-for="w in received" :key="w.id" :class="$style.card">
          <div class="flex items-start">
            <p class="min-w-0 flex-1 truncate text-gray-100" :title="w.player">
              {{ w.player }}
            </p>
            <button
              v-if="!reported.has(w.id)"
              :class="$style.corner"
              :aria-expanded="reporting === w.id"
              :aria-label="t(':report')"
              :title="t(':report_help')"
              @click="reporting = reporting === w.id ? null : w.id"
            >
              <i class="fas fa-flag text-orange-400"></i>
            </button>
            <button
              :class="$style.corner"
              :disabled="busy != null"
              :aria-label="t(w.confirmed ? ':close_whisper' : ':not_traded')"
              :title="
                t(w.confirmed ? ':close_whisper_help' : ':not_traded_help')
              "
              @click="
                run(w.id, w.confirmed ? whispers.dismiss : whispers.decline)
              "
            >
              <i class="fas fa-times text-red-500"></i>
            </button>
          </div>
          <p class="truncate text-xs text-gray-400" :title="w.about ?? ''">
            {{ detailsOf(w) }}
          </p>
          <div class="mt-2 flex flex-wrap gap-1">
            <template v-if="w.character && canWrite">
              <button class="btn" @click="inviteToParty(w.character)">
                <i class="fas fa-user-plus"></i> {{ t(":invite") }}
              </button>
              <button
                class="btn"
                :title="t(':press_enter')"
                @click="writeInChat(replyTo(w))"
              >
                <i class="fas fa-comment"></i> {{ t(":ask_whisper") }}
              </button>
            </template>
            <button
              v-if="!w.confirmed"
              class="btn"
              :disabled="busy != null"
              :title="t(':confirm_trade_help')"
              @click="run(w.id, whispers.confirm)"
            >
              <i class="fas fa-check text-green-500"></i>
              {{ t(":confirm_trade") }}
            </button>
          </div>
          <report-whisper
            v-if="reporting === w.id"
            :id="w.id"
            @close="reporting = null"
            @sent="onReported(w.id)"
          />
          <p v-if="reported.has(w.id)" class="mt-1 text-xs text-gray-400">
            {{ t(":reported") }}
          </p>
          <p v-if="w.confirmed" class="mt-1 text-xs text-green-500">
            {{ t(":confirmed") }}
          </p>
        </li>
      </ul>
    </section>

    <section>
      <h2 class="font-poe-sc mb-2 text-base text-gold-400">
        {{ t(":you_contacted") }}
        <span class="text-gray-500">{{ sent.length || "" }}</span>
      </h2>
      <p v-if="!sent.length" class="text-xs text-gray-500">
        {{ t(":you_contacted_empty") }}
      </p>
      <ul class="flex flex-col gap-2">
        <li v-for="w in sent" :key="w.id" :class="$style.card">
          <div class="flex items-start">
            <p class="min-w-0 flex-1 truncate text-gray-100" :title="w.about">
              {{ w.about }}
            </p>
            <button
              v-if="!reported.has(w.id)"
              :class="$style.corner"
              :aria-expanded="reporting === w.id"
              :aria-label="t(':report')"
              :title="t(':report_help')"
              @click="reporting = reporting === w.id ? null : w.id"
            >
              <i class="fas fa-flag text-orange-400"></i>
            </button>
          </div>
          <p class="truncate text-xs text-gray-400" :title="w.player">
            {{ w.player }}, {{ ago(w.whisperedAt) }}
          </p>
          <p
            v-if="w.state === 'accepted' || w.state === 'busy'"
            class="mt-1 text-xs"
            :class="w.canRate ? 'text-green-500' : 'text-orange-400'"
          >
            {{ t(w.canRate ? ":accepted" : ":busy") }}
          </p>
          <div class="mt-2 flex flex-wrap gap-1">
            <button
              v-if="canWrite"
              class="btn"
              :title="t(':press_enter')"
              @click="writeInChat(w.message)"
            >
              <i class="fas fa-comment"></i> {{ t(":ask_whisper") }}
            </button>
            <a
              v-if="w.canRate"
              class="btn"
              href="https://poeden.com/services"
              target="_blank"
              :title="t(':rate_help')"
              ><i class="fas fa-thumbs-up text-green-500"></i>
              {{ t(":rate") }}</a
            >
            <button
              class="btn"
              :disabled="busy != null"
              :title="t(':dismiss_help')"
              @click="run(w.id, whispers.dismiss)"
            >
              <i class="fas fa-times"></i> {{ t(":dismiss") }}
            </button>
          </div>
          <report-whisper
            v-if="reporting === w.id"
            :id="w.id"
            @close="reporting = null"
            @sent="onReported(w.id)"
          />
          <p v-if="reported.has(w.id)" class="mt-1 text-xs text-gray-400">
            {{ t(":reported") }}
          </p>
        </li>
      </ul>
    </section>
  </aside>
</template>

<script setup lang="ts">
import { computed, inject, shallowRef, watch } from "vue";
import { useIntervalFn, useNow } from "@vueuse/core";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { usePoedenAccount } from "@/web/background/Poeden";
import type { WidgetManager } from "../overlay/interfaces";
import ReportWhisper from "./ReportWhisper.vue";
import {
  inviteToParty,
  replyTo,
  useWhispers,
  writeInChat,
  type ReceivedWhisper,
} from "./whispers";

const { t } = useI18nNs("poeden");
const whispers = useWhispers();
const wm = inject<WidgetManager>("wm")!;
const account = usePoedenAccount();
const now = useNow({ interval: 30_000 });
/** In a normal browser tab there is no game to type in. */
const canWrite = Host.isElectron;

/** Only while the player can see it */
function load() {
  if (wm.active.value && account.connected.value) whispers.load();
}
watch([wm.active, account.connected], load, { immediate: true });
useIntervalFn(load, 30_000);

const received = computed(() => whispers.data.value?.received ?? []);
const sent = computed(() => whispers.data.value?.sent ?? []);
const busy = shallowRef<string | null>(null);
const failure = shallowRef("");
const error = computed(() => failure.value || whispers.error.value);
/** The one with its report form open */
const reporting = shallowRef<string | null>(null);
const reported = shallowRef<ReadonlySet<string>>(new Set());

function onReported(id: string) {
  reporting.value = null;
  reported.value = new Set([...reported.value, id]);
}

function ago(at: number) {
  const minutes = Math.floor((now.value.getTime() - at) / 60_000);
  if (minutes < 1) return t(":just_now");
  if (minutes < 60) return t(":minutes_ago", [minutes]);
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? t(":hours_ago", [hours])
    : t(":days_ago", [Math.floor(hours / 24)]);
}

const detailsOf = ({ about, whisperedAt }: ReceivedWhisper) =>
  [about, ago(whisperedAt)].filter(Boolean).join(", ");

async function run(id: string, action: (id: string) => Promise<void>) {
  busy.value = id;
  failure.value = "";
  try {
    await action(id);
  } catch (e) {
    failure.value = (e as Error).message;
  } finally {
    busy.value = null;
  }
}
</script>

<style lang="postcss" module>
.card {
  @apply rounded-sm border border-gray-700 p-2;
  background: rgb(255 255 255 / 0.035);
}
.corner {
  @apply -my-0.5 h-7 w-7 shrink-0 rounded-sm;

  &:hover,
  &[aria-expanded="true"] {
    background: rgb(255 255 255 / 0.1);
  }
}
</style>
