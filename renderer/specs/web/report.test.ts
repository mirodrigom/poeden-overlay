import { describe, expect, it } from "vitest";
import "@specs/vitest.setup";
import { readFileSync } from "node:fs";
import { AREAS, publicLog, reportLink, systemOf } from "@/web/settings/report";

const REPORT = {
  area: "prices" as const,
  text: "No listings\nI pressed Ctrl + D",
  version: "0.6.0",
  game: "poe2" as const,
  system: "Windows 11",
  log: "[10:00:00] info Windows_NT 10.0.26100 / v0.6.0",
};

describe("report of a bug", () => {
  it("fills the fields that the form has", () => {
    const form = readFileSync("../.github/ISSUE_TEMPLATE/bug.yml", "utf8");
    const { url, rest } = reportLink(REPORT);
    const params = new URL(url).searchParams;
    expect(rest).toBe("");
    expect(params.get("title")).toBe("No listings");
    expect(params.get("steps")).toBe(REPORT.text);
    expect(params.get("logs")).toBe(REPORT.log);
    for (const id of params.keys()) {
      if (id === "template" || id === "title") continue;
      expect(form, id).toContain(`id: ${id}\n`);
    }
    for (const area of Object.values(AREAS)) expect(form).toContain(area);
    for (const id of ["system", "game"]) {
      expect(form).toContain(params.get(id)!);
    }
  });

  it("gives what does not fit in the link to paste it", () => {
    const log = "[10:00:00] error something\n".repeat(200);
    const long = reportLink({ ...REPORT, log });
    expect(long.url.length).toBeLessThanOrEqual(2000);
    expect(new URL(long.url).searchParams.get("steps")).toBe(REPORT.text);
    expect(long.rest).toBe(log);

    for (const text of ["não é ".repeat(500), "🐞".repeat(1500)]) {
      const { url, rest } = reportLink({ ...REPORT, text });
      expect(url.length).toBeLessThanOrEqual(2000);
      expect(rest).toBe(`${text.trim()}\n\n${REPORT.log}`);
    }
  });

  it("removes what is private from the log", () => {
    const clean = publicLog(
      [
        "error ENOENT /home/maria/.config/poeden-overlay/x.json",
        "error C:\\Users\\Maria Perez\\AppData\\Local\\x",
        "error at /Users/maria/Library/x",
        "debug [Shortcuts] Keydown Shift + P",
        `error poeden_${"a".repeat(43)} POESESSID=abc123 maria@example.com`,
      ].join("\n"),
    );
    expect(clean).not.toMatch(/maria|perez|Keydown|aaaa|abc123/i);
    expect(clean).toContain("/home/…/.config/poeden-overlay/x.json");
    expect(clean).toContain("C:\\Users\\…\\AppData\\Local\\x");
  });

  it("knows the system from the first line of the log", () => {
    expect(systemOf("info Windows_NT 10.0.26100 / v0.6.0")).toBe("Windows 11");
    expect(systemOf("info Windows_NT 10.0.19045 / v0.6.0")).toBe("Windows 10");
    const linux = "info Linux 7.3.8-201.nobara.fc44.x86_64 / v0.6.0";
    expect(systemOf(linux)).toBe("Linux, game on X11 or XWayland");
    expect(systemOf(`${linux}\ninfo PoE2 runs on Wayland, using KWin`)).toBe(
      "Linux, game on native Wayland",
    );
    expect(systemOf("")).toBeNull();
  });
});
