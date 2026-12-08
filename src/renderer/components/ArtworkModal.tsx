import { useEffect, useState } from 'react';
import type {
  ArtworkPreview,
  DetectedGame,
  GridOption,
  SgdbMatch,
} from '../../shared/types';

interface Props {
  game: DetectedGame;
  initialPreview?: ArtworkPreview;
  onClose: () => void;
  onApplied: (gameId: string, grid: GridOption) => void;
}

export function ArtworkModal({
  game,
  initialPreview,
  onClose,
  onApplied,
}: Props) {
  const [term, setTerm] = useState(game.title);
  const [loading, setLoading] = useState(!initialPreview);
  const [matches, setMatches] = useState<SgdbMatch[]>(
    initialPreview?.matches ?? [],
  );
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(
    initialPreview?.sgdbId ?? null,
  );
  const [grids, setGrids] = useState<GridOption[]>(initialPreview?.grids ?? []);
  const [applyingUrl, setApplyingUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (initialPreview) return;
    runSearch(game.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSearch(searchTerm: string) {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const result = await window.api.searchArtwork(searchTerm);
      setMatches(result.matches);
      setSelectedMatchId(result.sgdbId);
      setGrids(result.grids);
      if (result.matches.length === 0)
        setError('Nenhum jogo encontrado no SteamGridDB para esse nome.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function selectMatch(matchId: number) {
    setSelectedMatchId(matchId);
    setLoading(true);
    setError(null);
    try {
      const result = await window.api.listGridsForMatch(game.id, matchId);
      setGrids(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function apply(grid: GridOption) {
    if (selectedMatchId === null) return;
    setApplyingUrl(grid.url);
    setError(null);
    setInfo(null);
    try {
      const result = await window.api.applyArtwork(
        game.id,
        selectedMatchId,
        grid.url,
      );
      if (!result.ok && !result.pending) {
        setError(result.message ?? 'Falha ao aplicar a imagem.');
        return;
      }
      onApplied(game.id, grid);
      if (result.pending) {
        // Nothing landed on disk yet (no appid to name the files after) — keep the modal open so
        // the user sees their choice was saved, instead of closing as if it applied right away.
        setInfo(result.message ?? 'Escolha salva para aplicar depois.');
        return;
      }
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setApplyingUrl(null);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Capa — {game.title}</h2>
          <button className="secondary" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className="modal-search-row">
          <input
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch(term)}
            placeholder="Buscar por outro nome…"
          />
          <button
            className="secondary"
            onClick={() => runSearch(term)}
            disabled={loading}
          >
            Buscar
          </button>
        </div>

        {matches.length > 1 && (
          <div className="modal-matches">
            {matches.slice(0, 8).map((m) => (
              <button
                key={m.id}
                className={`secondary ${m.id === selectedMatchId ? 'match-active' : ''}`}
                onClick={() => selectMatch(m.id)}
                disabled={loading}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}

        {error && <div className="warnings">{error}</div>}
        {info && <div className="info-banner">{info}</div>}

        {loading ? (
          <p className="empty-state">Buscando…</p>
        ) : grids.length === 0 ? (
          <p className="empty-state">Nenhuma imagem encontrada.</p>
        ) : (
          <div className="modal-grid">
            {grids.map((g) => (
              <button
                key={g.id}
                className="grid-option"
                disabled={applyingUrl !== null}
                onClick={() => apply(g)}
              >
                <img src={g.thumb} alt="" loading="lazy" />
                {applyingUrl === g.url && (
                  <span className="grid-option-overlay">Aplicando…</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
