<template>
  <div :class="$style.card">
    <div class="flex items-baseline gap-2 px-4 py-2">
      <h2 class="font-poe-sc flex-1 text-base text-gold-400">{{ mapName }}</h2>
      <div class="ml-8 text-gray-400">{{ t("map_check.profile") }}</div>
      <div class="flex gap-0.5">
        <button
          v-for="profile in profiles"
          :key="profile.text"
          @click="profile.select"
          :class="{ 'border border-gray-600': profile.active }"
          :aria-pressed="profile.active"
          class="w-6 bg-gray-800"
        >
          {{ profile.text }}
        </button>
      </div>
    </div>
    <p
      v-if="mapStats.length"
      class="border-y border-gray-700 px-4 py-2"
      role="status"
    >
      <span v-if="counts.d" class="mr-3 text-red-400">
        <i class="fas fa-skull-crossbones" aria-hidden="true" />
        {{ t("map_check.dangerous", [counts.d]) }}
      </span>
      <span v-if="counts.w" class="text-orange-300">
        <i class="fas fa-exclamation-triangle" aria-hidden="true" />
        {{ t("map_check.careful", [counts.w]) }}
      </span>
      <span v-if="!counts.d && !counts.w" class="text-green-400">
        <i class="fas fa-check" aria-hidden="true" />
        {{ t("map_check.nothing_bad") }}
      </span>
    </p>
    <FullscreenImage v-if="image" :src="image" style="height: auto" />
    <div v-if="!mapStats.length" class="px-4 py-2">
      {{ t("map_check.no_mods") }}
    </div>
    <div v-else class="flex flex-col py-2">
      <MapStatButton
        v-for="stat in mapStats"
        :key="stat.matcher + stat.type"
        :stat="stat"
        :config="config"
      />
      <div
        v-for="stat of item.unknownModifiers"
        :key="stat.type + '/' + stat.text"
        class="px-8 py-1"
      >
        <span class="text-orange-400"
          >{{ t("Not recognized modifier") }} &mdash;</span
        >
        {{ stat.text }}
      </div>
    </div>
    <p
      v-if="mapStats.length"
      class="border-t border-gray-700 px-4 py-2 text-xs text-gray-400"
    >
      {{ t("map_check.click_help") }}
    </p>
    <div v-if="hasOutdatedTranslation" class="bg-gray-700 px-8 py-2">
      {{ t("map_check.has_outdated") }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { ItemRarity, ParsedItem } from "@/parser";
import { prepareMapStats, type PreparedStat } from "./prepare-map-stats";
import { type MapCheckConfig, decisionOf, isOutdated } from "./common.js";

import MapStatButton from "./MapStatButton.vue";
import FullscreenImage from "@/web/ui/FullscreenImage.vue";

const props = defineProps<{
  item: ParsedItem;
  config: MapCheckConfig;
}>();

const { t } = useI18n();

const hasOutdatedTranslation = computed<boolean>(() => {
  const { profile } = props.config;
  return props.config.selectedStats.some((entry) => isOutdated(profile, entry));
});

const mapName = computed(() => props.item.info.name);

const image = computed(() =>
  props.item.rarity === ItemRarity.Unique && props.item.isUnidentified
    ? undefined
    : props.item.info.map?.screenshot,
);

const decisionFor = ({ matcher, ref }: PreparedStat) =>
  decisionOf(
    props.config.selectedStats,
    { matchStr: matcher, ref },
    props.config.profile,
  );

const ORDER = "dw";
const rank = (stat: PreparedStat) => {
  const place = ORDER.indexOf(decisionFor(stat));
  return place < 0 ? ORDER.length : place;
};
const mapStats = shallowRef<PreparedStat[]>([]);
// The dangerous ones first. They do not move when the player marks one.
watch(
  [() => props.item, () => props.config.profile],
  () => {
    mapStats.value = prepareMapStats(props.item).sort(
      (a, b) => rank(a) - rank(b),
    );
  },
  { immediate: true },
);

const counts = computed(() => {
  const all = mapStats.value.map(decisionFor);
  const count = (decision: string) =>
    all.filter((other) => other === decision).length;
  return { d: count("d"), w: count("w") };
});

const profiles = computed(() => {
  const ROMAN_NUMERALS = ["I", "II", "III"];
  return ROMAN_NUMERALS.map((text, i) => ({
    text,
    active: props.config.profile === i + 1,
    select: () => {
      props.config.profile = i + 1;
    },
  }));
});
</script>

<style lang="postcss" module>
.card {
  @apply border border-gray-700 text-gray-200;
  background: rgb(18 21 24 / 0.96);
  min-width: 22rem;
  max-width: min(100vw - var(--game-panel), 30rem);
}
</style>
