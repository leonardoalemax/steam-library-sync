import type { AppSettings, GameSource } from '../../shared/types';
import { ALL_SOURCES, SOURCE_ICONS, SOURCE_LABELS } from '../sources';

export type ViewId = 'all' | GameSource | 'settings';

interface Props {
  settings: AppSettings;
  view: ViewId;
  onSelect: (view: ViewId) => void;
}

function enabledSources(settings: AppSettings): GameSource[] {
  return ALL_SOURCES.filter((source) => {
    if (source === 'recomp') return settings.enableRecompSync;
    if (source === 'hydra-pc') return settings.enableHydraPcSync;
    if (source === 'hydra-console') return settings.enableHydraConsoleSync;
    if (source === 'nexus') return settings.enableNexusSync;
    return false;
  });
}

export function SourceRail({ settings, view, onSelect }: Props) {
  const sources = enabledSources(settings);

  return (
    <nav className="rail">
      <button
        className={`rail-icon rail-icon-all ${view === 'all' ? 'active' : ''}`}
        title="Todos os jogos"
        onClick={() => onSelect('all')}
      >
        🎮
      </button>

      {sources.length > 0 && <div className="rail-separator" />}

      {sources.map((source) => (
        <button
          key={source}
          className={`rail-icon ${view === source ? 'active' : ''}`}
          title={SOURCE_LABELS[source]}
          onClick={() => onSelect(source)}
        >
          <img src={SOURCE_ICONS[source]} alt="" />
        </button>
      ))}

      <div className="rail-spacer" />

      <button
        className={`rail-icon rail-icon-settings ${view === 'settings' ? 'active' : ''}`}
        title="Configurações"
        onClick={() => onSelect('settings')}
      >
        ⚙️
      </button>
    </nav>
  );
}
