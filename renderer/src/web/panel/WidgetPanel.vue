<template>
  <section
    ref="root"
    :class="[
      $style.panel,
      {
        [$style.large]: tab === 'temple',
        [$style.whole]: Host.isPanelWindow,
      },
    ]"
    :style="{ '--x': `${config.anchor.x}%`, '--y': `${config.anchor.y}%` }"
    aria-label="PoEden"
    data-clickable-in-game
  >
    <div :class="$style.background"></div>
    <div :class="$style.top">
      <header :class="$style.header" @mousedown="startMove">
        <img
          src="/images/poeden.png"
          alt="PoEden"
          class="h-10 w-auto"
          draggable="false"
        />
        <game-choice />
        <div class="ml-auto flex shrink-0 items-center gap-5">
          <span v-for="rate in rates" :key="rate.currency" :class="$style.rate">
            <currency-amount :amount="1" currency="divine" />
            <span class="text-gray-500">=</span>
            <currency-amount :amount="rate.amount" :currency="rate.currency" />
          </span>
          <span v-if="Host.version.value" :class="$style.version"
            >v{{ Host.version.value }}</span
          >
          <div v-if="Host.isElectron" class="flex gap-1" @mousedown.stop>
            <button
              :class="[$style.action, { [$style.on]: isPinned }]"
              :aria-pressed="isPinned"
              :aria-label="t(':pin')"
              :title="t(':pin')"
              @click="togglePin"
            >
              <i class="fas fa-thumbtack"></i>
            </button>
            <button
              :class="$style.action"
              :aria-label="t(':close')"
              :title="t(':close')"
              @click="close"
            >
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>
      </header>
    </div>
    <restart-notice />
    <update-notice />
    <fullscreen-tip />

    <div class="relative flex min-h-0 flex-1">
      <nav :class="$style.rail" :aria-label="t(':tools')">
        <button
          v-for="item in tabs"
          :key="item.id"
          :class="[$style.tab, { [$style.on]: tab === item.id }]"
          :aria-current="tab === item.id ? 'page' : undefined"
          @click="config.tab = item.id"
        >
          <img :src="item.icon" alt="" :class="$style.icon" />
          {{ t(`:tab_${item.id}`) }}
        </button>
      </nav>
      <main class="min-h-0 min-w-0 flex-1 p-3 text-gray-200">
        <!-- They stay mounted: a hidden one can be waiting for an answer. -->
        <component
          v-for="widget in single"
          v-show="tab === tabOf(widget.wmType)"
          :key="widget.wmId"
          :is="registry.getWidgetComponent(widget.wmType)"
          :config="widget"
        />
        <search-tab v-show="tab === 'search'" />
        <wealth-tab v-if="tab === 'wealth'" />
        <cheat-sheets-tab v-if="tab === 'sheets'" :config="config" />
        <links-tab v-if="tab === 'links'" />
        <settings-tab v-if="tab === 'settings'" :config="config" />
      </main>
      <!-- There is no room around a window of its own. -->
      <whisper-sidebar
        v-if="Host.isPanelWindow"
        class="border-l border-gray-700 p-3"
      />
    </div>
  </section>
</template>

