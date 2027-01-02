import { shallowRef } from "vue";
import type { StashOnScreen } from "@ipc/types";

/** The tabs that the player read since the app opened, by league */
const tabs = shallowRef(new Map<string, Map<string, StashOnScreen>>());

export function rememberTab(league: string, tab: StashOnScreen) {
  const ofLeague = new Map(tabs.value.get(league));
  // One that was read whole is worth more than one with a part covered.
  const last = ofLeague.get(tab.tab);
  if (tab.isPartlyHidden && last && !last.isPartlyHidden) return;
  ofLeague.set(tab.tab, tab);
  tabs.value = new Map(tabs.value).set(league, ofLeague);
}

export function forgetTabs(league: string) {
  const next = new Map(tabs.value);
  next.delete(league);
  tabs.value = next;
}

export const tabsOf = (league: string): StashOnScreen[] => [
  ...(tabs.value.get(league)?.values() ?? []),
];

/** Those of the runes are several tabs inside of one. */
export function tabName(tab: string) {
  const [, part] = /^Socketable (.+)$/.exec(tab) ?? [];
  if (!part) return tab;
  const names: Record<string, string> = {
    "Runen": "Runes",
    "Runen 2": "Runes 2",
    "Idole": "Idols",
    "5": "Socketables",
  };
  return names[part] ?? part;
}
