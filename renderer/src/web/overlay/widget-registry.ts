import type { Component } from "vue";
import type { WidgetSpec } from "./interfaces";
import WidgetStashSearch from "../stash-search/WidgetStashSearch.vue";
import WidgetPanel from "../panel/WidgetPanel.vue";
import PriceCheckWindow from "@/web/price-check/PriceCheckWindow.vue";
import WidgetItemCheck from "@/web/item-check/WidgetItemCheck.vue";
import WidgetImageStrip from "./image-strip";
import WidgetDelveGrid from "./WidgetDelveGrid.vue";
import WidgetItemSearch from "../item-search/WidgetItemSearch.vue";
import WidgetLibrary from "../library/WidgetLibrary.vue";
import WidgetServices from "../services/WidgetServices.vue";
import WidgetWhispers from "../services/WidgetWhispers.vue";
import WidgetExpedition from "../expedition/WidgetExpedition.vue";
import WidgetTemple from "../temple/WidgetTemple.vue";

type WidgetComponent = Component & { widget: WidgetSpec };

export const registry = {
  widgets: [] as WidgetComponent[],

  getWidgetComponent(wmType: string) {
    return this.widgets.find((component) => component.widget.type === wmType);
  },
};

// Core
registry.widgets.push(WidgetPanel as unknown as WidgetComponent);
// Extra
registry.widgets.push(WidgetServices as unknown as WidgetComponent);
registry.widgets.push(WidgetWhispers as unknown as WidgetComponent);
registry.widgets.push(WidgetTemple as unknown as WidgetComponent);
registry.widgets.push(WidgetExpedition as unknown as WidgetComponent);
registry.widgets.push(WidgetItemSearch as unknown as WidgetComponent);
registry.widgets.push(WidgetStashSearch as unknown as WidgetComponent);
registry.widgets.push(PriceCheckWindow as unknown as WidgetComponent);
registry.widgets.push(WidgetItemCheck as unknown as WidgetComponent);
registry.widgets.push(WidgetImageStrip as unknown as WidgetComponent);
registry.widgets.push(WidgetDelveGrid as unknown as WidgetComponent);
registry.widgets.push(WidgetLibrary as unknown as WidgetComponent);
