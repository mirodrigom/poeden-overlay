import { Host } from "@/web/background/IPC";

type HowToGet = Record<string, string[]>;

let request: Promise<HowToGet> | null = null;

async function load(): Promise<HowToGet> {
  const response = await Host.poeden("item-details");
  if (!response.ok) throw new Error(`PoEden answered ${response.status}`);
  return ((await response.json()) as { data: HowToGet }).data;
}

/** Where PoEden's wiki data says that the item comes from */
export async function findHowToGet(name: string): Promise<string[]> {
  request ??= load();
  try {
    return (await request)[name] ?? [];
  } catch {
    // The price is still useful without it. The next item tries again.
    request = null;
    return [];
  }
}
