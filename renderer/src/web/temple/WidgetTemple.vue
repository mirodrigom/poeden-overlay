<template>
  <widget
    :config="config"
    :removable="false"
    move-handles="corners"
    v-slot="{ isMoving }"
  >
    <div
      class="widget-default-style flex flex-col overflow-hidden text-gray-100"
      :style="
        Host.isElectron
          ? 'width: min(64rem, 85vw); height: min(48rem, 80vh)'
          : undefined
      "
    >
      <div class="flex items-center gap-2 p-2">
        <img src="/images/poeden.png" alt="PoEden" class="h-8 w-auto" />
        <span class="text-base">{{ t(":temple") }}</span>
        <button
          v-if="Host.isElectron"
          class="btn ml-2"
          :disabled="state !== 'ready' || isReading"
          @click="readScreen"
        >
          <i class="fas fa-camera"></i>
          {{ t(isReading ? ":reading_screen" : ":read_screen") }}
        </button>
        <a
          :href="PLANNER_URL"
          target="_blank"
          class="ml-auto text-xs text-gray-400 hover:text-gray-100"
          >{{ t(":see_on_site") }} <i class="fas fa-external-link-alt"></i
        ></a>
      </div>

      <template v-if="Host.isElectron">
        <div v-if="reading" class="flex items-center gap-2 px-2 pb-2">
          <p
            :class="reading.isOk ? 'text-gray-300' : 'text-red-400'"
            role="status"
          >
            {{ reading.text }}
          </p>
          <button v-if="previousTemple" class="btn" @click="undoReading">
            {{ t(":undo_reading") }}
          </button>
        </div>
        <div v-if="state === 'failed'" class="p-3 pt-0" role="alert">
          <p class="mb-2 text-red-400">{{ t(":temple_failed") }}</p>
          <button class="btn" @click="retry">{{ t(":retry") }}</button>
        </div>
        <p
          v-else-if="state === 'loading'"
          class="px-3 text-gray-500"
          role="status"
        >
          {{ t("Loading...") }}
        </p>
        <!-- While moving, the page would swallow the mouse events. -->
        <webview
          v-if="wasOpened && state !== 'failed'"
          ref="view"
          :src="PLANNER_URL"
          :partition="PLANNER_PARTITION"
          class="min-h-0 flex-1"
          :class="{
            'opacity-0': state === 'loading',
            'pointer-events-none': isMoving,
          }"
          @dom-ready="handleReady"
          @did-fail-load="handleFailLoad"
          @did-navigate="handleNavigate"
        />
      </template>
    </div>
  </widget>
</template>

<script lang="ts">
import type { WidgetSpec, TempleWidget } from "../overlay/interfaces";

export default {
  widget: {
    type: "temple",
    instances: "single",
    initInstance: (): TempleWidget => ({
      wmId: 0,
      wmType: "temple",
      wmTitle: "{icon=fa-gopuram}",
      wmWants: "hide",
      wmZorder: null,
      wmFlags: ["invisible-on-blur"],
      anchor: { pos: "tl", x: 5, y: 16 },
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { inject, onUnmounted, shallowRef, watch } from "vue";
import type { TempleReadResult } from "@ipc/types";
import { Host } from "@/web/background/IPC";
import { useI18nNs } from "@/web/i18n";
import type { WidgetManager } from "../overlay/interfaces";
import Widget from "../overlay/Widget.vue";
import {
  PLANNER_CSS,
  PLANNER_PARTITION,
  PLANNER_URL,
  PLANNER_ZOOM,
  isLoadFailure,
  replaceTempleScript,
} from "./planner";

/** The part of Electron's `<webview>` used here. */
interface WebviewElement extends HTMLElement {
  insertCSS(css: string): Promise<string>;
  executeJavaScript(code: string): Promise<unknown>;
  reload(): void;
  setZoomFactor(factor: number): void;
}

const props = defineProps<{ config: TempleWidget }>();

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("poeden");

const view = shallowRef<WebviewElement | null>(null);
const state = shallowRef<"loading" | "ready" | "failed">("loading");
/** The site is not contacted until the player opens the widget. */
const wasOpened = shallowRef(false);

watch(
  () => props.config.wmWants === "show" && wm.active.value,
  (isOpen) => {
    if (isOpen) wasOpened.value = true;
  },
  { immediate: true },
);

async function handleReady() {
  const el = view.value;
  if (!el) return;
  el.setZoomFactor(PLANNER_ZOOM);
  try {
    await el.insertCSS(PLANNER_CSS);
  } finally {
    if (state.value === "loading") state.value = "ready";
  }
}

function handleFailLoad(
  e: Event & { errorCode: number; isMainFrame: boolean },
) {
  if (isLoadFailure(e)) state.value = "failed";
}

function handleNavigate(e: Event & { httpResponseCode: number }) {
  if (e.httpResponseCode >= 400) state.value = "failed";
}

function retry() {
  state.value = "loading";
}

const isReading = shallowRef(false);
const reading = shallowRef<{ isOk: boolean; text: string } | null>(null);
/** The temple that the last reading replaced */
const previousTemple = shallowRef<string | null>(null);

function readScreen() {
  isReading.value = true;
  reading.value = null;
  previousTemple.value = null;
  Host.sendEvent({ name: "OVERLAY->MAIN::read-temple", payload: undefined });
}

const listener = Host.onEvent("MAIN->OVERLAY::temple-reading", async (e) => {
  try {
    reading.value = await showReading(e);
  } catch {
    reading.value = { isOk: false, text: t(":read_capture-failed") };
  } finally {
    isReading.value = false;
  }
});
onUnmounted(() => {
  listener.abort();
});

async function showReading(e: TempleReadResult) {
  if (e.status !== "ok") return { isOk: false, text: t(`:read_${e.status}`) };
  const previous = await loadTemple(e.temple);
  previousTemple.value = typeof previous === "string" ? previous : null;
  const { tiles, hand } = e.temple;
  let text = t(":read_ok", [Object.keys(tiles).length, hand.length]);
  if (e.uncertain.length) {
    text += " " + t(":read_uncertain", [e.uncertain.join(", ")]);
  }
  return { isOk: true, text };
}

/** Returns the temple that was there. */
async function loadTemple(temple: object): Promise<unknown> {
  const el = view.value!;
  const previous = await el.executeJavaScript(replaceTempleScript(temple));
  state.value = "loading";
  el.reload();
  return previous;
}

async function undoReading() {
  const previous = previousTemple.value!;
  previousTemple.value = null;
  reading.value = null;
  await loadTemple(JSON.parse(previous));
}
</script>
