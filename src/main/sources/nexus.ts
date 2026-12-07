import fs from 'node:fs';
import path from 'node:path';
import type { DetectedGame, ScanWarning } from '../../shared/types';
import {
  NEXUS_DATA_DIR,
  NEXUS_STATE_JSON,
  NEXUS_LAUNCH_GAME_SCRIPT,
  findNexusLauncherAppImage,
} from '../paths';
import { writeNexusLaunchGameScript } from '../launchScripts';

interface NexusGameEntry {
  id: string;
  title: string;
  path: string;
  executable: string;
}

interface NexusState {
  games?: NexusGameEntry[];
}

function readNexusState(): NexusState | null {
  if (!fs.existsSync(NEXUS_STATE_JSON)) return null;
  try {
    return JSON.parse(fs.readFileSync(NEXUS_STATE_JSON, 'utf8')) as NexusState;
  } catch {
    return null;
  }
}

export function scanNexusGames(): {
  games: DetectedGame[];
  warnings: ScanWarning[];
} {
  const warnings: ScanWarning[] = [];
  const state = readNexusState();
  if (!state) {
    warnings.push({
      source: 'nexus',
      message:
        'Nexus Launcher não encontrado (launcher-state.json ausente). Nenhum jogo lido.',
    });
    return { games: [], warnings };
  }

  const entries = state.games ?? [];
  if (entries.length === 0) {
    return { games: [], warnings };
  }

  let launchScript = NEXUS_LAUNCH_GAME_SCRIPT;
  if (!fs.existsSync(launchScript)) {
    const appImagePath = findNexusLauncherAppImage();
    if (!appImagePath) {
      warnings.push({
        source: 'nexus',
        message:
          'AppImage do Nexus Launcher não encontrado: não foi possível gerar atalhos para os jogos dele.',
      });
      return { games: [], warnings };
    }
    writeNexusLaunchGameScript(launchScript, {
      appImagePath,
      profileDir: NEXUS_DATA_DIR,
    });
  }

  const games: DetectedGame[] = entries.map((entry) => {
    const iconPath = path.join(
      NEXUS_DATA_DIR,
      'shortcuts/icons',
      `${entry.id}.png`,
    );
    return {
      id: `nexus:${entry.id}`,
      source: 'nexus',
      title: entry.title,
      coverUrl: fs.existsSync(iconPath) ? iconPath : null,
      launch: { kind: 'script', scriptPath: launchScript, args: [entry.id] },
      alreadyInSteam: false,
    };
  });

  return { games, warnings };
}
