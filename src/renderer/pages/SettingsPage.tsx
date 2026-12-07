import { useState } from 'react';
import type { AppSettings } from '../../shared/types';

interface Props {
  settings: AppSettings;
  onChange: (partial: Partial<AppSettings>) => void;
}

export function SettingsPage({ settings, onChange }: Props) {
  return (
    <div className="settings-page">
      <h1>Configurações</h1>
      <section className="settings-section">
        <h2>Fontes de jogos</h2>
        <ToggleRow
          label="RecompLauncher"
          hint="Jogos recompilados instalados no RecompLauncher."
          checked={settings.enableRecompSync}
          onToggle={(checked) => onChange({ enableRecompSync: checked })}
        />
        <ToggleRow
          label="Hydra Launcher — jogos de PC"
          hint="Jogos Windows baixados pelo Hydra (rodam via Proton, reaproveitando o prefixo que o Hydra já configurou)."
          checked={settings.enableHydraPcSync}
          onToggle={(checked) => onChange({ enableHydraPcSync: checked })}
        />
        <ToggleRow
          label="Hydra Launcher — jogos de console (emulados)"
          hint="ROMs de PS1/PS2/PS3/PSP etc. Lançados pelo emulador que o Hydra já tem configurado para cada plataforma."
          checked={settings.enableHydraConsoleSync}
          onToggle={(checked) => onChange({ enableHydraConsoleSync: checked })}
        />
        <ToggleRow
          label="Nexus Launcher"
          hint="Jogos do Game Pass/Xbox baixados pelo Nexus Launcher (reaproveita o script de lançamento que ele mesmo já gera)."
          checked={settings.enableNexusSync}
          onToggle={(checked) => onChange({ enableNexusSync: checked })}
        />
      </section>

      <section className="settings-section">
        <h2>Capas (SteamGridDB)</h2>
        <ApiKeyRow
          value={settings.steamGridDbApiKey ?? ''}
          onCommit={(value) => onChange({ steamGridDbApiKey: value || null })}
        />
      </section>

      <section className="settings-section">
        <h2>Sistema</h2>
        <ToggleRow
          label="Iniciar junto com o sistema"
          hint="Abre minimizado na bandeja ao fazer login."
          checked={settings.startWithSystem}
          onToggle={(checked) => onChange({ startWithSystem: checked })}
        />
      </section>

      <section className="settings-section">
        <h2>Collections na Steam</h2>
        <CollectionsRow />
      </section>
    </div>
  );
}

function CollectionsRow() {
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const sync = async () => {
    setRunning(true);
    setMessage(null);
    try {
      const steamRunning = await window.api.isSteamRunning();
      if (steamRunning) {
        setMessage(
          'Feche a Steam completamente antes (bandeja → Sair) e tente de novo.',
        );
        return;
      }
      const { collections, warnings } = await window.api.syncCollections();
      const summary = collections.length
        ? collections.map((c) => `${c.name}: ${c.added} jogo(s)`).join(', ')
        : 'Nenhum jogo já adicionado encontrado pra agrupar.';
      const warningNote = warnings.length
        ? ` ${warnings.length} aviso(s) — veja o console.`
        : '';
      setMessage(`${summary}.${warningNote} Abra a Steam pra ver.`);
      if (warnings.length) console.warn(warnings.join('\n'));
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="toggle-row"
      style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.5rem' }}
    >
      <div>
        <div className="label">Criar/atualizar collections por launcher</div>
        <div className="hint">
          Cria uma collection na Steam pra cada fonte (RecompLauncher, Hydra PC,
          Retro, Nexus) e coloca nela os jogos já adicionados. A Steam precisa
          estar fechada.
        </div>
      </div>
      <button className="secondary" onClick={sync} disabled={running}>
        {running ? 'Sincronizando…' : 'Sincronizar collections'}
      </button>
      {message && <div className="hint">{message}</div>}
    </div>
  );
}

function ApiKeyRow({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  return (
    <div
      className="toggle-row"
      style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.5rem' }}
    >
      <div>
        <div className="label">Chave de API</div>
        <div className="hint">
          Usada para baixar capa, hero, logo e ícone dos jogos adicionados.{' '}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              window.api.openExternal(
                'https://www.steamgriddb.com/profile/preferences/api',
              );
            }}
          >
            Gerar uma chave gratuita
          </a>
          .
        </div>
      </div>
      <input
        type="password"
        value={draft}
        placeholder="Cole sua chave de API aqui"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onCommit(draft.trim())}
      />
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <div>
        <div className="label">{label}</div>
        <div className="hint">{hint}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
      />
    </label>
  );
}
