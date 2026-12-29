/**
 * PoEden's wiki data has much more than the overlay shows, so only the lines
 * about where each item comes from are kept.
 */
export function howToGetByName(details: unknown): Record<string, string[]> {
  const items = (details as { items?: Record<string, unknown> } | null)?.items;
  const out: Record<string, string[]> = {};
  for (const [name, item] of Object.entries(items ?? {})) {
    const lines = (item as { howToGet?: Array<{ text?: unknown }> }).howToGet;
    const texts = (lines ?? [])
      .map((line) => line.text)
      .filter((text): text is string => typeof text === "string");
    if (texts.length) out[name] = texts;
  }
  return out;
}