<script lang="ts">
import type { PanelWidget, WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "panel",
    instances: "single",
    initInstance: (): PanelWidget => ({
      wmId: 0,
      wmType: "panel",
      wmTitle: "",
      wmWants: "show",
      wmZorder: 1,
      wmFlags: ["invisible-on-blur", "menu::skip"],
      anchor: { x: 3, y: 4 },
      tab: "services",
      cheatSheetKey: "F3",
      cheatSheet: null,
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, nextTick, provide, shallowRef, watch } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import { AppConfig } from "../Config";
import type { WidgetManager } from "../overlay/interfaces";
import { registry } from "../overlay/widget-registry";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { openSettings } from "../settings/sections";
import { PANEL_TABS, syncHostedWidgets, tabOf } from "./tabs";
import CheatSheetsTab from "./CheatSheetsTab.vue";
import FullscreenTip from "./FullscreenTip.vue";
import GameChoice from "./GameChoice.vue";
import RestartNotice from "./RestartNotice.vue";
import SearchTab from "./SearchTab.vue";
import SettingsTab from "./SettingsTab.vue";
import LinksTab from "../links/LinksTab.vue";
import WhisperSidebar from "../services/WhisperSidebar.vue";
import WealthTab from "../wealth/WealthTab.vue";
import UpdateNotice from "./UpdateNotice.vue";

const props = defineProps<{ config: PanelWidget }>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("panel");
const { divineRates, queuePricesFetch } = usePoeninja();

const tabs = computed(() => {
  const { enableAlphas, alphas, game } = AppConfig();
  const hasLibrary = enableAlphas && alphas.includes("library");
  return PANEL_TABS.filter(({ id, onlyIn }) =>
    id === "library" ? hasLibrary : !onlyIn || onlyIn === game,
  );
});
const tab = computed(() =>
  tabs.value.some((item) => item.id === props.config.tab)
    ? props.config.tab
    : "services",
);
/** The other hosted ones can be several, and their tab lists them. */
const single = computed(() =>
  wm.widgets.value.filter((w) =>
    ["services", "temple", "library"].includes(w.wmType),
  ),
);

watch([tab, wm.widgets], () => syncHostedWidgets(wm.widgets.value, tab.value), {
  immediate: true,
});
if (Host.takeBuildSetup()) openSettings(wm, "build");
// It opens and closes together with the overlay.
nextTick(() => {
  props.config.wmWants = "show";
});
watch(
  wm.active,
  (isActive) => {
    if (isActive) queuePricesFetch();
  },
  { immediate: true },
);

const rates = computed(() =>
  (AppConfig().game === "poe1"
    ? (["chaos"] as const)
    : (["exalted", "chaos"] as const)
  ).flatMap((currency) => {
    const amount = divineRates.value[currency];
    return amount ? [{ currency, amount }] : [];
  }),
);

const isPinned = computed(
  () => !props.config.wmFlags.includes("invisible-on-blur"),
);
function togglePin() {
  wm.setFlag(props.config.wmId, "invisible-on-blur", isPinned.value);
}
/** What is pinned stays over the game, so closing it takes the pin away. */
async function close() {
  wm.setFlag(props.config.wmId, "invisible-on-blur", true);
  await nextTick();
  Host.sendEvent({ name: "OVERLAY->MAIN::focus-game", payload: undefined });
}

const root = shallowRef<HTMLElement | null>(null);
const isMoving = shallowRef(false);
provide("panel-is-moving", isMoving);

function startMove(e: MouseEvent) {
  if (e.button !== 0 || Host.isPanelWindow) return;
  const box = root.value!.getBoundingClientRect();
  const [dx, dy] = [e.clientX - box.x, e.clientY - box.y];
  const toPercent = (px: number, size: number, max: number) =>
    (100 * Math.min(Math.max(px, 0), Math.max(max - size, 0))) / max;

  isMoving.value = true;
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => {
    isMoving.value = false;
    controller.abort();
  };
  const move = (e: MouseEvent) => {
    const { anchor } = props.config;
    anchor.x = toPercent(e.clientX - dx, box.width, window.innerWidth);
    anchor.y = toPercent(e.clientY - dy, box.height, window.innerHeight);
  };
  window.addEventListener("mousemove", move, { signal });
  window.addEventListener("mouseup", stop, { signal });
  window.addEventListener("blur", stop, { signal });
}
</script>

<style lang="postcss" module>
.panel {
  --w: min(60rem, 94vw);
  --h: min(40rem, 90vh);
  @apply absolute flex flex-col overflow-hidden rounded-sm border border-gold-700;
  z-index: 1;
  width: var(--w);
  height: var(--h);
  /* Tabs have different sizes, and none may leave the screen. */
  left: min(var(--x), calc(100% - var(--w)));
  top: min(var(--y), calc(100% - var(--h)));
  box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.6);

  &.large {
    --w: min(76rem, 94vw);
    --h: min(54rem, 92vh);
  }
}

/* In a window of its own there is nothing behind it. */
.whole {
  @apply rounded-none border-0;
  inset: 0;
  width: auto;
  height: auto;

  .background {
    opacity: 1;
  }

  .header {
    @apply cursor-default;
  }
}

/* Only this one is see-through, so that the texts stay readable. */
.background {
  @apply absolute inset-0 bg-gray-900;
  opacity: var(--window-alpha);
}

.header {
  @apply relative flex h-14 shrink-0 cursor-move select-none items-center gap-3 border-b border-gray-700 px-4;
}

/* What does not fit goes away, from the least to the most useful. */
.top {
  @apply relative shrink-0;
  container: top / inline-size;
}

.rate {
  @apply flex items-center gap-1.5;
}

.version {
  @apply text-gray-500;
}

@container top (max-width: 57rem) {
  .version,
  .rate:nth-child(n + 2) {
    display: none;
  }
}

@container top (max-width: 40rem) {
  .rate {
    display: none;
  }
}

.action {
  @apply h-8 w-8 rounded-sm text-gray-500;

  &:hover {
    @apply bg-gray-700 text-gray-100;
  }

  &.on {
    @apply text-gold-400;
  }
}

.rail {
  @apply flex w-24 shrink-0 flex-col overflow-y-auto border-r border-gray-700;
  container: rail / size;
}

.tab {
  @apply flex h-20 shrink-0 flex-col items-center justify-center gap-1 border-r-2 border-transparent text-gray-400;

  &:hover {
    @apply bg-gold-700/20 text-gray-100;
  }

  &.on {
    @apply border-gold-400 bg-gold-700/30 text-gold-400;
  }
}

.icon {
  @apply h-11 w-11 object-contain;
}

/* A small game window: more tabs without scrolling */
@container rail (max-height: 34rem) {
  .tab {
    @apply h-14 gap-0 text-sm;
  }

  .icon {
    @apply h-8 w-8;
  }
}
</style>
