import type { PanelWidget } from "../overlay/widgets";

const GAP = 8;

/**
 * Next to the panel: on its right, or on its left if it does not fit. `null`
 * if there is no room on either side. The sizes of the panel are the ones of
 * `WidgetPanel.vue`.
 */
export function besidePanel(
  { anchor, tab }: Pick<PanelWidget, "anchor" | "tab">,
  screen: { width: number; height: number },
  width: number,
  rem: number,
): { left: number; top: number; height: number } | null {
  const [w, h, maxHeight] = tab === "temple" ? [76, 54, 0.92] : [60, 40, 0.9];
  const panelWidth = Math.min(w * rem, screen.width * 0.94);
  const height = Math.min(h * rem, screen.height * maxHeight);
  const x = Math.min(
    (anchor.x / 100) * screen.width,
    screen.width - panelWidth,
  );
  const top = Math.min(
    (anchor.y / 100) * screen.height,
    screen.height - height,
  );
  const right = x + panelWidth + GAP;
  if (right + width <= screen.width) return { left: right, top, height };
  const left = x - GAP - width;
  return left >= 0 ? { left, top, height } : null;
}
