/**
 * Maps a Hydra "platform" string to the emulator Hydra itself manages (see `!emulators!<system>`
 * and `!retroarch!config` records in hydra-db) and builds the CLI invocation for it.
 *
 * Flags below are best-effort (each emulator's "launch this file and quit on close" flag) and are
 * meant to be tweaked by hand in the generated .sh if a specific game needs different options.
 */

export interface EmulatorRecord {
  system: string;
  binary: string;
  executablePath: string | null;
}

export interface RetroArchCore {
  name: string;
  installed: boolean;
  path: string | null;
}

export interface RetroArchConfig {
  executablePath: string | null;
  cores: Record<string, RetroArchCore>;
}

export interface EmulatorLaunch {
  args: string[];
}

const DIRECT_SYSTEM_BY_PLATFORM: Record<string, string> = {
  'sony playstation': 'ps1',
  'sony playstation 1': 'ps1',
  psx: 'ps1',
  'sony playstation 2': 'ps2',
  ps2: 'ps2',
  'sony playstation 3': 'ps3',
  ps3: 'ps3',
  'sony psp': 'psp',
  'sony playstation portable': 'psp',
  'nintendo gamecube': 'dolphin',
  gamecube: 'dolphin',
  'nintendo wii': 'dolphin',
};

const RETROARCH_CORE_BY_PLATFORM: Record<string, string> = {
  'nintendo entertainment system': 'fceumm',
  nes: 'fceumm',
  'super nintendo entertainment system': 'snes9x',
  snes: 'snes9x',
  'nintendo 64': 'mupen64plus_next',
  n64: 'mupen64plus_next',
  'nintendo game boy': 'gambatte',
  gb: 'gambatte',
  'nintendo game boy color': 'gambatte',
  gbc: 'gambatte',
  'nintendo game boy advance': 'mgba',
  gba: 'mgba',
};

export function normalizePlatform(platform: string): string {
  return platform.trim().toLowerCase();
}

export function resolveEmulatorLaunch(
  platform: string,
  romPath: string,
  emulators: Record<string, EmulatorRecord>,
  retroArch: RetroArchConfig | null,
): {
  emulatorExe: string;
  emulatorLabel: string;
  launch: EmulatorLaunch;
} | null {
  const key = normalizePlatform(platform);

  const directSystem = DIRECT_SYSTEM_BY_PLATFORM[key];
  if (directSystem) {
    const record = emulators[directSystem];
    if (!record?.executablePath) return null;
    return {
      emulatorExe: record.executablePath,
      emulatorLabel: record.binary,
      launch: { args: directEmulatorArgs(directSystem, romPath) },
    };
  }

  const coreName = RETROARCH_CORE_BY_PLATFORM[key];
  if (coreName && retroArch?.executablePath) {
    const core = retroArch.cores[coreName];
    if (!core?.installed || !core.path) return null;
    return {
      emulatorExe: retroArch.executablePath,
      emulatorLabel: 'retroarch',
      launch: { args: ['-L', core.path, romPath] },
    };
  }

  return null;
}

function directEmulatorArgs(system: string, romPath: string): string[] {
  switch (system) {
    case 'ps1':
      return ['-batch', '-fullscreen', romPath];
    case 'ps2':
      return ['-batch', '-fullscreen', romPath];
    case 'ps3':
      return ['--no-gui', romPath];
    case 'psp':
      return ['--fullscreen', romPath];
    case 'dolphin':
      return ['-b', '-e', romPath];
    default:
      return [romPath];
  }
}
