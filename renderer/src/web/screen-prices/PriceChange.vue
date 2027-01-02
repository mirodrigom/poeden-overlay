<template>
  <span
    v-if="rounded"
    class="text-xs"
    :class="rounded > 0 ? 'text-green-400' : 'text-red-400'"
    :title="t('panel.week', [text])"
    >{{ text }}%</span
  >
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

/** In the last 7 days */
const props = defineProps<{ percent: number | undefined }>();

const { t } = useI18n();
const rounded = computed(() => Math.round(props.percent ?? 0));
const text = computed(() => (rounded.value > 0 ? "+" : "") + rounded.value);
</script>
