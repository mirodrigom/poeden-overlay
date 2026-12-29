<template>
  <div class="flex h-full flex-col gap-3">
    <p class="text-gray-400">
      {{
        config.cheatSheetKey
          ? t(":sheets_help", [config.cheatSheetKey])
          : t(":sheets_no_key")
      }}
      <template v-if="wm.isHiddenInGame.value">{{
        t(":sheets_wayland")
      }}</template>
    </p>
    <div class="grid grid-cols-3 gap-3 overflow-y-auto">
      <div v-for="sheet in sheets" :key="sheet.url" class="relative">
        <button
          :class="[$style.sheet, { [$style.on]: sheet.url === current?.url }]"
          :aria-pressed="sheet.url === current?.url"
          :aria-label="t(':use_sheet')"
          @click="config.cheatSheet = sheet.url"
        >
          <img
            :src="cheatSheetUrl(sheet.url)"
            alt=""
            class="h-full w-full object-cover"
          />
        </button>
        <button
          :class="$style.remove"
          :aria-label="t(':remove')"
          :title="t(':remove')"
          @click="remove(sheet)"
        >
          <i class="fas fa-trash"></i>
        </button>
      </div>
      <label :class="$style.add">
        <input
          type="file"
          accept="image/*"
          class="sr-only"
          @input="handleFile"
        />
        <i class="fas fa-plus text-xl"></i>
        {{ t(":add_image") }}
      </label>
    </div>
    <p v-if="hasFailed" class="text-red-400" role="alert">
      {{ t(":image_failed") }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import type {
  ImageStripWidget,
  PanelWidget,
  WidgetManager,
} from "../overlay/interfaces";
import {
  cheatSheetUrl,
  currentCheatSheet,
  listCheatSheets,
  type CheatSheet,
} from "./cheat-sheets";

const props = defineProps<{ config: PanelWidget }>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("panel");

const sheets = computed(() => listCheatSheets(wm.widgets.value));
const current = computed(() =>
  currentCheatSheet(wm.widgets.value, props.config.cheatSheet),
);
const hasFailed = shallowRef(false);

const strips = () =>
  wm.widgets.value.filter(
    (w) => w.wmType === "image-strip",
  ) as ImageStripWidget[];

async function handleFile(e: Event) {
  const target = e.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  hasFailed.value = false;
  try {
    const url = await Host.importFile(file);
    if (!sheets.value.some((sheet) => sheet.url === url)) {
      if (!strips().length) wm.create("image-strip");
      const strip = strips()[0];
      strip.images ??= [];
      strip.images.push({
        id: Math.max(0, ...strip.images.map((_) => _.id)) + 1,
        url,
      });
    }
    props.config.cheatSheet = url;
  } catch {
    hasFailed.value = true;
  } finally {
    target.value = "";
  }
}

function remove({ stripId, id }: CheatSheet) {
  const strip = strips().find((w) => w.wmId === stripId)!;
  strip.images = strip.images.filter((img) => img.id !== id);
}
</script>

<style lang="postcss" module>
.sheet,
.add {
  @apply block h-36 w-full overflow-hidden rounded-sm border border-gray-700;
}

.sheet {
  &:hover {
    @apply border-gold-600;
  }

  &.on {
    @apply border-2 border-gold-400;
  }
}

.add {
  @apply flex cursor-pointer flex-col items-center justify-center gap-2 border-dashed text-gray-400;

  &:hover,
  &:focus-within {
    @apply border-gold-600 text-gold-400;
  }
}

.remove {
  @apply absolute right-1 top-1 h-8 w-8 rounded-sm bg-gray-900/80 text-gray-300;

  &:hover {
    @apply text-red-400;
  }
}
</style>
