import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { cloudStorageNamespacePath, localConfigVdfPath } from './paths';
import { getShortcutAppId } from './steamShortcuts';
import { shortPlatformName } from '../shared/platformNames';
import type { DetectedGame, GameSource } from '../shared/types';

export const COLLECTION_NAME_BY_SOURCE: Record<GameSource, string> = {
  recomp: 'RecompLauncher',
  'hydra-pc': 'Hydra Launcher — PC',
  'hydra-console': 'Retro', // fallback only — console games normally get their own per-platform collection below
  nexus: 'Nexus Launcher',
};

/**
 * Hydra's "Retro" (console/emulated) games get one collection per platform instead of a single
 * lumped "Retro" collection, e.g. "Hydra Launcher - PSP", "Hydra Launcher - PS2" — much easier to
 * browse than one bucket mixing every emulated system together.
 */
function collectionGroupFor(game: DetectedGame): { key: string; name: string } {
  if (game.source === 'hydra-console' && game.platform) {
    const platform = shortPlatformName(game.platform);
    return {
      key: `hydra-console:${platform}`,
      name: `Hydra Launcher - ${platform}`,
    };
  }
  return { key: game.source, name: COLLECTION_NAME_BY_SOURCE[game.source] };
}

interface CloudStorageEntryValue {
  key: string;
  timestamp: number;
  value?: string;
  is_deleted?: boolean;
  version: string;
  conflictResolutionMethod?: string;
  strMethodId?: string;
}

type CloudStorageNamespace = [string, CloudStorageEntryValue][];

interface CollectionValue {
  id: string;
  name: string;
  added: number[];
  removed: number[];
}

function backupFile(filePath: string): string {
  const backupPath = `${filePath}.bak-${Date.now()}`;
  if (fs.existsSync(filePath)) fs.copyFileSync(filePath, backupPath);
  return backupPath;
}

