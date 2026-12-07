import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

export const HOME = os.homedir();

export function expandHome(p: string): string {
  return p.startsWith('~') ? path.join(HOME, p.slice(1)) : p;
}

function exists(p: string): boolean {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

/** Finds all `~/.config/hydralauncher*` profile directories that actually contain a hydra-db. */
export function findHydraProfiles(): string[] {
  const configDir = path.join(HOME, '.config');
  if (!exists(configDir)) return [];
  return fs
    .readdirSync(configDir)
    .filter((name) => name.toLowerCase().startsWith('hydralauncher'))
    .map((name) => path.join(configDir, name))
    .filter((dir) => exists(path.join(dir, 'hydra-db')));
}

export const RECOMP_DATA_DIR = path.join(
  HOME,
  '.local/share/com.recomplauncher.app',
);
export const RECOMP_LIBRARY_JSON = path.join(RECOMP_DATA_DIR, 'library.json');
export const RECOMP_STEAM_LAUNCH_DIR = path.join(
  RECOMP_DATA_DIR,
  'steam-launch',
);
export const RECOMP_CATALOG_JSON = path.join(
  RECOMP_DATA_DIR,
  'cache/pc-catalog.json',
);

const APPIMAGE_SEARCH_DIRS = [
  path.join(HOME, 'Apps'),
  path.join(HOME, 'Applications'),
  '/mnt/games/Aplicativos',
  path.join(HOME, 'Downloads'),
];

/** Best-effort search for an AppImage matching `namePattern` on disk, newest mtime wins. */
export function findAppImage(namePattern: RegExp): string | null {
  let best: { path: string; mtime: number } | null = null;
  for (const dir of APPIMAGE_SEARCH_DIRS) {
    if (!exists(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (namePattern.test(name)) {
        const full = path.join(dir, name);
        const mtime = fs.statSync(full).mtimeMs;
        if (!best || mtime > best.mtime) best = { path: full, mtime };
      }
    }
  }
  return best?.path ?? null;
}

/** Best-effort search for the RecompLauncher AppImage on disk. */
export function findRecompLauncherAppImage(): string | null {
  return findAppImage(/recomplauncher.*\.appimage$/i);
}

/** Best-effort search for the Nexus Launcher AppImage on disk. */
export function findNexusLauncherAppImage(): string | null {
  return findAppImage(/nexus-launcher.*\.appimage$/i);
}

export const NEXUS_DATA_DIR = path.join(HOME, '.config/xodus-nexus');
export const NEXUS_STATE_JSON = path.join(
  NEXUS_DATA_DIR,
  'launcher-state.json',
);
export const NEXUS_LAUNCH_GAME_SCRIPT = path.join(
  NEXUS_DATA_DIR,
  'shortcuts/launch-game',
);

export function findSteamUserDataDirs(): string[] {
  const userdataRoot = path.join(HOME, '.local/share/Steam/userdata');
  if (!exists(userdataRoot)) return [];
  return fs
    .readdirSync(userdataRoot)
    .filter((name) => /^\d+$/.test(name))
    .filter((name) => exists(path.join(userdataRoot, name, 'config')));
}

export function shortcutsVdfPath(steamUserId: string): string {
  return path.join(
    HOME,
    '.local/share/Steam/userdata',
    steamUserId,
    'config/shortcuts.vdf',
  );
}

export function steamGridDir(steamUserId: string): string {
  return path.join(
    HOME,
    '.local/share/Steam/userdata',
    steamUserId,
    'config/grid',
  );
}

export function localConfigVdfPath(steamUserId: string): string {
  return path.join(
    HOME,
    '.local/share/Steam/userdata',
    steamUserId,
    'config/localconfig.vdf',
  );
}

/** Holds collection *definitions* (id/name) — non-Steam game *membership* lives in localconfig.vdf's user-collections key instead. */
export function cloudStorageNamespacePath(steamUserId: string): string {
  return path.join(
    HOME,
    '.local/share/Steam/userdata',
    steamUserId,
    'config/cloudstorage/cloud-storage-namespace-1.json',
  );
}

export function hydraWinePrefixDir(
  hydraProfileDir: string,
  appId: string,
): string {
  return path.join(hydraProfileDir, 'wine-prefixes', appId);
}

/** Finds the umu-run launcher: prefer PATH, fall back to common bundled locations. */
export function findUmuRun(): string | null {
  const pathEnv = process.env.PATH ?? '';
  for (const dir of pathEnv.split(path.delimiter)) {
    const candidate = path.join(dir, 'umu-run');
    if (exists(candidate)) return candidate;
  }
  const fallbacks = [
    path.join(
      HOME,
      '.local/share/Steam/compatibilitytools.d/umu-launcher/umu-run',
    ),
    path.join(HOME, '.local/bin/umu-run'),
  ];
  return fallbacks.find(exists) ?? null;
}

export const GENERATED_SCRIPTS_DIR = path.join(
  HOME,
  '.config/steam-library-sync/launchers',
);

export function ensureGeneratedScriptsDir(): void {
  fs.mkdirSync(GENERATED_SCRIPTS_DIR, { recursive: true });
}
