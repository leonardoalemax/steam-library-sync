import fs from 'node:fs';
import path from 'node:path';
// steam-shortcut-editor ships no type declarations; see steam-shortcut-editor.d.ts for the ambient types.
import {
  parseFile as parseVdfFile,
  writeFile as writeVdfFile,
} from 'steam-shortcut-editor';
import type { DetectedGame } from '../shared/types';
import { shortcutsVdfPath, findSteamUserDataDirs } from './paths';
import { computeAppId } from './shortcutId';

export interface SteamShortcut {
  AppName?: string;
  appname?: string;
  Exe?: string;
  exe?: string;
  StartDir?: string;
  startdir?: string;
  LaunchOptions?: string;
  launchoptions?: string;
  icon?: string;
  IsHidden?: boolean;
  AllowDesktopConfig?: boolean;
  OpenVR?: boolean;
  tags?: string[];
  [key: string]: unknown;
}

interface ResolvedLaunch {
  exePath: string;
  startDir: string;
  launchOptions: string;
}

/**
 * Some sources (Nexus Launcher) share a single parameterized wrapper script across every game,
 * telling them apart only via LaunchOptions — so the dedupe key below must include that, not just
 * the exe path, or every game from that source would look like a duplicate of the first one added.
 */
export function resolveLaunch(game: DetectedGame): ResolvedLaunch {
  if (game.launch.kind === 'script') {
    const args = game.launch.args ?? [];
    return {
      exePath: game.launch.scriptPath,
      startDir: path.dirname(game.launch.scriptPath),
      launchOptions: args.map((a) => `"${a}"`).join(' '),
    };
  }
  return {
    exePath: game.launch.exePath,
    startDir: game.launch.startDir,
    launchOptions: '',
  };
}

const PARSE_OPTIONS = { autoConvertArrays: true, autoConvertBooleans: true };

function parseFile(filePath: string): Promise<{ shortcuts: SteamShortcut[] }> {
  return new Promise((resolve, reject) => {
    parseVdfFile(filePath, PARSE_OPTIONS, (err, obj) => {
      if (err) return reject(err);
      resolve({
        shortcuts: (obj?.shortcuts as SteamShortcut[] | undefined) ?? [],
      });
    });
  });
}

