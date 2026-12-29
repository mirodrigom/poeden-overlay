import { watch } from "vue";
import { AppConfig, pushHostConfig, saveConfig } from "../Config";

const DELAY_MS = 300;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Every change applies and is saved at once, without a button for it. */
export function useAutoSave() {
  watch(
    () => AppConfig(),
    () => {
      clearTimeout(timer);
      // It outlives the page, so that closing it does not lose a change.
      timer = setTimeout(() => {
        saveConfig();
        pushHostConfig();
      }, DELAY_MS);
    },
    { deep: true },
  );
}
