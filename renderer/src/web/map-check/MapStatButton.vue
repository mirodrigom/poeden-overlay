<template>
  <div class="flex">
    <button @click="handleClick" :class="[$style.cycleBtn, btnStyle().bg]">
      <i class="w-4 shrink-0 text-center" :class="btnStyle().icon" />
      <ItemModifierText
        class="truncate"
        :text="stat.matcher"
        :roll="stat.roll"
      />
    </button>
    <button @click="toggleSeenStatus" :class="$style.seenBtn">
      <i v-if="newStatIconVisible()" class="fas fa-eye-slash"></i>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, useCssModule } from "vue";
import { PreparedStat } from "./prepare-map-stats";
import {
  nextDecision,
  decisionCreate,
  decisionOf,
  type MapCheckConfig,
} from "./common.js";

import ItemModifierText from "../ui/ItemModifierText.vue";

const props = defineProps<{
  stat: PreparedStat;
  config: MapCheckConfig;
}>();

const $style = useCssModule();

const entry = computed(() =>
  props.config.selectedStats.find(
    ({ matcher }) => matcher === props.stat.matcher,
  ),
);

const decision = computed<string>({
  get() {
    return decisionOf(
      props.config.selectedStats,
      { matchStr: props.stat.matcher, ref: props.stat.ref },
      props.config.profile,
    );
  },
  set(value) {
    const newSet = decisionCreate(
      value,
      props.config.profile,
      entry.value?.decision,
    );
    if (!entry.value) {
      props.config.selectedStats.push({
        matcher: props.stat.matcher,
        decision: newSet,
      });
    } else {
      entry.value.decision = newSet;
    }
  },
});

function newStatIconVisible(): boolean {
  if (props.config.showNewStats) {
    return decision.value === "-";
  }
  return false;
}

function toggleSeenStatus() {
  if (props.config.showNewStats) {
    decision.value = decision.value === "-" ? "s" : "-";
  }
}

function btnStyle() {
  switch (decision.value) {
    case "d":
      return { bg: $style.danger, icon: "fas fa-skull-crossbones" };
    case "w":
      return { bg: $style.warn, icon: "fas fa-exclamation-triangle" };
    case "g":
      return { bg: $style.good, icon: "fas fa-check" };
  }
  return { bg: $style.normal, icon: undefined };
}

function handleClick() {
  decision.value = nextDecision(decision.value);
}
</script>

<style lang="postcss" module>
.cycleBtn {
  @apply px-2 py-1.5;
  display: flex;
  align-items: center;
  @apply gap-x-2;
  line-height: 1.25;
  text-align: left;
  overflow: hidden;
  flex: 1;

  &.danger {
    @apply bg-red-700;
  }
  &.warn {
    @apply bg-orange-600;
  }
  &.good {
    @apply bg-green-700;
  }

  &.normal:hover {
    @apply bg-gray-700;
  }
}

.seenBtn {
  @apply w-8;
  display: flex;
  align-items: center;
  justify-content: center;
  @apply text-gray-600;
  text-align: center;
  line-height: 1;
}
</style>
