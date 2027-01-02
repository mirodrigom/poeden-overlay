<template>
  <div
    ref="root"
    class="relative"
    :class="{ 'ml-16': !isSmall }"
    :style="{ height: isSmall ? '2.5rem' : '11rem' }"
    @mousemove="look"
    @mouseleave="near = null"
  >
    <svg
      class="h-full w-full overflow-visible"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      role="img"
      :aria-label="label"
    >
      <line
        v-for="y in isSmall ? [] : [0, 50, 100]"
        :key="y"
        x1="0"
        x2="100"
        :y1="y"
        :y2="y"
        class="stroke-gray-800"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        :points="line"
        fill="none"
        class="stroke-gold-400"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <template v-if="!isSmall">
      <span
        class="absolute right-full top-0 -translate-y-1/2 whitespace-nowrap pr-2 text-xs text-gray-500"
        >{{ amount(highest) }} div</span
      >
      <span
        class="absolute bottom-0 right-full translate-y-1/2 whitespace-nowrap pr-2 text-xs text-gray-500"
        >{{ amount(lowest) }} div</span
      >
    </template>
    <template v-if="near">
      <span
        class="pointer-events-none absolute inset-y-0 border-l border-gray-500"
        :style="{ left: `${near.x}%` }"
      />
      <span
        class="pointer-events-none absolute h-2 w-2 rounded-full bg-gold-400"
        :style="{
          left: `${near.x}%`,
          top: `${near.y}%`,
          transform: 'translate(-50%, -50%)',
          boxShadow: '0 0 0 2px rgb(18 21 24)',
        }"
      />
      <span
        class="pointer-events-none absolute z-10 whitespace-nowrap border border-gray-700 bg-gray-900 px-2 py-1 text-sm"
        :style="{
          bottom: '100%',
          left: `${near.x}%`,
          transform: `translateX(-${near.x}%)`,
        }"
        >{{ amount(near.value) }} div · {{ when(near.at) }}</span
      >
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { WealthPoint } from "./history";
import { amount, when } from "./format";

const props = defineProps<{
  points: WealthPoint[];
  label: string;
  isSmall?: boolean;
}>();

const values = computed(() => props.points.map(({ value }) => value));
const highest = computed(() => Math.max(...values.value));
const lowest = computed(() => Math.min(...values.value));

const placed = computed(() => {
  const { points } = props;
  const start = points[0]?.at ?? 0;
  const time = (points.at(-1)?.at ?? 0) - start;
  const range = highest.value - lowest.value;
  return points.map((point) => ({
    ...point,
    x: time ? ((point.at - start) / time) * 100 : 50,
    y: range ? ((highest.value - point.value) / range) * 100 : 50,
  }));
});
const line = computed(() =>
  placed.value.map(({ x, y }) => `${x},${y}`).join(" "),
);

const root = shallowRef<HTMLElement | null>(null);
const near = shallowRef<(typeof placed.value)[number] | null>(null);
function look(e: MouseEvent) {
  const { left, width } = root.value!.getBoundingClientRect();
  const x = ((e.clientX - left) / width) * 100;
  near.value = placed.value.reduce((a, b) =>
    Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a,
  );
}
</script>
