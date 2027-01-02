import { describe, expect, it } from "vitest";
import { besidePanel } from "@/web/services/annex";

const place = (x: number, width: number, tab: "services" | "temple") =>
  besidePanel({ anchor: { x, y: 4 }, tab }, { width, height: 1080 }, 300, 16);

describe("besidePanel", () => {
  it("goes on the right of the panel, whatever its size", () => {
    expect(place(0, 1920, "services")).toEqual({
      left: 968,
      top: 43.2,
      height: 640,
    });
    expect(place(0, 1920, "temple")?.left).toBe(1224);
  });

  it("goes on the left when the panel is on the right", () => {
    // The panel cannot leave the screen.
    expect(place(90, 1920, "services")?.left).toBe(960 - 8 - 300);
  });

  it("does not cover the panel in a small window", () => {
    expect(place(3, 1280, "services")).toBeNull();
  });
});
