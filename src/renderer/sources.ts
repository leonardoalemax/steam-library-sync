import type { GameSource } from '../shared/types';
import recompIcon from '../../assets/source-icons/recomp.png';
import hydraIcon from '../../assets/source-icons/hydra.png';
import nexusIcon from '../../assets/source-icons/nexus.png';

export { shortPlatformName } from '../shared/platformNames';

export const SOURCE_LABELS: Record<GameSource, string> = {
  recomp: 'RecompLauncher',
  'hydra-pc': 'Hydra Launcher — PC',
  'hydra-console': 'Retro',
  nexus: 'Nexus Launcher',
};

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
