<template>
  <section
    v-if="!Host.isPanelWindow && whispers.isSupported.value && place"
    :class="$style.annex"
    :style="place"
  >
    <header
      class="flex h-10 shrink-0 items-center border-b border-gray-700 px-3"
    >
      <h1 class="font-poe-sc text-base text-gold-400">{{ t(":whispers") }}</h1>
      <button
        v-if="isAlone"
        class="ml-auto h-8 w-8 text-gray-500 hover:text-gray-100"
        :title="t('Close')"
        :aria-label="t('Close')"
        @click="close"
      >
        <i class="fas fa-times"></i>
      </button>
    </header>
    <connect-poeden v-if="account.isDisconnected.value" class="m-3" />
    <p v-else-if="!whispers.data.value" class="p-3 text-gray-500">
      {{ whispers.error.value || t("Loading...") }}
    </p>
    <update-required class="m-3 mb-0" />
    <whisper-sidebar class="min-h-0 !w-auto flex-1 p-3" />
  </section>
</template>

<script lang="ts">
import type { WhispersWidget, WidgetSpec } from "../overlay/interfaces";
import { WHISPERS_KEY } from "./whispers-key";

export default {
  widget: {
    type: "whispers",
    instances: "single",
    initInstance: (): WhispersWidget => ({
      wmId: 0,
      wmType: "whispers",
      wmTitle: "",
      wmWants: "show",
      wmZorder: null,
      wmFlags: ["invisible-on-blur", "menu::skip"],
      hotkey: WHISPERS_KEY,
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { usePoedenAccount } from "@/web/background/Poeden";
import { AppConfig } from "../Config";
import type { PanelWidget, WidgetManager } from "../overlay/interfaces";
import { besidePanel } from "./annex";
import ConnectPoeden from "./ConnectPoeden.vue";
import UpdateRequired from "./UpdateRequired.vue";
import WhisperSidebar from "./WhisperSidebar.vue";
import { useWhispers } from "./whispers";

defineProps<{ config: WhispersWidget }>();

const WIDTH_REM = 19;

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("poeden");
const account = usePoedenAccount();
const whispers = useWhispers();

const isAlone = computed(() => wm.view.value === "whispers");
const place = computed(() => {
  const { anchor, tab } = AppConfig<PanelWidget>("panel")!;
  const width = `${WIDTH_REM}rem`;
  if (isAlone.value) {
    // Where the panel would be
    return {
      width,
      left: `min(${anchor.x}%, calc(100% - ${width}))`,
      top: `min(${anchor.y}%, calc(100% - 20rem))`,
      maxHeight: `${Math.min(90, 98 - anchor.y)}%`,
    };
  }
  // The panel says it is not connected.
  if (!account.connected.value) return null;
  const rem = AppConfig().fontSize;
  const box = besidePanel({ anchor, tab }, wm.size.value, WIDTH_REM * rem, rem);
  return (
    box && {
      width,
      left: `${box.left}px`,
      top: `${box.top}px`,
      maxHeight: `${box.height}px`,
    }
  );
});

function close() {
  Host.sendEvent({ name: "OVERLAY->MAIN::focus-game", payload: undefined });
}
</script>

<style lang="postcss" module>
.annex {
  @apply absolute flex flex-col overflow-hidden rounded-sm border border-gold-700;
  z-index: 1;
  background: rgb(18 21 24 / var(--window-alpha));
  box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.6);
}
</style>
