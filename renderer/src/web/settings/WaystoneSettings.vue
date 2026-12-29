<template>
  <div class="flex h-full flex-col">
    <p class="mb-3 text-gray-500">{{ t("options.waystones_help") }}</p>
    <div class="mb-3 flex items-center gap-6">
      <input
        v-model="search"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        class="setting-text w-64"
      />
      <UiToggle v-model="onlySelected">{{ t(":search_selected") }}</UiToggle>
      <UiToggle v-model="maps.showNewStats">{{ t(":new_mods_icon") }}</UiToggle>
    </div>
    <div class="flex items-center border-b border-gray-700 pb-1 text-gray-500">
      <div class="flex-1 px-2">
        {{ t(":search_stat_col", [filteredStats.length]) }}
      </div>
      <div
        class="flex items-center gap-x-1 text-center text-gray-100"
        style="padding-right: calc(0.875rem + 2.35rem)"
      >
        <i
          class="fas fa-exclamation-triangle w-8 bg-orange-600 py-1"
          :title="t('options.waystone_warning')"
        ></i>
        <i
          class="fas fa-skull-crossbones w-8 bg-red-700 py-1"
          :title="t('options.waystone_danger')"
        ></i>
        <i
          class="fas fa-check w-8 bg-green-700 py-1"
          :title="t('options.waystone_good')"
        ></i>
      </div>
    </div>
    <VirtualScroll
      class="flex-1"
      style="overflow-y: scroll"
      :items="filteredStats"
      :item-height="2 * fontSize"
      v-slot="props"
    >
      <SettingsMatcherEntry
        :style="{ position: 'absolute', top: `${props.top}px` }"
        :matcher="props.item"
        :selected-stats="maps.selectedStats"
        :profile="maps.profile"
      />
    </VirtualScroll>
  </div>
</template>

<script lang="ts">
import { STATS_ITERATOR } from "@/assets/data";
import {
  StatMatcher,
  StatTag,
  decisionHasColor,
  isOutdated,
} from "../map-check/common.js";

function tagToShowOrder(tag?: StatTag): number {
  switch (tag) {
    case StatTag.UberMapExclusive:
      return 1;
    case StatTag.HeistExclusive:
      return 2;
  }
  return 0;
}

function findAllAreaMods(): StatMatcher[] {
  const out: StatMatcher[] = [];
  for (const stat of STATS_ITERATOR("AreaMods")) {
    if (!stat.fromAreaMods && !stat.fromUberAreaMods && !stat.fromHeistAreaMods)
      continue;

    const tag =
      stat.fromHeistAreaMods && !stat.fromAreaMods
        ? StatTag.HeistExclusive
        : stat.fromUberAreaMods && !stat.fromAreaMods
          ? StatTag.UberMapExclusive
          : undefined;

    for (const c of stat.matchers) {
      out.push({ matchStr: c.string, tag });
    }
  }
  out.sort(
    (a, b) =>
      tagToShowOrder(a.tag) - tagToShowOrder(b.tag) ||
      a.matchStr.localeCompare(b.matchStr),
  );
  return out;
}
</script>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import type { ItemCheckWidget } from "../item-check/widget.js";

import UiToggle from "@/web/ui/UiToggle.vue";
import VirtualScroll from "@/web/ui/VirtualScroll.vue";
import SettingsMatcherEntry from "../map-check/SettingsMatcherEntry.vue";

const maps = computed(() => AppConfig<ItemCheckWidget>("item-check")!.maps);

const selectedProfileMatchers = computed(() => {
  const { profile } = maps.value;
  const matchers = new Set<string>();
  for (const entry of maps.value.selectedStats) {
    if (decisionHasColor(entry.decision, profile)) {
      matchers.add(entry.matcher);
    }
  }
  return matchers;
});

const outdatedTranslationList = computed<StatMatcher[]>(() => {
  const { profile } = maps.value;
  return maps.value.selectedStats
    .filter((entry) => isOutdated(profile, entry))
    .map((entry) => ({ matchStr: entry.matcher, tag: StatTag.Outdated }));
});

const areaStatsDb = computed(() => findAllAreaMods());
const search = ref("");
const onlySelected = ref(false);
const filteredStats = computed<StatMatcher[]>(() => {
  const q = search.value.toLowerCase().split(" ");

  const filtered = areaStatsDb.value.filter((stat) => {
    const searchStr = stat.matchStr.toLowerCase();
    if (!q.every((part) => searchStr.includes(part))) return false;
    if (onlySelected.value) {
      return selectedProfileMatchers.value.has(stat.matchStr);
    }
    return true;
  });

  return [...outdatedTranslationList.value, ...filtered];
});

const fontSize = computed(() => AppConfig().fontSize);
const { t } = useI18nNs("map_check");
</script>