function writeFile(
  filePath: string,
  data: { shortcuts: SteamShortcut[] },
): Promise<void> {
  return new Promise((resolve, reject) => {
    writeVdfFile(filePath, data, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

export function listSteamUserIds(): string[] {
  return findSteamUserDataDirs();
}

export function pickDefaultSteamUserId(): string | null {
  const ids = listSteamUserIds();
  if (ids.length === 0) return null;
  const withMtime = ids.map((id) => {
    const p = shortcutsVdfPath(id);
    const mtime = fs.existsSync(p) ? fs.statSync(p).mtimeMs : 0;
    return { id, mtime };
  });
  withMtime.sort((a, b) => b.mtime - a.mtime);
  return withMtime[0].id;
}

export async function readShortcuts(
  steamUserId: string,
): Promise<SteamShortcut[]> {
  const filePath = shortcutsVdfPath(steamUserId);
  if (!fs.existsSync(filePath)) return [];
  const { shortcuts } = await parseFile(filePath);
  return shortcuts;
}

function stripQuotes(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/^"|"$/g, '');
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

function launchKey(exePath: string, launchOptions: string): string {
  return `${path.resolve(exePath)}|${launchOptions}`;
}

/** Marks each detected game as already-present if an existing shortcut runs the same exe+args, or has the same name. */
export function markAlreadyInSteam(
  games: DetectedGame[],
  existing: SteamShortcut[],
): void {
  const existingKeys = new Set(
    existing.map((s) =>
      launchKey(
        stripQuotes(s.Exe ?? s.exe),
        stripQuotes(s.LaunchOptions ?? s.launchoptions),
      ),
    ),
  );
  const existingTitles = new Map(
    existing.map((s) => [
      normalizeTitle(String(s.AppName ?? s.appname ?? '')),
      String(s.AppName ?? s.appname ?? ''),
    ]),
  );

  for (const game of games) {
    const { exePath, launchOptions } = resolveLaunch(game);
    if (existingKeys.has(launchKey(exePath, launchOptions))) {
      game.alreadyInSteam = true;
      continue;
    }
    const titleMatch = existingTitles.get(normalizeTitle(game.title));
    if (titleMatch) {
      game.alreadyInSteam = true;
      game.matchedExistingAppName = titleMatch;
    }
  }
}

/**
 * Finds the index of the shortcut `game` itself owns — exe+launchOptions only, deliberately NOT
 * falling back to a title match like markAlreadyInSteam does. Two different sources can legitimately
 * produce the same commercial title (e.g. a RecompLauncher PC port and a Hydra console ROM of the
 * same game) — matching by title here would silently attribute one game's identity (appid, art,
 * Collections membership) to the other's unrelated shortcut. markAlreadyInSteam's looser title match
 * is fine for the scan-UI's "don't suggest re-adding this" badge; every write path needs certainty.
 */
function findExistingShortcutIndex(
  existing: SteamShortcut[],
  game: DetectedGame,
): number {
  const { exePath, launchOptions } = resolveLaunch(game);
  const key = launchKey(exePath, launchOptions);
  return existing.findIndex(
    (s) =>
      launchKey(
        stripQuotes(s.Exe ?? s.exe),
        stripQuotes(s.LaunchOptions ?? s.launchoptions),
      ) === key,
  );
}

/**
 * Reads the `appid` Steam itself already computed and persisted for an already-added shortcut
 * (converted to its unsigned 32-bit form). Steam assigns this once, the first time it loads a
 * shortcut with no appid field, and appears to preserve it afterwards rather than recomputing it —
 * so it can't be reliably re-derived from exe+name ourselves. Needed for Collections membership,
 * which references non-Steam games by this same id. Returns null if the shortcut (or its appid)
 * isn't there yet — e.g. a game just added that Steam hasn't started once since.
 */
export async function getShortcutAppId(
  steamUserId: string,
  game: DetectedGame,
): Promise<number | null> {
  const existing = await readShortcuts(steamUserId);
  const idx = findExistingShortcutIndex(existing, game);
  if (idx === -1) return null;
  const raw = existing[idx].appid;
  if (typeof raw !== 'number') return null;
  return raw >>> 0;
}

export function backupShortcuts(steamUserId: string): string {
  const filePath = shortcutsVdfPath(steamUserId);
  const backupPath = `${filePath}.bak-${Date.now()}`;
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, backupPath);
  }
  return backupPath;
}

export async function addGamesToSteam(
  steamUserId: string,
  games: DetectedGame[],
): Promise<{ added: number; backupPath: string }> {
  const filePath = shortcutsVdfPath(steamUserId);
  const backupPath = backupShortcuts(steamUserId);

  const existing = await readShortcuts(steamUserId);

  let added = 0;
  for (const game of games) {
    const { exePath, startDir, launchOptions } = resolveLaunch(game);
    // Steam's `icon` field wants a local file path; Hydra/Recomp coverUrl values are remote URLs
    // and can't be used directly here, only Nexus's (a local extracted .png) qualifies.
    const icon =
      game.coverUrl && path.isAbsolute(game.coverUrl) ? game.coverUrl : '';
    const quotedExe = `"${exePath}"`;

    existing.push({
      AppName: game.title,
      exe: quotedExe,
      StartDir: `"${startDir}"`,
      LaunchOptions: launchOptions,
      icon,
      IsHidden: false,
      AllowDesktopConfig: true,
      OpenVR: false,
      tags: [],
      // Set our own id up front (Steam's own formula) instead of leaving it 0 — Steam only
      // invents/re-invents a random one for shortcuts it finds already at 0. See shortcutId.ts.
      appid: computeAppId(quotedExe, game.title),
    });
    added += 1;
  }

  await writeFile(filePath, { shortcuts: existing });
  return { added, backupPath };
}

/** Updates the Exe/StartDir/LaunchOptions/AppName/icon of already-added shortcuts to match the current scan (e.g. after a launch-script or title fix), leaving user-set fields like tags/IsHidden alone. */
export async function updateGamesInSteam(
  steamUserId: string,
  games: DetectedGame[],
): Promise<{ updated: number; backupPath: string }> {
  const filePath = shortcutsVdfPath(steamUserId);
  const backupPath = backupShortcuts(steamUserId);
  const existing = await readShortcuts(steamUserId);

  let updated = 0;
  for (const game of games) {
    const idx = findExistingShortcutIndex(existing, game);
    if (idx === -1) continue;
    const { exePath, startDir, launchOptions } = resolveLaunch(game);
    const icon =
      game.coverUrl && path.isAbsolute(game.coverUrl)
        ? game.coverUrl
        : existing[idx].icon;
    const quotedExe = `"${exePath}"`;
    // Never recompute an id that's already set (0 is the only case Steam itself ever replaces) —
    // doing so on a title/exe change would silently orphan already-downloaded art and Collections
    // membership. Only self-heals shortcuts added before this field existed at all.
    const appid =
      typeof existing[idx].appid === 'number' && existing[idx].appid !== 0
        ? existing[idx].appid
        : computeAppId(quotedExe, game.title);
    existing[idx] = {
      ...existing[idx],
      AppName: game.title,
      exe: quotedExe,
      StartDir: `"${startDir}"`,
      LaunchOptions: launchOptions,
      icon,
      appid,
    };
    updated += 1;
  }

  await writeFile(filePath, { shortcuts: existing });
  return { updated, backupPath };
}

/**
 * Sets the shortcut's own "icon" field to a local downloaded file — this is what Steam's non-Steam
 * games list (sidebar) actually renders next to the name; it's unrelated to the grid-system
 * `_icon.ext` file used by the modern library view, which only needs to exist on disk with the
 * right filename. Without this, the list icon stays blank even though that icon art was downloaded.
 */
export async function setShortcutIcons(
  steamUserId: string,
  updates: { game: DetectedGame; iconPath: string }[],
): Promise<void> {
  if (updates.length === 0) return;
  const filePath = shortcutsVdfPath(steamUserId);
  const existing = await readShortcuts(steamUserId);

  let changed = false;
  for (const { game, iconPath } of updates) {
    const idx = findExistingShortcutIndex(existing, game);
    if (idx === -1 || existing[idx].icon === iconPath) continue;
    existing[idx] = { ...existing[idx], icon: iconPath };
    changed = true;
  }
  if (!changed) return;

  backupShortcuts(steamUserId);
  await writeFile(filePath, { shortcuts: existing });
}

/** Removes already-added shortcuts matching `games` from shortcuts.vdf. */
export async function removeGamesFromSteam(
  steamUserId: string,
  games: DetectedGame[],
): Promise<{ removed: number; backupPath: string }> {
  const filePath = shortcutsVdfPath(steamUserId);
  const backupPath = backupShortcuts(steamUserId);
  const existing = await readShortcuts(steamUserId);

  const toRemove = new Set<number>();
  for (const game of games) {
    const idx = findExistingShortcutIndex(existing, game);
    if (idx !== -1) toRemove.add(idx);
  }

  const remaining = existing.filter((_, i) => !toRemove.has(i));
  await writeFile(filePath, { shortcuts: remaining });
  return { removed: toRemove.size, backupPath };
}
