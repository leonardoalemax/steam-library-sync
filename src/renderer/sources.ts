import type { GameSource } from '../shared/types';
import recompIcon from '../../assets/source-icons/recomp.png';
import hydraIcon from '../../assets/source-icons/hydra.png';
import nexusIcon from '../../assets/source-icons/nexus.png';

export const SOURCE_LABELS: Record<GameSource, string> = {
  recomp: 'RecompLauncher',
  'hydra-pc': 'Hydra Launcher — PC',
  'hydra-console': 'Retro',
  nexus: 'Nexus Launcher',
};

const SHORT_PLATFORM_NAMES: Record<string, string> = {
  'sony playstation': 'PS1',
  'sony playstation 2': 'PS2',
  'sony playstation 3': 'PS3',
  'sony psp': 'PSP',
  'sony playstation portable': 'PSP',
  'nintendo gamecube': 'GameCube',
  'nintendo wii': 'Wii',
  'nintendo entertainment system': 'NES',
  'super nintendo entertainment system': 'SNES',
  'nintendo 64': 'N64',
  'nintendo game boy': 'Game Boy',
  'nintendo game boy color': 'GBC',
  'nintendo game boy advance': 'GBA',
};

export function shortPlatformName(platform: string): string {
  return SHORT_PLATFORM_NAMES[platform.trim().toLowerCase()] ?? platform;
}

export const SOURCE_ICONS: Record<GameSource, string> = {
  recomp: recompIcon,
  'hydra-pc': hydraIcon,
  'hydra-console': hydraIcon,
  nexus: nexusIcon,
};

export const ALL_SOURCES: GameSource[] = [
  'recomp',
  'hydra-pc',
  'hydra-console',
  'nexus',
];
