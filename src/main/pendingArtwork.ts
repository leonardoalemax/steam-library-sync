import fs from 'node:fs';
import path from 'node:path';
import { HOME } from './paths';

const PENDING_FILE = path.join(
  HOME,
  '.config/steam-library-sync/pending-artwork.json',
);

export interface PendingSelection {
  sgdbId: number;
  gridUrl: string;
}

let store: Record<string, PendingSelection> | null = null;

function load(): Record<string, PendingSelection> {
  if (store) return store;
  if (fs.existsSync(PENDING_FILE)) {
    try {
      store = JSON.parse(fs.readFileSync(PENDING_FILE, 'utf8'));
    } catch {
      store = {};
    }
  } else {
    store = {};
  }
  return store!;
}

function persist(): void {
  fs.mkdirSync(path.dirname(PENDING_FILE), { recursive: true });
  fs.writeFileSync(PENDING_FILE, JSON.stringify(store, null, 2));
}

/**
 * Remembers a cover the user explicitly picked for a game before Steam had assigned it a stable
 * appid (grid/hero/logo/icon filenames are keyed by that appid, so we can't apply it yet) — so it
 * can be applied automatically the next time this game is added/resynced, instead of silently
 * losing the user's choice and falling back to whatever the auto-search would have picked.
 */
export function setPendingArtwork(
  gameId: string,
  selection: PendingSelection,
): void {
  const data = load();
  data[gameId] = selection;
  persist();
}

export function getPendingArtwork(gameId: string): PendingSelection | null {
  return load()[gameId] ?? null;
}

export function clearPendingArtwork(gameId: string): void {
  const data = load();
  if (gameId in data) {
    delete data[gameId];
    persist();
  }
}
