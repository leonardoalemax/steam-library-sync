import fs from 'node:fs';
import path from 'node:path';
import { HOME } from './paths';
import type { GridOption, SgdbMatch } from '../shared/types';

const CACHE_FILE = path.join(
  HOME,
  '.config/steam-library-sync/artwork-cache.json',
);
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days — covers box art, rarely changes

export interface CacheEntry {
  sgdbId: number | null;
  matches: SgdbMatch[];
  grids: GridOption[];
  cachedAt: number;
}

let cache: Record<string, CacheEntry> | null = null;

function load(): Record<string, CacheEntry> {
  if (cache) return cache;
  if (fs.existsSync(CACHE_FILE)) {
    try {
      cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    } catch {
      cache = {};
    }
  } else {
    cache = {};
  }
  return cache!;
}

function persist(): void {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

function normalizeKey(title: string): string {
  return title.trim().toLowerCase();
}

export function getCached(title: string): CacheEntry | null {
  const entry = load()[normalizeKey(title)];
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL_MS) return null;
  return entry;
}

export function setCached(
  title: string,
  entry: Omit<CacheEntry, 'cachedAt'>,
): void {
  const data = load();
  data[normalizeKey(title)] = { ...entry, cachedAt: Date.now() };
  persist();
}
