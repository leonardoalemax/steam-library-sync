import { useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  ArtworkPreview,
  DetectedGame,
  GameSource,
  ScanResult,
} from '../../shared/types';
import { ArtworkModal } from '../components/ArtworkModal';
import { SOURCE_LABELS, shortPlatformName } from '../sources';

interface Props {
  settings: AppSettings;
  syncSignal: number;
  sourceFilter: 'all' | GameSource;
}

type PreviewState = ArtworkPreview | 'loading' | 'error';

export function LibraryPage({ settings, syncSignal, sourceFilter }: Props) {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [resyncing, setResyncing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Map<string, PreviewState>>(
    new Map(),
  );
  const [modalGame, setModalGame] = useState<DetectedGame | null>(null);
  const [platformFilter, setPlatformFilter] = useState<string | 'all'>('all');

  useEffect(() => {
    setPlatformFilter('all');
  }, [sourceFilter]);

  const runScan = async () => {
    setScanning(true);
    setStatusMessage(null);
    try {
      const scan = await window.api.scan();
      setResult(scan);
      setSelected(
        new Set(scan.games.filter((g) => !g.alreadyInSteam).map((g) => g.id)),
      );
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    runScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncSignal]);

  // Auto-fetch a cover preview for every listed game as soon as it's found — the main process
  // queues/caches these, so firing them all here is safe even for a large scan result.
  useEffect(() => {
    if (!settings.steamGridDbApiKey || !result) return;
    for (const game of result.games) {
      if (previews.has(game.id)) continue;
      setPreviews((prev) => new Map(prev).set(game.id, 'loading'));
      window.api
        .previewArtwork(game.id)
        .then((preview) =>
          setPreviews((prev) => new Map(prev).set(game.id, preview)),
        )
        .catch(() =>
          setPreviews((prev) => new Map(prev).set(game.id, 'error')),
        );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, settings.steamGridDbApiKey]);

  const sourceFilteredGames = useMemo(() => {
    const games = result?.games ?? [];
    return sourceFilter === 'all'
      ? games
      : games.filter((g) => g.source === sourceFilter);
  }, [result, sourceFilter]);

  const platforms = useMemo(() => {
    if (sourceFilter !== 'hydra-console') return [];
    const set = new Set<string>();
    for (const game of sourceFilteredGames) {
      if (game.platform) set.add(game.platform);
    }
    return [...set].sort();
  }, [sourceFilteredGames, sourceFilter]);

  const visibleGames = useMemo(() => {
    if (sourceFilter !== 'hydra-console' || platformFilter === 'all')
      return sourceFilteredGames;
    return sourceFilteredGames.filter((g) => g.platform === platformFilter);
  }, [sourceFilteredGames, sourceFilter, platformFilter]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const game of visibleGames) next.add(game.id);
      return next;
    });
  };

  const deselectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const game of visibleGames) next.delete(game.id);
      return next;
    });
  };

  const selectedGamesInView = visibleGames.filter((g) => selected.has(g.id));
  const selectedNew = selectedGamesInView.filter((g) => !g.alreadyInSteam);
  const selectedExisting = selectedGamesInView.filter((g) => g.alreadyInSteam);

  const addSelected = async () => {
    const ids = selectedNew.map((g) => g.id);
    setAdding(true);
    setStatusMessage(
      'Fechando a Steam, adicionando e configurando capas/collections…',
    );
    try {
      const { added, backupPath, artwork, collections } =
        await window.api.addGames(ids);
      const artworkOk = artwork.filter((a) => a.ok).length;
      const artworkNote = settings.steamGridDbApiKey
        ? ` Capas: ${artworkOk}/${artwork.length}.`
        : '';
      const collectionsNote = collections.length
        ? ` Collections: ${collections.map((c) => `${c.name} (${c.added})`).join(', ')}.`
        : '';
      setStatusMessage(
        `${added} jogo(s) adicionado(s) à Steam. Backup salvo em ${backupPath}.${artworkNote}${collectionsNote} A Steam foi reaberta.`,
      );
      await runScan();
    } catch (err) {
      setStatusMessage(`Falha ao adicionar: ${(err as Error).message}`);
    } finally {
      setAdding(false);
    }
  };

  const resyncSelected = async () => {
    const ids = selectedExisting.map((g) => g.id);
    setResyncing(true);
    setStatusMessage(
      'Fechando a Steam e ressincronizando (atalhos, capas e collections)…',
    );
    try {
      const { updated, backupPath, artwork, collections } =
        await window.api.resyncGames(ids);
      const artworkOk = artwork.filter((a) => a.ok).length;
      const artworkNote = settings.steamGridDbApiKey
        ? ` Capas reaplicadas em ${artworkOk}/${artwork.length} jogo(s).`
        : '';
      const collectionsNote = collections.length
        ? ` Collections: ${collections.map((c) => `${c.name} (${c.added})`).join(', ')}.`
        : '';
      setStatusMessage(
        `${updated} jogo(s) ressincronizado(s). Backup salvo em ${backupPath}.${artworkNote}${collectionsNote} A Steam foi reaberta.`,
      );
      setPreviews(new Map());
      await runScan();
    } catch (err) {
      setStatusMessage(`Falha ao ressincronizar: ${(err as Error).message}`);
    } finally {
      setResyncing(false);
    }
  };

  const removeSelected = async () => {
    if (
      !window.confirm(
        `Remover ${selectedExisting.length} jogo(s) da Steam? Isso também apaga as capas baixadas para eles.`,
      )
    ) {
      return;
    }
    const ids = selectedExisting.map((g) => g.id);
    setRemoving(true);
    setStatusMessage('Fechando a Steam e removendo…');
    try {
      const { removed, backupPath } = await window.api.removeGames(ids);
      setStatusMessage(
        `${removed} jogo(s) removido(s) da Steam. Backup salvo em ${backupPath}. A Steam foi reaberta.`,
      );
      await runScan();
    } catch (err) {
      setStatusMessage(`Falha ao remover: ${(err as Error).message}`);
    } finally {
      setRemoving(false);
    }
  };
  const title =
    sourceFilter === 'all' ? 'Todos os jogos' : SOURCE_LABELS[sourceFilter];

  return (
    <div className="library-page">
      <header className="library-header">
        <h1>{title}</h1>
        {platforms.length > 1 && (
          <div className="platform-filter">
            <button
              className={`pill ${platformFilter === 'all' ? 'active' : ''}`}
              onClick={() => setPlatformFilter('all')}
            >
              Todos
            </button>
            {platforms.map((platform) => (
              <button
                key={platform}
                className={`pill ${platformFilter === platform ? 'active' : ''}`}
                onClick={() => setPlatformFilter(platform)}
              >
                {shortPlatformName(platform)}
              </button>
            ))}
          </div>
        )}
        <div className="toolbar">
          <button className="primary" onClick={runScan} disabled={scanning}>
            {scanning ? 'Procurando…' : 'Procurar jogos'}
          </button>
          <button
            className="secondary"
            onClick={selectAllVisible}
            disabled={visibleGames.length === 0}
          >
            Selecionar todos
          </button>
          <button
            className="secondary"
            onClick={deselectAllVisible}
            disabled={selectedGamesInView.length === 0}
          >
            Desselecionar todos
          </button>
          <button
            className="secondary"
            onClick={addSelected}
            disabled={
              adding || selectedNew.length === 0 || !settings.steamUserId
            }
          >
            {adding
              ? 'Adicionando…'
              : `Adicionar selecionados (${selectedNew.length})`}
          </button>
          <button
            className="secondary"
            onClick={resyncSelected}
            disabled={
              resyncing ||
              selectedExisting.length === 0 ||
              !settings.steamUserId
            }
            title="Atualiza o atalho da Steam e reaplica a capa para os jogos já adicionados que estão selecionados"
          >
            {resyncing
              ? 'Ressincronizando…'
              : `Ressincronizar (${selectedExisting.length})`}
          </button>
          <button
            className="secondary danger"
            onClick={removeSelected}
            disabled={
              removing || selectedExisting.length === 0 || !settings.steamUserId
            }
          >
            {removing
              ? 'Removendo…'
              : `Remover da Steam (${selectedExisting.length})`}
          </button>
          {statusMessage && (
            <span className="status-line">{statusMessage}</span>
          )}
        </div>
      </header>

      <div className="library-body">
        {!scanning && visibleGames.length === 0 && (
          <p className="empty-state">
            {result
              ? 'Nenhum jogo encontrado nessa biblioteca.'
              : 'Carregando…'}
          </p>
        )}

        <div className="game-grid">
          {visibleGames.map((game) => {
            const preview = previews.get(game.id);
            const thumbUrl =
              preview && preview !== 'loading' && preview !== 'error'
                ? preview.grids[0]?.thumb
                : undefined;
            const isSelected = selected.has(game.id);
            return (
              <div
                key={game.id}
                className={`game-card ${game.alreadyInSteam ? 'already' : ''} ${isSelected ? 'selected' : ''}`}
                onClick={() => toggle(game.id)}
              >
                <div className="game-card-art">
                  {thumbUrl ? (
                    <img src={thumbUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="game-thumb-empty" />
                  )}
                  <input
                    type="checkbox"
                    className="game-card-checkbox"
                    checked={isSelected}
                    onChange={() => toggle(game.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <button
                    className="game-card-art-button"
                    disabled={!settings.steamGridDbApiKey}
                    title={
                      settings.steamGridDbApiKey
                        ? 'Escolher capa no SteamGridDB'
                        : 'Configure a chave de API do SteamGridDB primeiro'
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setModalGame(game);
                    }}
                  >
                    🎨
                  </button>
                  {game.alreadyInSteam && (
                    <span className="badge already game-card-badge">
                      já na Steam
                    </span>
                  )}
                </div>
                <div className="game-card-title">{game.title}</div>
              </div>
            );
          })}
        </div>

        {result && result.warnings.length > 0 && (
          <div className="warnings">
            Avisos:
            <ul>
              {result.warnings.map((w, i) => (
                <li key={i}>{w.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {modalGame && (
        <ArtworkModal
          game={modalGame}
          initialPreview={(() => {
            const p = previews.get(modalGame.id);
            return p && p !== 'loading' && p !== 'error' ? p : undefined;
          })()}
          onClose={() => setModalGame(null)}
          onApplied={(gameId, grid) =>
            setPreviews((prev) => {
              const current = prev.get(gameId);
              const base: ArtworkPreview =
                current && current !== 'loading' && current !== 'error'
                  ? current
                  : { gameId, sgdbId: null, matches: [], grids: [] };
              return new Map(prev).set(gameId, {
                ...base,
                grids: [grid, ...base.grids.filter((g) => g.id !== grid.id)],
              });
            })
          }
        />
      )}
    </div>
  );
}
