import fs from 'node:fs';
import path from 'node:path';
import type { DetectedGame, ScanWarning } from '../../shared/types';
import {
  RECOMP_LIBRARY_JSON,
  RECOMP_STEAM_LAUNCH_DIR,
  RECOMP_CATALOG_JSON,
  findRecompLauncherAppImage,
  ensureGeneratedScriptsDir,
  GENERATED_SCRIPTS_DIR,
} from '../paths';

interface RecompInstalledEntry {
  id: string;
  name: string;
  path: string;
  exe: string;
}

interface RecompLibrary {
  installed?: Record<string, RecompInstalledEntry>;
}

function readRecompLibrary(): RecompLibrary | null {
  if (!fs.existsSync(RECOMP_LIBRARY_JSON)) return null;
  try {
    return JSON.parse(
      fs.readFileSync(RECOMP_LIBRARY_JSON, 'utf8'),
    ) as RecompLibrary;
  } catch {
    return null;
  }
}

interface CatalogApp {
  id?: string;
  game?: string;
}

interface CatalogTitle {
  name: string;
  pc?: string[];
}

interface Catalog {
  apps?: CatalogApp[];
  titles?: CatalogTitle[];
}

let catalogCache: { mtimeMs: number; realNames: Map<string, string> } | null =
  null;

/**
 * RecompLauncher's own project `name` (e.g. "LAS Recomp", "Witch Time") is often the fan project's
 * codename, not the real commercial game. Its catalog cache maps each project id to the actual
 * game it recompiles — `apps[].game` is the most direct source, `titles[].pc[]` (project ids that
 * implement a given real title) covers a few projects missing from `apps`.
 */
function loadRealNames(): Map<string, string> {
  if (!fs.existsSync(RECOMP_CATALOG_JSON)) return new Map();
  const mtimeMs = fs.statSync(RECOMP_CATALOG_JSON).mtimeMs;
  if (catalogCache && catalogCache.mtimeMs === mtimeMs)
    return catalogCache.realNames;

  let catalog: Catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(RECOMP_CATALOG_JSON, 'utf8'));
  } catch {
    return new Map();
  }

  const realNames = new Map<string, string>();
  for (const title of catalog.titles ?? []) {
    for (const projectId of title.pc ?? []) {
      if (!realNames.has(projectId)) realNames.set(projectId, title.name);
    }
  }
  for (const app of catalog.apps ?? []) {
    if (app.id && app.game) realNames.set(app.id, app.game);
  }

  catalogCache = { mtimeMs, realNames };
  return realNames;
}

const SCRIPT_TEMPLATE = (appImagePath: string, gameId: string) => `#!/bin/sh
# ${gameId}, launched through RecompLauncher by steam-library-sync.
# The AppImage drops Steam's LD_PRELOAD and Vulkan layer variables on its way in, so Steam's
# overlay is kept aside here for the game (Steam Link and Remote Play find its window through it).
RL_STEAM_OVERLAY="$(printf '%s' "$LD_PRELOAD" | tr ': ' '\\n\\n' | grep gameoverlayrenderer | tr '\\n' ' ')"
export RL_STEAM_OVERLAY
exec '${appImagePath}' --play '${gameId}' "$@"
`;

export function scanRecompGames(): {
  games: DetectedGame[];
  warnings: ScanWarning[];
} {
  const warnings: ScanWarning[] = [];
  const library = readRecompLibrary();
  if (!library) {
    warnings.push({
      source: 'recomp',
      message:
        'RecompLauncher não encontrado (library.json ausente). Nenhum jogo lido.',
    });
    return { games: [], warnings };
  }

  const installed = library.installed ?? {};
  const entries = Object.values(installed);
  if (entries.length === 0) {
    return { games: [], warnings };
  }

  const appImagePath = findRecompLauncherAppImage();
  const realNames = loadRealNames();
  const games: DetectedGame[] = [];

  for (const entry of entries) {
    const title = realNames.get(entry.id) ?? entry.name;
    const existingScript = path.join(RECOMP_STEAM_LAUNCH_DIR, `${entry.id}.sh`);
    if (fs.existsSync(existingScript)) {
      games.push({
        id: `recomp:${entry.id}`,
        source: 'recomp',
        title,
        launch: { kind: 'script', scriptPath: existingScript },
        alreadyInSteam: false,
      });
      continue;
    }

    if (!appImagePath) {
      warnings.push({
        source: 'recomp',
        message: `AppImage do RecompLauncher não encontrado: não foi possível gerar atalho para "${title}".`,
      });
      continue;
    }

    ensureGeneratedScriptsDir();
    const generatedScript = path.join(
      GENERATED_SCRIPTS_DIR,
      `recomp-${entry.id}.sh`,
    );
    fs.writeFileSync(generatedScript, SCRIPT_TEMPLATE(appImagePath, entry.id), {
      mode: 0o755,
    });
    games.push({
      id: `recomp:${entry.id}`,
      source: 'recomp',
      title,
      launch: { kind: 'script', scriptPath: generatedScript },
      alreadyInSteam: false,
    });
  }

  return { games, warnings };
}