function loadNamespace(steamUserId: string): CloudStorageNamespace {
  const filePath = cloudStorageNamespacePath(steamUserId);
  if (!fs.existsSync(filePath)) return [];
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function saveNamespace(
  steamUserId: string,
  data: CloudStorageNamespace,
): string {
  const filePath = cloudStorageNamespacePath(steamUserId);
  const backupPath = backupFile(filePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  // Steam writes this file as single-line compact JSON; match that so a diff only shows our change.
  fs.writeFileSync(filePath, JSON.stringify(data));
  return backupPath;
}

function nextVersion(data: CloudStorageNamespace): string {
  let max = 0;
  for (const [, entry] of data) {
    const n = Number.parseInt(entry.version, 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return String(max + 1);
}

function randomCollectionId(): string {
  // Matches Steam's own "uc-" + 12 URL-safe characters format.
  return `uc-${crypto.randomBytes(9).toString('base64url').slice(0, 12)}`;
}

/** Finds a non-deleted collection by name, or creates one. Returns its internal id (e.g. "uc-xxxxxxxx"). */
export function ensureCollection(
  steamUserId: string,
  name: string,
): { id: string; created: boolean } {
  const data = loadNamespace(steamUserId);

  for (const [key, entry] of data) {
    if (
      !key.startsWith('user-collections.') ||
      entry.is_deleted ||
      !entry.value
    )
      continue;
    try {
      const parsed: CollectionValue = JSON.parse(entry.value);
      if (parsed.name === name) return { id: parsed.id, created: false };
    } catch {
      // ignore malformed entries
    }
  }

  const id = randomCollectionId();
  const value: CollectionValue = { id, name, added: [], removed: [] };
  data.push([
    `user-collections.${id}`,
    {
      key: `user-collections.${id}`,
      timestamp: Math.floor(Date.now() / 1000),
      value: JSON.stringify(value),
      version: nextVersion(data),
      conflictResolutionMethod: 'custom',
      strMethodId: 'union-collections',
    },
  ]);
  saveNamespace(steamUserId, data);
  return { id, created: true };
}

/**
 * Non-Steam game membership isn't synced via the cloud-storage namespace (those appids are local,
 * machine-specific CRCs, meaningless on another device) — it lives in localconfig.vdf's
 * "user-collections" key instead, a JSON object keyed by collection id. This edits only that one
 * value via a targeted regex rather than a full VDF round-trip, so the thousands of unrelated
 * settings in this file (controller bindings, cloud sync state, etc.) are left byte-for-byte alone.
 */
function updateUserCollectionsStore(
  steamUserId: string,
  mutate: (store: Record<string, CollectionValue>) => void,
): string {
  const filePath = localConfigVdfPath(steamUserId);
  const backupPath = backupFile(filePath);
  const raw = fs.readFileSync(filePath, 'utf8');

  const pattern = /"user-collections"(\s*)"((?:[^"\\]|\\.)*)"/;
  const match = pattern.exec(raw);
  if (!match) {
    throw new Error(
      'Chave "user-collections" não encontrada em localconfig.vdf.',
    );
  }

  const unescaped = match[2].replace(/\\(.)/g, '$1');
  const store: Record<string, CollectionValue> = unescaped
    ? JSON.parse(unescaped)
    : {};

  mutate(store);

  const newJson = JSON.stringify(store);
  const escaped = newJson.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const updatedRaw =
    raw.slice(0, match.index) +
    `"user-collections"${match[1]}"${escaped}"` +
    raw.slice(match.index + match[0].length);

  fs.writeFileSync(filePath, updatedRaw);
  return backupPath;
}

export function addMembersToCollection(
  steamUserId: string,
  collectionId: string,
  appIds: number[],
): string {
  return updateUserCollectionsStore(steamUserId, (store) => {
    const current = store[collectionId] ?? {
      id: collectionId,
      name: '',
      added: [],
      removed: [],
    };
    const added = new Set(current.added);
    for (const id of appIds) added.add(id);
    store[collectionId] = { ...current, added: [...added] };
  });
}

/** Removes appids mistakenly attributed to a collection — e.g. a title collision with an unrelated game from a different source. */
export function removeMembersFromCollection(
  steamUserId: string,
  collectionId: string,
  appIds: number[],
): string {
  return updateUserCollectionsStore(steamUserId, (store) => {
    const current = store[collectionId];
    if (!current) return;
    const toRemove = new Set(appIds);
    store[collectionId] = {
      ...current,
      added: current.added.filter((id) => !toRemove.has(id)),
    };
  });
}

export interface CollectionSyncOutcome {
  source: GameSource;
  name: string;
  added: number;
  skipped: number;
}

export interface CollectionSyncResult {
  collections: CollectionSyncOutcome[];
  warnings: string[];
}

/** Creates/reuses one collection per source (console games: per source+platform) and adds every already-added game from it as a member. */
export async function syncLauncherCollections(
  steamUserId: string,
  games: DetectedGame[],
): Promise<CollectionSyncResult> {
  const groups = new Map<
    string,
    { source: GameSource; name: string; games: DetectedGame[] }
  >();
  for (const game of games) {
    if (!game.alreadyInSteam) continue; // only games Steam already knows about can join a collection
    const { key, name } = collectionGroupFor(game);
    const group = groups.get(key) ?? { source: game.source, name, games: [] };
    group.games.push(game);
    groups.set(key, group);
  }

  const collections: CollectionSyncOutcome[] = [];
  const warnings: string[] = [];

  for (const { source, name, games: groupGames } of groups.values()) {
    const { id } = ensureCollection(steamUserId, name);

    const appIds: number[] = [];
    for (const game of groupGames) {
      const appId = await getShortcutAppId(steamUserId, game);
      if (appId === null) {
        warnings.push(
          `"${game.title}": a Steam ainda não gerou um ID pra esse atalho — abra e feche a Steam uma vez, depois tente de novo.`,
        );
        continue;
      }
      appIds.push(appId);
    }

    if (appIds.length > 0) addMembersToCollection(steamUserId, id, appIds);
    collections.push({
      source,
      name,
      added: appIds.length,
      skipped: groupGames.length - appIds.length,
    });
  }

  return { collections, warnings };
}
