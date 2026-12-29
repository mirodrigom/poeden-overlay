import type { WidgetManager } from "../overlay/interfaces";

/** Without `wmId`, the settings of the whole app */
export function openSettings(wm: WidgetManager, wmId?: number) {
  const settings = wm.widgets.value.find((w) => w.wmType === "settings")!;
  if (wmId !== undefined) {
    wm.setFlag(settings.wmId, `settings::widget=${wmId}`, true);
  }
  wm.show(settings.wmId);
}
