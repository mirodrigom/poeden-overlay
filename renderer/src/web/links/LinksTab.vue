<template>
  <div class="h-full overflow-y-auto pr-1">
    <p class="mb-4 text-gray-400">{{ t(":what") }}</p>
    <section v-for="group in groups" :key="group.id" class="mb-5">
      <h2 class="mb-2 flex items-center gap-2 text-gold-400">
        <i class="fas w-5 text-center" :class="group.icon"></i>
        <span class="font-poe-sc text-base">{{ t(`:group_${group.id}`) }}</span>
      </h2>
      <ul class="grid grid-cols-3 gap-2">
        <li v-for="link in group.links" :key="link.id">
          <a :class="$style.link" :href="link.url" target="_blank">
            <span class="flex items-center justify-between gap-2 text-gray-100">
              {{ link.name }}
              <i class="fas fa-external-link-alt text-xs text-gray-500"></i>
            </span>
            <span class="text-gray-400">{{ t(`:about_${link.id}`) }}</span>
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import { linksOf } from "./links";

const { t } = useI18nNs("links");
const groups = computed(() => linksOf(AppConfig().game));
</script>

<style lang="postcss" module>
.link {
  @apply flex h-full flex-col gap-1 rounded-sm border border-gray-700 px-3 py-2;

  &:hover {
    @apply border-gold-700 bg-gold-700/20;
  }
}
</style>
