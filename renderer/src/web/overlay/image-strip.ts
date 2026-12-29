import type { ImageStripWidget, WidgetSpec } from "./widgets";

/** Has no window: the panel lists its images, see panel/CheatSheetsTab.vue */
export default {
  widget: {
    type: "image-strip",
    instances: "multi",
    defaultInstances: (): ImageStripWidget[] => [
      {
        wmId: 0,
        wmType: "image-strip",
        wmTitle: "Cheat sheets",
        wmWants: "hide",
        wmZorder: null,
        wmFlags: ["invisible-on-blur"],
        images: [],
      },
    ],
  } satisfies WidgetSpec,
};
