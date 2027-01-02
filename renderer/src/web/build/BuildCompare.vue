<template>
  <section class="px-4 pb-3 pt-1" :aria-label="t(':title')">
    <template v-if="!config.isOn">
      <p class="font-bold">{{ t(":title") }}</p>
      <p class="my-1 text-gray-400">{{ t(":what") }}</p>
      <button class="btn" @click="openSettings(wm, 'build')">
        {{ t(":set_up") }}
      </button>
    </template>
    <p v-else-if="isLoading" class="text-gray-400" role="status">
      <i class="fas fa-circle-notch fa-spin mr-1" aria-hidden="true" />
      {{ t(":comparing") }}
    </p>
    <template v-else-if="failure">
      <p class="text-orange-300" role="alert">
        {{ t(`:error_${failure}`) }}
      </p>
      <pob-install v-if="failure === 'unavailable'" :port="config.port" />
      <div class="mt-2 flex gap-2">
        <button class="btn" @click="compare">{{ t(":try_again") }}</button>
        <button
          v-if="failure === 'unavailable'"
          class="btn"
          @click="openSettings(wm, 'build')"
        >
          {{ t(":see_steps") }}
        </button>
      </div>
    </template>
    <template v-else-if="result">
      <div
        v-for="(slot, i) in result.slots"
        :key="slot.slot"
        :class="{ 'mt-3 border-t border-gray-700 pt-2': i }"
      >
        <p class="text-lg" :class="VERDICTS[slot.verdict].color">
          <i
            class="fas mr-1"
            :class="VERDICTS[slot.verdict].icon"
            aria-hidden="true"
          />
          {{ t(`:verdict_${slot.verdict}`) }}
        </p>
        <p class="text-gray-400">
          {{
            slot.replaces
              ? t(":instead_of", [slot.replaces, slot.slot])
              : t(":in_empty", [slot.slot])
          }}
        </p>
        <table v-if="rowsOf(slot).length" class="mt-1 w-full">
          <tbody>
            <tr
              v-for="row in rowsOf(slot)"
              :key="row.name"
              :class="{ 'font-bold': row.isMain }"
            >
              <th class="pr-3 text-left font-normal text-gray-400">
                {{ row.name }}
              </th>
              <td class="whitespace-nowrap text-right text-gray-400">
                {{ row.from }} <span aria-hidden="true">→</span>
              </td>
              <td class="pl-1 text-right">{{ row.to }}</td>
              <td
                class="w-20 pl-3 text-right"
                :class="row.isUp ? 'text-green-400' : 'text-red-400'"
              >
                {{ row.change }}
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="slot.requirementsShort.length" class="mt-1 text-orange-300">
          {{ t(":you_need", [slot.requirementsShort.join(", ")]) }}
        </p>
        <p
          v-for="other in slot.othersShort"
          :key="other.slot + other.attribute"
          class="mt-1 text-orange-300"
        >
          {{
            t(":other_needs", [
              other.item ?? other.slot,
              other.required,
              other.attribute,
              other.have,
            ])
          }}
        </p>
        <p v-if="slot.notCounted.length" class="mt-1 text-gray-400">
          {{ t(":not_counted") }} {{ slot.notCounted.join(" / ") }}
        </p>
      </div>
      <p class="mt-2 text-xs text-gray-500">
        {{ t(":with_build", [result.build.name, result.build.level]) }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { inject, onUnmounted, shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";
import { useI18nNs } from "@/web/i18n";
import type { ItemCheckWidget } from "../item-check/widget";
import type { WidgetManager } from "../overlay/interfaces";
import { openSettings } from "../settings/sections";
import PobInstall from "./PobInstall.vue";
import {
  BuildError,
  compareWithBuild,
  RESISTANCES,
  type BuildFailure,
  type Comparison,
  type SlotResult,
  type Verdict,
} from "./compare";

const props = defineProps<{
  item: ParsedItem;
  text: string;
  config: ItemCheckWidget["build"];
}>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("build");

const VERDICTS: Record<Verdict, { icon: string; color: string }> = {
  better: { icon: "fa-arrow-up", color: "text-green-400" },
  worse: { icon: "fa-arrow-down", color: "text-red-400" },
  trade_off: { icon: "fa-balance-scale", color: "text-gold-400" },
  similar: { icon: "fa-equals", color: "text-gray-200" },
  equipped: { icon: "fa-check", color: "text-gray-200" },
  unclear: { icon: "fa-question", color: "text-orange-300" },
};

const isLoading = shallowRef(false);
const failure = shallowRef<BuildFailure | null>(null);
const result = shallowRef<Comparison | null>(null);
let isGone = false;
onUnmounted(() => {
  isGone = true;
});

async function compare() {
  if (!props.config.isOn || isLoading.value) return;
  isLoading.value = true;
  failure.value = null;
  try {
    const { item, text, config } = props;
    const found = await compareWithBuild(item, text, config.port);
    if (!isGone) result.value = found;
  } catch (e) {
    failure.value = e instanceof BuildError ? e.reason : "unavailable";
  } finally {
    isLoading.value = false;
  }
}
watch(() => props.config.isOn, compare, { immediate: true });

const whole = (n: number) => Math.round(n).toLocaleString("en");
const signed = (n: number, text: string) => (n > 0 ? `+${text}` : text);

function rowsOf({ damage, changes }: SlotResult) {
  return [...(damage ? [damage] : []), ...changes].flatMap(
    ({ stat, from, to }) => {
      const isSpeed = stat === "EffectiveMovementSpeedMod";
      const isResistance = RESISTANCES.has(stat);
      const unit = isSpeed || isResistance ? "%" : "";
      const scale = isSpeed ? 100 : 1;
      const [before, after] = [from * scale, to * scale];
      // Less than what the card shows
      if (Math.round(before) === Math.round(after)) return [];
      const isMain = stat === "damage" || stat === "TotalEHP";
      const change =
        isMain && from
          ? `${(((to - from) / Math.abs(from)) * 100).toFixed(1)}%`
          : `${whole(after - before)}${unit}`;
      return {
        name: t(`:stat_${stat}`),
        from: whole(before) + unit,
        to: whole(after) + unit,
        change: signed(to - from, change),
        isUp: to > from,
        isMain,
      };
    },
  );
}
</script>
