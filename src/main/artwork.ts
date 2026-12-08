import fs from 'node:fs';
import path from 'node:path';
import type {
  ArtworkPreview,
  ArtworkResult,
  DetectedGame,
  GridOption,
} from '../shared/types';
import { getShortcutAppId } from './steamShortcuts';
import { shortcutIdsFromAppId } from './shortcutId';
import { searchGames, listAssets, downloadToFile } from './steamGridDb';
import { steamGridDir } from './paths';
import { getCached, setCached } from './artworkCache';
import { createLimiter } from './asyncQueue';
import {
  getPendingArtwork,
  setPendingArtwork,
  clearPendingArtwork,
} from './pendingArtwork';

const PORTRAIT_DIMENSIONS = '600x900';
const LANDSCAPE_DIMENSIONS = '460x215,920x430';

const NOT_READY_MESSAGE =
  'A Steam ainda não atribuiu um ID definitivo a este atalho. Abra e feche a Steam uma vez (idealmente jogando o jogo uma vez) e tente de novo.';

const PENDING_MESSAGE =
  'A Steam ainda não atribuiu um ID definitivo a este atalho. Sua escolha foi salva e será aplicada automaticamente da próxima vez que você adicionar ou ressincronizar esse jogo.';

interface OtherAssetSpec {
  kind: 'heroes' | 'logos' | 'icons';
  suffix: string;
}

const OTHER_ASSET_SPECS: OtherAssetSpec[] = [
  { kind: 'heroes', suffix: '_hero' },
  { kind: 'logos', suffix: '_logo' },
  { kind: 'icons', suffix: '_icon' },
];

function extensionFromUrl(url: string): string {
  const match = /\.(png|jpe?g|ico)(?:\?|$)/i.exec(url);
  return match ? `.${match[1].toLowerCase()}` : '.png';
}

/** True if a portrait grid image already sits on disk for this game (manually chosen via the modal, or from a previous auto-fetch) — used to avoid clobbering a user's explicit pick when adding to Steam. */
function hasExistingGridArt(gridDir: string, legacyId: bigint): boolean {
  return ['.png', '.jpg', '.jpeg'].some((ext) =>
    fs.existsSync(path.join(gridDir, `${legacyId}p${ext}`)),
  );
}

/** Path of the already-downloaded icon file for this game, if any — so a skipped re-fetch still reports it for setShortcutIcons to wire up. */
function existingIconPath(
  gridDir: string,
  legacyId: bigint,
): string | undefined {
  return ['.ico', '.png', '.jpg', '.jpeg']
    .map((ext) => path.join(gridDir, `${legacyId}_icon${ext}`))
    .find((p) => fs.existsSync(p));
}

async function searchAndListGrids(
  title: string,
  apiKey: string,
): Promise<{
  sgdbId: number | null;
  matches: Awaited<ReturnType<typeof searchGames>>;
  grids: GridOption[];
}> {
  const matches = await searchGames(title, apiKey);
  if (matches.length === 0) return { sgdbId: null, matches: [], grids: [] };
  const sgdbId = matches[0].id;
  const grids = await listAssets('grids', sgdbId, apiKey, PORTRAIT_DIMENSIONS);
  return {
    sgdbId,
    matches,
    grids: grids.length > 0 ? grids : await listAssets('grids', sgdbId, apiKey),
  };
}

const previewLimiter = createLimiter(2);

/** Looks up (or searches+caches) grid art candidates for a game, by its own title — used to populate thumbnails automatically. */
export async function previewArtwork(
  game: DetectedGame,
  apiKey: string,
): Promise<ArtworkPreview> {
  const cached = getCached(game.title);
  if (cached) {
    return {
      gameId: game.id,
      sgdbId: cached.sgdbId,
      matches: cached.matches,
      grids: cached.grids,
    };
  }
  const result = await previewLimiter(() =>
    searchAndListGrids(game.title, apiKey),
  );
  setCached(game.title, result);
  return { gameId: game.id, ...result };
}

/** Explicit re-search by an arbitrary term (modal "search again" box) — not cached under the game's own title. */
export async function searchArtworkByTerm(
  term: string,
  apiKey: string,
): Promise<Omit<ArtworkPreview, 'gameId'>> {
  return searchAndListGrids(term, apiKey);
}

export async function listGridsForMatch(
  sgdbId: number,
  apiKey: string,
): Promise<GridOption[]> {
  const grids = await listAssets('grids', sgdbId, apiKey, PORTRAIT_DIMENSIONS);
  return grids.length > 0 ? grids : listAssets('grids', sgdbId, apiKey);
}

/**
 * Downloads a specific chosen grid image plus (best-effort) hero/logo/icon for the matched sgdb
 * game, and a landscape grid for Big Picture mode. Uses the appid Steam itself has already
 * assigned (see shortcutId.ts for why we can't reliably compute this ourselves) — if Steam hasn't
 * assigned one yet, the filenames this would need to use aren't known, so the choice is saved as
 * pending instead of being silently lost; fetchArtworkForGame re-applies it once an appid exists.
 */
