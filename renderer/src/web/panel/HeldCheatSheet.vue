<template>
  <div v-if="sheet" :class="$style.wrapper">
    <img :src="cheatSheetUrl(sheet.url)" alt="" :class="$style.image" />
  </div>
</template>

<script setup lang="ts">
import { cheatSheetUrl, useHeldCheatSheet } from "./cheat-sheets";

const sheet = useHeldCheatSheet();
</script>

<style lang="postcss" module>
.wrapper {
  @apply pointer-events-none fixed inset-0 flex items-center justify-center p-4;
  z-index: 2147483647;
}

.image {
  @apply max-h-full max-w-full border border-gold-700 object-contain;
}
</style>
