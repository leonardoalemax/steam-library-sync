import { ipcMain, shell } from 'electron';
import type {
  AppSettings,
  ArtworkPreview,
  ArtworkResult,
  DetectedGame,
  GridOption,
  ScanResult,
  ScanWarning,
} from '../shared/types';
import { getSettings, updateSettings } from './settingsStore';
import { setAutostartEnabled } from './autostart';
import { scanRecompGames } from './sources/recomp';
import { scanHydraGames } from './sources/hydra';
import { scanNexusGames } from './sources/nexus';
import {
  readShortcuts,
  markAlreadyInSteam,
  addGamesToSteam,
  updateGamesInSteam,
  removeGamesFromSteam,
  listSteamUserIds,
} from './steamShortcuts';
import {
  fetchArtworkForGames,
  previewArtwork,
  searchArtworkByTerm,
  listGridsForMatch,
  applyArtwork,
  removeArtworkForGames,
} from './artwork';
import { syncLauncherCollections, isSteamRunning } from './steamCollections';

let lastScan: Map<string, DetectedGame> = new Map();

async function runScan(): Promise<ScanResult> {
  const settings = getSettings();
  const warnings: ScanWarning[] = [];
  const games: DetectedGame[] = [];

  if (settings.enableRecompSync) {
    const result = scanRecompGames();
    games.push(...result.games);
    warnings.push(...result.warnings);
  }

  if (settings.enableHydraPcSync || settings.enableHydraConsoleSync) {
    const result = await scanHydraGames({
      includePc: settings.enableHydraPcSync,
      includeConsole: settings.enableHydraConsoleSync,
    });
    games.push(...result.games);
    warnings.push(...result.warnings);
  }

  if (settings.enableNexusSync) {
    const result = scanNexusGames();
    games.push(...result.games);
    warnings.push(...result.warnings);
  }

  const steamUserId = settings.steamUserId;
  if (steamUserId) {
    const existing = await readShortcuts(steamUserId);
    markAlreadyInSteam(games, existing);
  } else {
    warnings.push({
      source: 'steam',
      message:
        'Nenhuma conta Steam encontrada em ~/.local/share/Steam/userdata.',
    });
  }

  lastScan = new Map(games.map((g) => [g.id, g]));

  const bySource = games.reduce<Record<string, number>>((acc, g) => {
    acc[g.source] = (acc[g.source] ?? 0) + 1;
    return acc;
  }, {});
  console.log(
    `[scan] ${games.length} jogo(s) encontrado(s) ${JSON.stringify(bySource)}, ${warnings.length} aviso(s)`,
  );
  for (const w of warnings)
    console.log(`[scan:warning:${w.source}] ${w.message}`);

  return {
    games,
    warnings,
    steamUserId,
    steamUserOptions: listSteamUserIds(),
  };
}

