/**
 * A bug report, as a link that opens the form of GitHub already filled. The
 * player reads it and sends it with their own account.
 */
const FORM = "https://github.com/mirodrigom/poeden-overlay/issues/new";
/** Electron opens no more than 2081 characters on Windows. */
const MAX_URL = 2000;
const MAX_TITLE = 80;
const MAX_LOG_LINES = 60;

/** The options of `.github/ISSUE_TEMPLATE/bug.yml`, which have to be the same */
export const AREAS = {
  start: "It does not open, or does not appear over the game",
  keys: "Hotkeys",
  prices: "Item prices",
  services: "Services or messages to sellers",
  temple: "Vaal Temple or Read screen",
  settings: "Settings",
  other: "Something else",
};
export type Area = keyof typeof AREAS;

interface Report {
  area: Area;
  text: string;
  version: string;
  game: "poe1" | "poe2";
  /** Already without what is private. Empty if the player does not want it */
  log: string;
  system: string | null;
}

/**
 * The end of the log without what is private: an issue is public. The names of
 * the folders say who the player is, and the keys could be something they typed.
 */
export function publicLog(log: string): string {
  return log
    .split("\n")
    .filter((line) => line.trim() && !line.includes("[Shortcuts] Keydown"))
    .slice(-MAX_LOG_LINES)
    .join("\n")
    .replace(/(\/home\/|\/Users\/|[A-Za-z]:\\+Users\\+)[^/\\\n:"']+/g, "$1…")
    .replace(/poeden_[\w-]+/g, "poeden_…")
    .replace(/POESESSID\S*/gi, "POESESSID…")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "…@…");
}

/** One of the options of the form, from what the app logs when it starts */
export function systemOf(log: string): string | null {
  const [, type, build] =
    /info (\w+) (?:\d+\.\d+\.)?(\d*).* \/ v/.exec(log) ?? [];
  if (type === "Windows_NT") {
    return Number(build) >= 22000 ? "Windows 11" : "Windows 10";
  }
  if (type !== "Linux") return null;
  return log.includes("runs on Wayland")
    ? "Linux, game on native Wayland"
    : "Linux, game on X11 or XWayland";
}

/** `rest` is what does not fit in the link, for the player to paste it. */
export function reportLink(report: Report): { url: string; rest: string } {
  const text = report.text.trim();
  const link = (steps: string, logs: string) => {
    const params = new URLSearchParams({
      template: "bug.yml",
      title: shorten(text.split("\n")[0], MAX_TITLE),
      area: AREAS[report.area],
      version: report.version,
      game: report.game === "poe1" ? "Path of Exile 1" : "Path of Exile 2",
      ...(report.system && { system: report.system }),
      steps,
      ...(logs && { logs }),
    });
    return `${FORM}?${params.toString()}`;
  };

  const whole = link(text, report.log);
  if (whole.length <= MAX_URL) return { url: whole, rest: "" };
  const withoutLog = link(text, "");
  if (withoutLog.length <= MAX_URL)
    return { url: withoutLog, rest: report.log };

  let length = text.length;
  while (length > 0 && link(shorten(text, length), "").length > MAX_URL) {
    length = Math.floor(length * 0.9);
  }
  return {
    url: link(shorten(text, length), ""),
    rest: [text, report.log].filter(Boolean).join("\n\n"),
  };
}

/** By characters, as half of an emoji cannot be in a link */
function shorten(text: string, max: number): string {
  const characters = [...text];
  return characters.length <= max
    ? text
    : `${characters.slice(0, Math.max(max - 1, 0)).join("")}…`;
}
