<template>
  <setting-row :label="label" :help="help">
    <button
      type="button"
      role="switch"
      :aria-checked="modelValue"
      :class="[$style.track, { [$style.on]: modelValue }]"
      @click="emit('update:modelValue', !modelValue)"
    >
      <span></span>
    </button>
  </setting-row>
</template>

<script setup lang="ts">
import SettingRow from "./SettingRow.vue";

defineProps<{ modelValue: boolean; label: string; help?: string }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();
</script>

<style lang="postcss" module>
.track {
  @apply flex h-6 w-11 items-center rounded-full border border-gray-600 bg-gray-900 px-0.5;

  & > span {
    @apply h-4 w-4 rounded-full bg-gray-500;
    transition: transform 120ms;
  }

  &.on {
    @apply border-gold-600 bg-gold-700;

    & > span {
      @apply bg-gold-300;
      transform: translateX(1.25rem);
    }
  }
}
</style>
