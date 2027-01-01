export const PLANNER_URL = "https://poeden.com/temple";

/** Own session, so its zoom and saved temple do not mix with the trade site. */
export const PLANNER_PARTITION = "persist:poeden-temple";

/** Below 1280 CSS pixels the planner puts the cards under the board. */
export const PLANNER_ZOOM = 0.75;

/** Leaves only the planner: the navigation of the site has no use here. */
export const PLANNER_CSS = `
  body header,
  body footer,
  body nav,
  div:has(> [data-testid="status-bar"]),
  [data-testid="mobile-bottom-nav"] {
    display: none !important;
  }
`;

/** Where the planner keeps the temple, in the browser */
const STORAGE_KEY = "poeden-temple";

/**
 * Code for the page of the planner: replaces the temple and returns the
 * previous one. The options of the atlas are not on the screen, so they stay.
 */
export function replaceTempleScript(temple: object): string {
  // As a string, so nothing in it can run as code.
  const json = JSON.stringify(JSON.stringify(temple));
  return `(() => {
    const previous = localStorage.getItem("${STORAGE_KEY}");
    const next = JSON.parse(${json});
    try {
      const { atlas } = JSON.parse(previous) || {};
      if (atlas && !next.atlas) next.atlas = atlas;
    } catch {}
    localStorage.setItem("${STORAGE_KEY}", JSON.stringify(next));
    return previous;
  })()`;
}

/** Code for the page of the planner: the link of the temple that it shows. */
export const SHARE_PATH_SCRIPT = `document.querySelector("[data-share-path]")?.dataset.sharePath`;

/** The planner itself when the page gives no link, or one to another place. */
export function siteUrl(sharePath: unknown): string {
  if (typeof sharePath !== "string") return PLANNER_URL;
  try {
    const url = new URL(sharePath, PLANNER_URL);
    return url.origin + url.pathname === PLANNER_URL ? url.href : PLANNER_URL;
  } catch {
    return PLANNER_URL;
  }
}

const ERR_ABORTED = -3;

/** A redirect or a second load aborts the first one, which is not a failure. */
export function isLoadFailure(e: {
  errorCode: number;
  isMainFrame: boolean;
}): boolean {
  return e.isMainFrame && e.errorCode !== ERR_ABORTED;
}
