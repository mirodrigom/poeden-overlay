<template>
  <!-- As a label, a click on the text also reaches the control. -->
  <component
    :is="group ? 'div' : 'label'"
    :role="group ? 'group' : undefined"
    :aria-label="group ? label : undefined"
    class="flex min-h-[2.75rem] flex-wrap items-center gap-x-6 gap-y-2 border-b border-gray-700/60 py-2 last:border-b-0"
  >
    <span class="min-w-0 flex-1 basis-52">
      <span class="block text-gray-100">{{ label }}</span>
      <span v-if="help" class="mt-0.5 block text-gray-500">{{ help }}</span>
    </span>
    <span class="flex shrink-0 items-center gap-2"><slot /></span>
  </component>
</template>

<script setup lang="ts">
defineProps<{
  label: string;
  help?: string;
  /** For rows with more than one control */
  group?: boolean;
}>();
</script>
