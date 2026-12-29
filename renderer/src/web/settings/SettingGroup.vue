<template>
  <section class="mb-6">
    <h2 v-if="title" class="font-poe-sc mb-1 text-base text-gold-400">
      {{ title }}
    </h2>
    <p v-if="help" class="mb-2 text-gray-500">{{ help }}</p>
    <slot />
  </section>
</template>

<script setup lang="ts">
defineProps<{ title?: string; help?: string }>();
</script>
