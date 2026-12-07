import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from '../shared/types';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { SourceRail, type ViewId } from './components/SourceRail';

export function App() {
  const [view, setView] = useState<ViewId>('all');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [syncSignal, setSyncSignal] = useState(0);

  useEffect(() => {
    window.api.getSettings().then(setSettings);
  }, []);

  useEffect(() => {
    return window.api.onTraySyncRequested(() => {
      setView('all');
      setSyncSignal((n) => n + 1);
    });
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const next = await window.api.setSettings(partial);
    setSettings(next);
  }, []);

  return (
    <div className="app">
      {!settings ? (
        <p className="empty-state">Carregando…</p>
      ) : (
        <>
          <SourceRail settings={settings} view={view} onSelect={setView} />
          <div className="app-main">
            {view === 'settings' ? (
              <SettingsPage settings={settings} onChange={updateSettings} />
            ) : (
              <LibraryPage
                settings={settings}
                syncSignal={syncSignal}
                sourceFilter={view}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
