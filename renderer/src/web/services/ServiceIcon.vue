<template>
  <!-- The title next to it already says what it is. -->
  <div :class="[$style.icon, { [$style.grid]: icons.length > 1 }]">
    <img v-for="src in icons" :key="src" :src="src" alt="" />
  </div>
</template>

<script setup lang="ts">
defineProps<{ icons: string[] }>();
</script>

<style lang="postcss" module>
.icon {
  @apply flex h-10 w-10 shrink-0 items-center justify-center self-center rounded border border-gray-700 bg-gray-900 p-0.5;

  & > img {
    @apply max-h-full max-w-full object-contain;
  }

  &.grid {
    @apply flex-wrap content-center;

    & > img {
      @apply h-1/2 w-1/2;
    }
  }
}
</style>
