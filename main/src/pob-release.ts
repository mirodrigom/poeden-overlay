import path from "path";

/** What to download of PoB Redux, without dependencies so it can be tested. */

export interface PobInstaller {
  version: string;
  name: string;
  url: string;
  size: number;
  sha256: string;
}

export const POB_REPO = "pobredux/pob-redux";
const DOWNLOADS = `https://github.com/${POB_REPO}/releases/download/`;
const MAX_SIZE = 500 * 1024 * 1024;

/**
 * On macOS the system blocks the first start, and the player has to follow
 * the steps of its page.
 */
const FILES: Record<string, RegExp | undefined> = {
  "win32-x64": /^PoB\.Redux_[\d.]+_x64-setup\.exe$/,
  "linux-x64": /^PoB\.Redux_[\d.]+_amd64\.AppImage$/,
  "linux-arm64": /^PoB\.Redux_[\d.]+_aarch64\.AppImage$/,
};

export function canInstallPob(platform: string, arch: string): boolean {
  return FILES[`${platform}-${arch}`] !== undefined;
}

interface Release {
  tag_name?: string;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
    size?: number;
    digest?: string | null;
  }>;
}

/** The file of a release for this system, or `null` if it cannot be checked */
export function pickInstaller(
  release: Release,
  platform: string,
  arch: string,
): PobInstaller | null {
  const pattern = FILES[`${platform}-${arch}`];
  const asset = release.assets?.find(({ name }) => pattern?.test(name ?? ""));
  const [, sha256] = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? "") ?? [];
  const { name, browser_download_url: url, size } = asset ?? {};
  if (!name || !size || size > MAX_SIZE || !sha256) return null;
  if (!url?.startsWith(DOWNLOADS)) return null;
  return {
    version: (release.tag_name ?? "").replace(/^v/, ""),
    name,
    url,
    size,
    sha256,
  };
}

/**
 * The environment for another program. Inside an AppImage, ours points to our
 * own libraries, which are not the ones that it needs.
 */
export function cleanEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const { APPDIR: appDir, APPIMAGE, ARGV0, OWD, ...rest } = env;
  if (!appDir) return rest;
  const isOurs = (dir: string) =>
    dir === appDir || dir.startsWith(`${appDir}/`);
  return Object.fromEntries(
    Object.entries(rest).flatMap(([name, value]) => {
      if (!value?.includes(appDir)) return [[name, value]];
      const dirs = value.split(path.delimiter).filter((dir) => !isOurs(dir));
      return dirs.length ? [[name, dirs.join(path.delimiter)]] : [];
    }),
  );
}

/** The port in `/open?port=7315`, or `null` if it is not one */
export function portOf(url: string): number | null {
  const value = new URL(url, "http://localhost").searchParams.get("port");
  const port = /^\d{4,5}$/.test(value ?? "") ? Number(value) : 0;
  return port >= 1024 && port <= 65535 ? port : null;
}

/**
 * PoB Redux starts with its connection for other programs open, also if it is
 * off in its settings. It only listens on this computer, and asks for a key.
 */
export function withConnection(
  env: NodeJS.ProcessEnv,
  port: number | null,
): NodeJS.ProcessEnv {
  return port ? { ...env, POB_REDUX_MCP: String(port) } : env;
}

/** The folder in the answer of `reg query … /v InstallLocation` */
export function installLocation(output: string): string | null {
  const [, value] = /InstallLocation\s+REG_SZ\s+(.+)/.exec(output) ?? [];
  return value?.trim().replace(/^"|"$/g, "") || null;
}
