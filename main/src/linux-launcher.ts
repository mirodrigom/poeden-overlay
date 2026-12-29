import fs from "node:fs";
import path from "node:path";

// File managers do not show the icon inside an AppImage, and the file is not in
// the applications menu either. So the first run leaves a launcher in both
// places, as the installer does on Windows.

const FILE_NAME = "poeden-overlay.desktop";
/** Only files with this line are ours to rewrite. */
const MARK = "X-PoEden-Launcher=true";

export interface LauncherPaths {
  appImage: string;
  /** PNG of the app. */
  icon: string;
  /** Usually ~/.local/share */
  dataHome: string;
  /** Not every desktop environment has one. */
  desktop?: string;
  /** Remembers what was done, so a deleted launcher does not come back. */
  stateFile: string;
}

/** A string value of a desktop entry. */
function escapeValue(value: string) {
  return value.replace(/\\/g, "\\\\");
}

/** An argument of `Exec`, which has its own quotes below the string escapes. */
function escapeExec(arg: string) {
  const quoted = arg.replace(/(["`$\\])/g, "\\$1").replace(/%/g, "%%");
  return escapeValue(`"${quoted}"`);
}

export function desktopEntry(appImage: string, icon: string) {
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=PoEden Overlay",
    "Comment=Price check and services overlay for Path of Exile",
    "Comment[es]=Precios y servicios para Path of Exile",
    `Exec=${escapeExec(appImage)}`,
    `TryExec=${escapeValue(appImage)}`,
    `Icon=${escapeValue(icon)}`,
    "StartupWMClass=PoEden Overlay",
    "Terminal=false",
    "Categories=Game;",
    MARK,
    "",
  ].join("\n");
}

function readIfExists(file: string) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Returns the launchers it wrote. */
export function installLauncher(paths: LauncherPaths): string[] {
  const { appImage, dataHome, desktop, stateFile } = paths;
  // A line break would end the entry and start another key.
  if (/[\r\n]/.test(appImage + dataHome)) return [];

  const lastAppImage = readIfExists(stateFile);
  const isFirstRun = lastAppImage === null;

  const iconFile = path.join(
    dataHome,
    "icons",
    FILE_NAME.replace(/desktop$/, "png"),
  );
  const entry = desktopEntry(appImage, iconFile);

  const folders = [path.join(dataHome, "applications")];
  if (desktop && fs.existsSync(desktop)) folders.push(desktop);

  const files = folders
    .map((folder) => path.join(folder, FILE_NAME))
    .filter((file) => {
      const current = readIfExists(file);
      if (current === null) return isFirstRun;
      return current.split("\n").includes(MARK) && current !== entry;
    });

  if (files.length) {
    fs.mkdirSync(path.dirname(iconFile), { recursive: true });
    fs.writeFileSync(iconFile, fs.readFileSync(paths.icon));
    for (const file of files) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, entry);
      // KDE asks before opening a launcher that is not executable.
      fs.chmodSync(file, 0o755);
    }
  }
  if (lastAppImage !== appImage) {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, appImage);
  }
  return files;
}
