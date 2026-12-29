import { computed, shallowRef, watch, type Ref } from "vue";
import { createGlobalState, useEventListener } from "@vueuse/core";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import type { ImageStripWidget, PanelWidget, Widget } from "../overlay/widgets";

export interface CheatSheet {
  id: number;
  url: string;
  stripId: number;
}

export function listCheatSheets(widgets: Widget[]): CheatSheet[] {
  return widgets
    .filter((w) => w.wmType === "image-strip")
    .flatMap((w) =>
      (w as ImageStripWidget).images.map((img) => ({
        ...img,
        stripId: w.wmId,
      })),
    );
}

/** The chosen one, or the first if that one was removed */
export function currentCheatSheet(
  widgets: Widget[],
  chosen: string | null,
): CheatSheet | undefined {
  const sheets = listCheatSheets(widgets);
  return sheets.find((sheet) => sheet.url === chosen) ?? sheets[0];
}

/** Images that come with the app have short names; uploaded ones are hashes. */
export function cheatSheetUrl(url: string): string {
  if (url.includes("://")) return url;
  return url.length < 32
    ? `${import.meta.env.BASE_URL}images/${url}`
    : `/uploads/${url}`;
}

function keyName(e: KeyboardEvent): string {
  return e.code.replace(/^(Key|Digit)/, "");
}

const useHeldKey = createGlobalState(() => shallowRef(false));

/** The image to show over everything while the key is down */
export function useHeldCheatSheet(active?: Ref<boolean>) {
  const isDown = useHeldKey();

  if (active) {
    Host.onEvent("MAIN->CLIENT::widget-hold", (e) => {
      if (e.target === "cheat-sheet") isDown.value = e.isDown;
    });
    // The main process only listens to the key while the game is active.
    useEventListener(window, "keydown", (e) => {
      const key = AppConfig<PanelWidget>("panel")?.cheatSheetKey;
      const isTyping =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement;
      if (!key || isTyping || keyName(e) !== key) return;
      e.preventDefault();
      isDown.value = true;
    });
    useEventListener(window, "keyup", (e) => {
      if (keyName(e) === AppConfig<PanelWidget>("panel")?.cheatSheetKey) {
        isDown.value = false;
      }
    });
    watch(active, () => {
      isDown.value = false;
    });
  }

  return computed(() => {
    if (!isDown.value) return undefined;
    const { widgets } = AppConfig();
    const panel = AppConfig<PanelWidget>("panel");
    return currentCheatSheet(widgets, panel?.cheatSheet ?? null);
  });
}
