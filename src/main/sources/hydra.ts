import fs from 'node:fs';
import path from 'node:path';
import { loadClassicLevel } from '../classicLevelLoader';
import type { DetectedGame, ScanWarning } from '../../shared/types';
import {
  findHydraProfiles,
  hydraWinePrefixDir,
  GENERATED_SCRIPTS_DIR,
  ensureGeneratedScriptsDir,
} from '../paths';
import {
  resolveEmulatorLaunch,
  type EmulatorRecord,
  type RetroArchConfig,
} from './hydraEmulators';
import { writeHydraPcScript, writeHydraConsoleScript } from '../launchScripts';

interface HydraGameRecord {
  title: string;
  objectId: string;
  shop: string;
  isDeleted: boolean;
  executablePath: string | null;
  platform?: string;
  selectedDiscPath?: string;
  discs?: { path: string }[];
  iconUrl?: string | null;
  libraryHeroImageUrl?: string | null;
}

interface ResolvedPcGame {
  key: string;
  title: string;
  coverUrl: string | null;
  exePath: string;
  appId: string;
  profileDir: string;
  hasWinePrefix: boolean;
}

interface ResolvedConsoleGame {
  key: string;
  title: string;
  coverUrl: string | null;
  platform: string;
  romPath: string;
}

async function readProfile(profileDir: string) {
  const dbPath = path.join(profileDir, 'hydra-db');
  const ClassicLevel = loadClassicLevel();
  const db = new ClassicLevel<string, string>(dbPath, {
    valueEncoding: 'utf8',
    createIfMissing: false,
  });

  const pcGames: ResolvedPcGame[] = [];
  const consoleGames: ResolvedConsoleGame[] = [];
  const emulators: Record<string, EmulatorRecord> = {};
  let retroArch: RetroArchConfig | null = null;

  try {
    await db.open();

    for await (const [key, value] of db.iterator()) {
      if (key.startsWith('!emulators!')) {
        try {
          emulators[key.slice('!emulators!'.length)] = JSON.parse(value);
        } catch {
          /* ignore malformed record */
        }
        continue;
      }
      if (key === '!retroarch!config') {
        try {
          retroArch = JSON.parse(value);
        } catch {
          /* ignore malformed record */
        }
        continue;
      }
      if (!key.startsWith('!games!')) continue;

      let game: HydraGameRecord;
      try {
        game = JSON.parse(value);
      } catch {
        continue;
      }
      if (game.isDeleted) continue;

      const coverUrl = game.libraryHeroImageUrl ?? game.iconUrl ?? null;
      const gameKey = `${game.shop}:${game.objectId}`;

      if (game.executablePath) {
        const winePrefix = hydraWinePrefixDir(profileDir, game.objectId);
        pcGames.push({
          key: gameKey,
          title: game.title,
          coverUrl,
          exePath: game.executablePath,
          appId: game.objectId,
          profileDir,
          hasWinePrefix: fs.existsSync(winePrefix),
        });
        continue;
      }

      const romPath = game.selectedDiscPath ?? game.discs?.[0]?.path;
      if (game.platform && romPath) {
        consoleGames.push({
          key: gameKey,
          title: game.title,
          coverUrl,
          platform: game.platform,
          romPath,
        });
      }
    }
  } finally {
    await db.close();
  }

  return { pcGames, consoleGames, emulators, retroArch };
}

export async function scanHydraGames(options: {
  includePc: boolean;
  includeConsole: boolean;
}): Promise<{ games: DetectedGame[]; warnings: ScanWarning[] }> {
  const warnings: ScanWarning[] = [];
  const profiles = findHydraProfiles();

  if (profiles.length === 0) {
    warnings.push({
      source: 'hydra-pc',
      message: 'Hydra Launcher não encontrado neste computador.',
    });
    return { games: [], warnings };
  }

  const pcByKey = new Map<string, ResolvedPcGame>();
  const consoleByKey = new Map<string, ResolvedConsoleGame>();
  let emulators: Record<string, EmulatorRecord> = {};
  let retroArch: RetroArchConfig | null = null;

  for (const profileDir of profiles) {
    let result;
    try {
      result = await readProfile(profileDir);
    } catch (err) {
      warnings.push({
        source: 'hydra-pc',
        message: `Não foi possível abrir o banco de dados do Hydra Launcher em ${profileDir}. Ele está aberto? Feche o Hydra Launcher e tente novamente. (${(err as Error).message})`,
      });
      continue;
    }

    for (const game of result.pcGames) {
      const existing = pcByKey.get(game.key);
      if (!existing || game.hasWinePrefix) pcByKey.set(game.key, game);
    }
    for (const game of result.consoleGames) {
      if (!consoleByKey.has(game.key)) consoleByKey.set(game.key, game);
    }
    emulators = { ...emulators, ...result.emulators };
    if (result.retroArch) retroArch = result.retroArch;
  }

  const games: DetectedGame[] = [];

  if (options.includePc) {
    ensureGeneratedScriptsDir();
    for (const game of pcByKey.values()) {
      const scriptPath = path.join(
        GENERATED_SCRIPTS_DIR,
        `hydra-pc-${game.appId}.sh`,
      );
      const winePrefix = game.hasWinePrefix
        ? hydraWinePrefixDir(game.profileDir, game.appId)
        : null;
      const scriptWarnings = writeHydraPcScript(scriptPath, {
        exePath: game.exePath,
        appId: game.appId,
        winePrefix,
      });
      games.push({
        id: `hydra-pc:${game.key}`,
        source: 'hydra-pc',
        title: game.title,
        coverUrl: game.coverUrl,
        launch: { kind: 'script', scriptPath },
        alreadyInSteam: false,
      });
      for (const message of scriptWarnings) {
        warnings.push({
          source: 'hydra-pc',
          message: `"${game.title}": ${message}`,
        });
      }
    }
  }

  if (options.includeConsole) {
    ensureGeneratedScriptsDir();
    for (const game of consoleByKey.values()) {
      const resolved = resolveEmulatorLaunch(
        game.platform,
        game.romPath,
        emulators,
        retroArch,
      );
      if (!resolved) {
        warnings.push({
          source: 'hydra-console',
          message: `"${game.title}" (${game.platform}): emulador não configurado no Hydra Launcher, pulado.`,
        });
        continue;
      }
      const safeId = game.key.replace(/[^a-zA-Z0-9_-]/g, '_');
      const scriptPath = path.join(
        GENERATED_SCRIPTS_DIR,
        `hydra-console-${safeId}.sh`,
      );
      writeHydraConsoleScript(scriptPath, {
        emulatorExe: resolved.emulatorExe,
        args: resolved.launch.args,
      });
      games.push({
        id: `hydra-console:${game.key}`,
        source: 'hydra-console',
        title: game.title,
        coverUrl: game.coverUrl,
        platform: game.platform,
        launch: { kind: 'script', scriptPath },
        alreadyInSteam: false,
      });
    }
  }

  return { games, warnings };
}

export function hydraGameMeta(gameId: string): {
  shop: string;
  objectId: string;
} {
  const raw = gameId.replace(/^hydra-(pc|console):/, '');
  const [shop, objectId] = raw.split(':');
  return { shop, objectId };
}

export { resolveEmulatorLaunch };
