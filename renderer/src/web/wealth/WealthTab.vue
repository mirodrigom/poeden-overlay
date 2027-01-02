<template>
  <div class="flex h-full flex-col gap-4 overflow-y-auto">
    <p v-if="hasFailed" class="text-orange-300" role="alert">
      {{ t(":failed") }}
    </p>
    <p v-else-if="!points.length" class="text-gray-400">
      {{ t(":empty", [key]) }}
    </p>
    <template v-else>
      <div class="flex items-end gap-6">
        <div>
          <p class="text-gray-400">{{ t(":total") }}</p>
          <p class="text-2xl">
            <currency-amount :amount="points.at(-1)!.value" currency="divine" />
          </p>
        </div>
        <div>
          <p class="text-gray-400">{{ t(":change") }}</p>
          <p class="text-lg" :class="colorOf(difference)">
            {{ change(difference) }} div
          </p>
        </div>
        <div class="ml-auto flex gap-1" role="group" :aria-label="t(':period')">
          <button
            v-for="(_, id) in PERIODS"
            :key="id"
            class="btn"
            :class="{ '!bg-gold-400 !text-gray-900': id === period }"
            :aria-pressed="id === period"
            @click="period = id"
          >
            {{ t(`:period_${id}`) }}
          </button>
        </div>
      </div>
      <div v-if="shown.length > 1" class="mx-2 mt-8">
        <wealth-chart :points="shown" :label="t(':chart')" />
        <p class="ml-16 mt-1 flex justify-between text-xs text-gray-500">
          <span>{{ when(shown[0].at) }}</span>
          <span>{{ when(shown.at(-1)!.at) }}</span>
        </p>
      </div>
      <p v-else class="text-gray-400">{{ t(":one_point") }}</p>
      <table class="w-full">
        <thead class="border-b border-gray-700 text-left text-gray-500">
          <tr>
            <th class="py-1 font-normal">{{ t(":tab") }}</th>
            <th class="text-right font-normal">{{ t(":worth") }}</th>
            <th class="text-right font-normal">{{ t(":change") }}</th>
            <th class="text-right font-normal">{{ t(":read") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="tab in tabs"
            :key="tab.tab"
            class="border-b border-gray-800"
          >
            <td class="py-1">{{ tabName(tab.tab) }}</td>
            <td class="text-right">{{ amount(tab.value) }} div</td>
            <td class="text-right" :class="colorOf(tab.change)">
              {{ change(tab.change) }}
            </td>
            <td class="text-right text-gray-400">{{ when(tab.at) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="text-gray-500">{{ t(":how") }}</p>
      <div>
        <button class="btn" @click="remove">
          {{ isSure ? t(":clear_sure") : t(":clear") }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useLeagues } from "@/web/background/Leagues";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import type { ExpeditionWidget } from "../overlay/widgets";
import { tabName } from "../screen-prices/stash-tabs";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { amount, change, when } from "./format";
import {
  clearHistory,
  loadHistory,
  pointsSince,
  readingsOf,
  wealthByTab,
  wealthPoints,
} from "./history";
import WealthChart from "./WealthChart.vue";

const DAY = 24 * 60 * 60 * 1000;
const PERIODS = { day: DAY, week: 7 * DAY, all: Infinity };

const { t } = useI18nNs("wealth");
const leagues = useLeagues();
const league = computed(() => leagues.selectedId.value ?? "");
const key = computed(
  () => AppConfig<ExpeditionWidget>("expedition")!.hotkey ?? "Ctrl + E",
);

const period = shallowRef<keyof typeof PERIODS>("week");
const hasFailed = shallowRef(false);
const isSure = shallowRef(false);
watch(
  league,
  async (id) => {
    isSure.value = false;
    try {
      await loadHistory(id);
      hasFailed.value = false;
    } catch {
      hasFailed.value = true;
    }
  },
  { immediate: true },
);

const readings = computed(() => readingsOf(league.value));
const points = computed(() => wealthPoints(readings.value));
/** Counted from now each time that there is something new to show */
const since = computed(() =>
  readings.value.length ? Date.now() - PERIODS[period.value] : 0,
);
const shown = computed(() => pointsSince(points.value, since.value));
const difference = computed(() =>
  shown.value.length ? shown.value.at(-1)!.value - shown.value[0].value : 0,
);
const tabs = computed(() => wealthByTab(readings.value, since.value));

const colorOf = (divines: number) =>
  change(divines) === "0"
    ? "text-gray-400"
    : divines > 0
      ? "text-green-400"
      : "text-red-400";

async function remove() {
  if (!isSure.value) {
    isSure.value = true;
    return;
  }
  isSure.value = false;
  try {
    await clearHistory(league.value);
  } catch {
    hasFailed.value = true;
  }
}
</script>
