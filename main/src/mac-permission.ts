import { setTimeout as sleep } from "node:timers/promises";
import { app, dialog, systemPreferences } from "electron";

const CHECK_MS = 1000;

const isAllowed = () => systemPreferences.isTrustedAccessibilityClient(false);

/**
 * Without the Accessibility permission, macOS does not let the overlay find the
 * game or press its keys. Waits until the player gives it, and answers `false`
 * if they prefer to quit.
 */
export async function waitForAccessibility(): Promise<boolean> {
  if (isAllowed()) return true;
  await app.whenReady();
  if (!(await ask())) return false;

  // The notice of the system can be closed by mistake.
  app.on("activate", ask);
  while (!isAllowed()) await sleep(CHECK_MS);
  app.off("activate", ask);
  return true;
}

let isAsking = false;

async function ask(): Promise<boolean> {
  if (isAsking) return true;
  isAsking = true;
  const { response } = await dialog.showMessageBox({
    type: "info",
    message: "PoEden Overlay needs the Accessibility permission",
    detail:
      "It uses it to find the window of the game and to copy the item under your cursor.\n" +
      "\n" +
      "Turn it on in System Settings > Privacy & Security > Accessibility. The overlay then starts by itself.",
    buttons: ["Continue", "Quit"],
    cancelId: 1,
  });
  isAsking = false;
  if (response === 1) {
    app.quit();
    return false;
  }
  // This also adds the app to the list of the settings.
  systemPreferences.isTrustedAccessibilityClient(true);
  return true;
}
