import type { Game } from "../Config";
import type { Widget } from "../overlay/widgets";

export type PanelTab =
  | "services"
  | "temple"
  | "wealth"
  | "search"
  | "sheets"
  | "links"
  | "library"
  | "settings";

export interface PanelTabSpec {
  id: PanelTab;
  icon: string;
  /** Widgets that live inside this tab instead of in a window of their own */
  hosts: string[];
  /** It exists in one of the games. */
  onlyIn?: Game;
}

const icon = (name: string) => `/images/panel/${name}.webp`;

export const PANEL_TABS: PanelTabSpec[] = [
  { id: "services", icon: icon("nav-trade"), hosts: ["services"] },
  { id: "temple", icon: icon("temple"), hosts: ["temple"], onlyIn: "poe2" },
  { id: "wealth", icon: "/images/divine.png", hosts: [], onlyIn: "poe2" },
  {
    id: "search",
    icon: icon("nav-stash"),
    hosts: ["item-search", "stash-search"],
  },
  { id: "sheets", icon: icon("nav-atlas"), hosts: ["image-strip"] },
  { id: "links", icon: "/images/wisdom.png", hosts: [] },
  { id: "library", icon: icon("library"), hosts: ["library"] },
  { id: "settings", icon: icon("settings"), hosts: [] },
];

export function tabOf(wmType: string): PanelTab | undefined {
  return PANEL_TABS.find((tab) => tab.hosts.includes(wmType))?.id;
}

/** The widgets load their data only while they want to be shown. */
export function syncHostedWidgets(widgets: Widget[], tab: PanelTab) {
  for (const widget of widgets) {
    const home = tabOf(widget.wmType);
    if (home) widget.wmWants = home === tab ? "show" : "hide";
  }
}