export function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', (): AppSettings => getSettings());

  ipcMain.handle(
    'settings:set',
    (_event, partial: Partial<AppSettings>): AppSettings => {
      if (typeof partial.startWithSystem === 'boolean') {
        setAutostartEnabled(partial.startWithSystem);
      }
      return updateSettings(partial);
    },
  );

  ipcMain.handle('scan', (): Promise<ScanResult> => runScan());

  ipcMain.handle('addGames', async (_event, gameIds: string[]) => {
    const settings = getSettings();
    if (!settings.steamUserId) {
      throw new Error('Nenhuma conta Steam selecionada.');
    }
    const games = gameIds
      .map((id) => lastScan.get(id))
      .filter((g): g is DetectedGame => Boolean(g));
    const { added, backupPath } = await addGamesToSteam(
      settings.steamUserId,
      games,
    );

    let artwork: ArtworkResult[] = [];
    if (settings.steamGridDbApiKey) {
      artwork = await fetchArtworkForGames(
        settings.steamUserId,
        games,
        settings.steamGridDbApiKey,
      );
    }
    return { added, backupPath, artwork };
  });

  ipcMain.handle('resyncGames', async (_event, gameIds: string[]) => {
    const settings = getSettings();
    if (!settings.steamUserId) {
      throw new Error('Nenhuma conta Steam selecionada.');
    }
    const games = gameIds
      .map((id) => lastScan.get(id))
      .filter((g): g is DetectedGame => Boolean(g));
    const { updated, backupPath } = await updateGamesInSteam(
      settings.steamUserId,
      games,
    );

    let artwork: ArtworkResult[] = [];
    if (settings.steamGridDbApiKey) {
      artwork = await fetchArtworkForGames(
        settings.steamUserId,
        games,
        settings.steamGridDbApiKey,
        {
          force: true,
        },
      );
    }
    return { updated, backupPath, artwork };
  });

  ipcMain.handle('removeGames', async (_event, gameIds: string[]) => {
    const settings = getSettings();
    if (!settings.steamUserId) {
      throw new Error('Nenhuma conta Steam selecionada.');
    }
    const games = gameIds
      .map((id) => lastScan.get(id))
      .filter((g): g is DetectedGame => Boolean(g));
    await removeArtworkForGames(settings.steamUserId, games);
    return removeGamesFromSteam(settings.steamUserId, games);
  });

  ipcMain.handle(
    'previewArtwork',
    async (_event, gameId: string): Promise<ArtworkPreview> => {
      const settings = getSettings();
      if (!settings.steamGridDbApiKey)
        throw new Error('Configure sua chave de API do SteamGridDB primeiro.');
      const game = lastScan.get(gameId);
      if (!game) throw new Error('Jogo não encontrado na última busca.');
      return previewArtwork(game, settings.steamGridDbApiKey);
    },
  );

  ipcMain.handle(
    'searchArtwork',
    async (_event, term: string): Promise<ArtworkPreview> => {
      const settings = getSettings();
      if (!settings.steamGridDbApiKey)
        throw new Error('Configure sua chave de API do SteamGridDB primeiro.');
      const result = await searchArtworkByTerm(
        term,
        settings.steamGridDbApiKey,
      );
      return { gameId: '', ...result };
    },
  );

  ipcMain.handle(
    'listGridsForMatch',
    async (_event, _gameId: string, sgdbId: number): Promise<GridOption[]> => {
      const settings = getSettings();
      if (!settings.steamGridDbApiKey)
        throw new Error('Configure sua chave de API do SteamGridDB primeiro.');
      return listGridsForMatch(sgdbId, settings.steamGridDbApiKey);
    },
  );

  ipcMain.handle(
    'applyArtwork',
    async (
      _event,
      gameId: string,
      sgdbId: number,
      gridUrl: string,
    ): Promise<ArtworkResult> => {
      const settings = getSettings();
      if (!settings.steamUserId)
        throw new Error('Nenhuma conta Steam selecionada.');
      if (!settings.steamGridDbApiKey)
        throw new Error('Configure sua chave de API do SteamGridDB primeiro.');
      const game = lastScan.get(gameId);
      if (!game) throw new Error('Jogo não encontrado na última busca.');
      return applyArtwork(
        settings.steamUserId,
        game,
        sgdbId,
        gridUrl,
        settings.steamGridDbApiKey,
      );
    },
  );

  ipcMain.handle('isSteamRunning', (): boolean => isSteamRunning());

  ipcMain.handle('syncCollections', async () => {
    const settings = getSettings();
    if (!settings.steamUserId) {
      throw new Error('Nenhuma conta Steam selecionada.');
    }
    if (isSteamRunning()) {
      throw new Error(
        'Feche a Steam completamente antes de sincronizar as collections (bandeja → Sair).',
      );
    }
    return syncLauncherCollections(settings.steamUserId, [
      ...lastScan.values(),
    ]);
  });

  ipcMain.handle('openExternal', async (_event, url: string) => {
    await shell.openExternal(url);
  });
}
