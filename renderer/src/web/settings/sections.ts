import { shallowRef } from "vue";
import type { WidgetManager } from "../overlay/interfaces";
import type { PanelWidget } from "../overlay/widgets";

export type SettingsSection =
  | "account"
  | "look"
  | "keys"
  | "prices"
  | "waystones"
  | "build"
  | "searches"
  | "chat"
  | "library"
  | "advanced"
  | "report"
  | "about";

export const SETTINGS_SECTIONS: Array<{ id: SettingsSection; icon: string }> = [
  { id: "account", icon: "fa-user" },
  { id: "look", icon: "fa-sliders-h" },
  { id: "keys", icon: "fa-keyboard" },
  { id: "prices", icon: "fa-coins" },
  { id: "waystones", icon: "fa-map" },
  { id: "build", icon: "fa-balance-scale" },
  { id: "searches", icon: "fa-search" },
  { id: "chat", icon: "fa-comment" },
  { id: "library", icon: "fa-book" },
  { id: "advanced", icon: "fa-wrench" },
  { id: "report", icon: "fa-bug" },
  { id: "about", icon: "fa-info-circle" },
];

export const currentSection = shallowRef<SettingsSection>("account");

export function openSettings(wm: WidgetManager, section: SettingsSection) {
  currentSection.value = section;
  const panel = wm.widgets.value.find(
    (w) => w.wmType === "panel",
  ) as PanelWidget;
  panel.tab = "settings";
  wm.show(panel.wmId);
}
