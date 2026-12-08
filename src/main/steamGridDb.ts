import fs from 'node:fs';
import type { GridOption, SgdbMatch } from '../shared/types';

const API_BASE = 'https://www.steamgriddb.com/api/v2';

interface AssetEntry {
  id: number;
  url: string;
  thumb: string;
  width: number;
  height: number;
  style: string;
}

async function apiGet<T>(path: string, apiKey: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    throw new Error(`SteamGridDB respondeu ${res.status} em ${path}`);
  }
  return (await res.json()) as T;
}

export async function searchGames(
  term: string,
  apiKey: string,
): Promise<SgdbMatch[]> {
  const data = await apiGet<{ success: boolean; data?: SgdbMatch[] }>(
    `/search/autocomplete/${encodeURIComponent(term)}`,
    apiKey,
  );
  if (!data.success || !data.data) return [];
  return data.data.map((m) => ({ id: m.id, name: m.name }));
}

export type AssetKind = 'grids' | 'heroes' | 'logos' | 'icons';

export async function listAssets(
  kind: AssetKind,
  gameId: number,
  apiKey: string,
  dimensions?: string,
): Promise<GridOption[]> {
  // The /icons endpoint only ever serves png or ico — asking it for jpeg too makes the whole
  // request fail with "Invalid mime type" (confirmed by hand against the real API), which is why
  // icons silently never downloaded even after excluding the jpeg-vs-ico mismatch below.
  const mimes =
    kind === 'icons'
      ? 'image/png,image/vnd.microsoft.icon'
      : 'image/png,image/jpeg';
  const query = new URLSearchParams({ mimes });
  if (dimensions) query.set('dimensions', dimensions);
  const data = await apiGet<{ success: boolean; data?: AssetEntry[] }>(
    `/${kind}/game/${gameId}?${query.toString()}`,
    apiKey,
  );
  if (!data.success || !data.data) return [];
  return data.data.map((a) => ({
    id: a.id,
    url: a.url,
    thumb: a.thumb,
    width: a.width,
    height: a.height,
    style: a.style,
  }));
}

export async function downloadToFile(
  url: string,
  destPath: string,
): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar ${url} (${res.status})`);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buffer);
}
