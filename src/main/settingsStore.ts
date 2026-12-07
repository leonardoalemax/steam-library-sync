import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { AppSettings } from '../shared/types';
import { pickDefaultSteamUserId } from './steamShortcuts';

const DEFAULTS: AppSettings = {
  enableRecompSync: true,
  enableHydraPcSync: true,
  enableHydraConsoleSync: false,
  enableNexusSync: true,
  startWithSystem: false,
  steamUserId: null,
  steamGridDbApiKey: null,
};

function settingsFilePath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

let cache: AppSettings | null = null;

export function getSettings(): AppSettings {
  if (cache) return cache;
  const filePath = settingsFilePath();
  let loaded: Partial<AppSettings> = {};
  if (fs.existsSync(filePath)) {
    try {
      loaded = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      loaded = {};
    }
  }
  cache = { ...DEFAULTS, ...loaded };
  if (!cache.steamUserId) {
    cache.steamUserId = pickDefaultSteamUserId();
  }
  return cache;
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings(), ...partial };
  cache = next;
  fs.mkdirSync(path.dirname(settingsFilePath()), { recursive: true });
  fs.writeFileSync(settingsFilePath(), JSON.stringify(next, null, 2));
  return next;
}