export async function applyArtwork(
  steamUserId: string,
  game: DetectedGame,
  sgdbId: number,
  gridUrl: string,
  apiKey: string,
): Promise<ArtworkResult> {
  const appId = await getShortcutAppId(steamUserId, game);
  if (appId === null) {
    setPendingArtwork(game.id, { sgdbId, gridUrl });
    return {
      gameId: game.id,
      ok: false,
      pending: true,
      message: PENDING_MESSAGE,
    };
  }
  const { legacyId, bigPictureId } = shortcutIdsFromAppId(appId);
  const gridDir = steamGridDir(steamUserId);
  fs.mkdirSync(gridDir, { recursive: true });

  try {
    await downloadToFile(
      gridUrl,
      path.join(gridDir, `${legacyId}p${extensionFromUrl(gridUrl)}`),
    );
  } catch (err) {
    return {
      gameId: game.id,
      ok: false,
      message: `Falha ao baixar imagem: ${(err as Error).message}`,
    };
  }

  let iconPath: string | undefined;
  for (const spec of OTHER_ASSET_SPECS) {
    try {
      const assets = await listAssets(spec.kind, sgdbId, apiKey);
      const url = assets[0]?.url;
      if (!url) continue;
      const dest = path.join(
        gridDir,
        `${legacyId}${spec.suffix}${extensionFromUrl(url)}`,
      );
      await downloadToFile(url, dest);
      if (spec.kind === 'icons') iconPath = dest;
    } catch {
      // best-effort; the grid image chosen by the user already landed
    }
  }

  try {
    const landscape = await listAssets(
      'grids',
      sgdbId,
      apiKey,
      LANDSCAPE_DIMENSIONS,
    );
    const url = landscape[0]?.url;
    if (url) {
      await downloadToFile(
        url,
        path.join(gridDir, `${bigPictureId}${extensionFromUrl(url)}`),
      );
    }
  } catch {
    // best-effort; Big Picture art is a nice-to-have, not the main library view
  }

  return { gameId: game.id, ok: true, iconPath };
}

/**
 * Auto-fetch everything (grid + hero + logo + icon) right after adding a game, reusing the search
 * already done when its thumbnail was previewed in the list. If the user already picked a specific
 * image via the art modal before adding, that file is already sitting in the grid folder — skip
 * re-fetching so "Adicionar selecionados" doesn't clobber their choice with the default top result.
 * Pass `force: true` (resync) to re-apply anyway — e.g. after a title change or once Steam has
 * finally assigned a stable appid.
 */
export async function fetchArtworkForGame(
  steamUserId: string,
  game: DetectedGame,
  apiKey: string,
  options: { force?: boolean } = {},
): Promise<ArtworkResult> {
  const appId = await getShortcutAppId(steamUserId, game);
  if (appId === null) {
    // Expected right after a fresh add — Steam hasn't opened once to assign an id yet. Not an error.
    return { gameId: game.id, ok: false, message: NOT_READY_MESSAGE };
  }

  // A cover picked via the modal before Steam had assigned an appid takes priority over whatever
  // the auto-search would pick now that one exists — apply and forget it rather than re-searching.
  const pending = getPendingArtwork(game.id);
  if (pending) {
    const result = await applyArtwork(
      steamUserId,
      game,
      pending.sgdbId,
      pending.gridUrl,
      apiKey,
    );
    if (result.ok) clearPendingArtwork(game.id);
    return result;
  }

  const { legacyId } = shortcutIdsFromAppId(appId);
  const gridDir = steamGridDir(steamUserId);
  if (!options.force && hasExistingGridArt(gridDir, legacyId)) {
    return {
      gameId: game.id,
      ok: true,
      iconPath: existingIconPath(gridDir, legacyId),
    };
  }

  const preview = await previewArtwork(game, apiKey);
  if (!preview.sgdbId) {
    return {
      gameId: game.id,
      ok: false,
      message: 'Jogo não encontrado no SteamGridDB.',
    };
  }
  const topGrid = preview.grids[0];
  if (!topGrid) {
    return {
      gameId: game.id,
      ok: false,
      message: 'Nenhuma imagem disponível para este jogo no SteamGridDB.',
    };
  }
  return applyArtwork(steamUserId, game, preview.sgdbId, topGrid.url, apiKey);
}

export async function fetchArtworkForGames(
  steamUserId: string,
  games: DetectedGame[],
  apiKey: string,
  options: { force?: boolean } = {},
): Promise<ArtworkResult[]> {
  const results: ArtworkResult[] = [];
  for (const game of games) {
    results.push(await fetchArtworkForGame(steamUserId, game, apiKey, options));
  }
  return results;
}

/** Deletes every grid/hero/logo/icon/Big Picture file saved for this game's shortcut ids — used when removing it from Steam. */
export async function removeArtworkForGame(
  steamUserId: string,
  game: DetectedGame,
): Promise<void> {
  clearPendingArtwork(game.id);
  const appId = await getShortcutAppId(steamUserId, game);
  if (appId === null) return;
  const { legacyId, bigPictureId } = shortcutIdsFromAppId(appId);
  const prefixes = [legacyId.toString(), bigPictureId.toString()];
  const gridDir = steamGridDir(steamUserId);
  if (!fs.existsSync(gridDir)) return;
  for (const file of fs.readdirSync(gridDir)) {
    if (!prefixes.some((prefix) => file.startsWith(prefix))) continue;
    try {
      fs.unlinkSync(path.join(gridDir, file));
    } catch {
      // best-effort cleanup
    }
  }
}

export async function removeArtworkForGames(
  steamUserId: string,
  games: DetectedGame[],
): Promise<void> {
  for (const game of games) await removeArtworkForGame(steamUserId, game);
}
