<template>
  <setting-row :label="label" :help="help">
    <input
      type="number"
      :value="modelValue"
      :min="min"
      :max="max"
      class="w-20 rounded-sm border border-gray-700 bg-gray-900 px-2 py-1 text-center"
      @change="commit"
    />
    <span class="w-6 text-gray-500">{{ unit }}</span>
  </setting-row>
</template>

<script setup lang="ts">
import SettingRow from "./SettingRow.vue";

const props = defineProps<{
  modelValue: number;
  label: string;
  help?: string;
  min: number;
  max: number;
  unit: string;
}>();
const emit = defineEmits<{ (e: "update:modelValue", value: number): void }>();

/** Not while typing: a "1" on the way to "16" would already apply. */
function commit(e: Event) {
  const input = e.target as HTMLInputElement;
  const typed = input.valueAsNumber;
  const value = Number.isNaN(typed)
    ? props.modelValue
    : Math.min(Math.max(Math.round(typed), props.min), props.max);
  input.value = String(value);
  emit("update:modelValue", value);
}
</script>
