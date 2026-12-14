import React, { useEffect, useMemo, useState } from 'react';
import type { CircuitId, LensType, MapKey, ScrimCardDataset, SideKey, TacticalCard } from './types';
import { CrosshairIcon, PrinterIcon } from './components/Icons';
import { TacticalMap } from './components/TacticalMap';
import { DrillCard } from './components/DrillCard';
import { ScrimBriefModal, type PinnedBriefItem } from './components/ScrimBriefModal';

export const App: React.FC = () => {
  const [dataset, setDataset] = useState<ScrimCardDataset | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [circuit, setCircuit] = useState<CircuitId>('gc_na');
  const [map, setMap] = useState<MapKey>('haven');
  const [team, setTeam] = useState<string>('Shopify Rebellion Gold');
  const [lens, setLens] = useState<LensType>('utility');
  const [side, setSide] = useState<SideKey>('defender');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const [dropTopSeries, setDropTopSeries] = useState(false);
  const [showSelfOverlap, setShowSelfOverlap] = useState(true);
  const [pinnedItems, setPinnedItems] = useState<Array<{ id: string; excludeTopSeries: boolean }>>([]);
  const [briefOpen, setBriefOpen] = useState(false);

  useEffect(() => {
    fetch('./data/scrimcard_aggregates.json')
      .then(res => {
        if (!res.ok) throw new Error(`Failed to load tactical dataset (HTTP ${res.status})`);
        return res.json() as Promise<ScrimCardDataset>;
      })
      .then(data => {
        setDataset(data);
        // Pick the strongest initial confirmed card for instant 5-second impact
        const preferred =
          data.cards.find(c => c.circuit === 'gc_na' && c.teamName === 'Shopify Rebellion Gold' && c.verdict === 'confirmed') ||
          data.cards.find(c => c.verdict === 'confirmed') ||
          data.cards[0];
        if (preferred) {
          setCircuit(preferred.circuit);
          setMap(preferred.map);
          setTeam(preferred.teamName);
          setLens(preferred.lens);
          setSide(preferred.side);
          setSelectedCardId(preferred.id);
        }
      })
      .catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const circuitMeta = useMemo(() => {
    return dataset?.audit.circuits.find(c => c.id === circuit) || null;
  }, [dataset, circuit]);

  // Reset team when switching circuit if current team isn't in new circuit
  const handleCircuitChange = (nextCircuit: CircuitId) => {
    setCircuit(nextCircuit);
    setDropTopSeries(false);
    const meta = dataset?.audit.circuits.find(c => c.id === nextCircuit);
    if (meta && !meta.teams.includes(team)) {
      // Pick first non-self opponent for scouting clarity
      const nextTeam = meta.teams.find(t => !t.includes('Cloud9')) || meta.teams[0];
      if (nextTeam) setTeam(nextTeam);
    }
    setSelectedCardId(null);
  };

  // Cards matching Circuit + Map + Team + Lens + Side (with graceful fallback)
  const matchingCards = useMemo(() => {
    if (!dataset) return [];
    const exact = dataset.cards.filter(
      c => c.circuit === circuit && c.map === map && c.teamName === team && c.lens === lens && c.side === side
    );
    if (exact.length > 0) return exact;
    const sameLens = dataset.cards.filter(
      c => c.circuit === circuit && c.map === map && c.teamName === team && c.lens === lens
    );
    if (sameLens.length > 0) return sameLens;
    return dataset.cards.filter(c => c.circuit === circuit && c.map === map && c.teamName === team);
  }, [dataset, circuit, map, team, lens, side]);

  const activeCard: TacticalCard | null = useMemo(() => {
    if (matchingCards.length === 0) return null;
    if (selectedCardId) {
      const found = matchingCards.find(c => c.id === selectedCardId);
      if (found) return found;
    }
    return matchingCards[0];
  }, [matchingCards, selectedCardId]);

  const pinnedBriefItems = useMemo((): PinnedBriefItem[] => {
    if (!dataset) return [];
    const byId = new Map(dataset.cards.map(c => [c.id, c]));
    return pinnedItems
      .map(item => {
        const card = byId.get(item.id);
        return card ? { card, excludeTopSeries: item.excludeTopSeries } : null;
      })
      .filter((x): x is PinnedBriefItem => Boolean(x));
  }, [dataset, pinnedItems]);

  const togglePin = (id: string, excludeTop = false) => {
    setPinnedItems(prev => (prev.some(x => x.id === id) ? prev.filter(x => x.id !== id) : [...prev, { id, excludeTopSeries: excludeTop }]));
  };

  if (error) {
    return (
      <main className="state-screen">
        <h1>Unable to load ScrimCard data</h1>
        <p>{error}</p>
        <p className="mono">Run npm run pipeline locally with STL_DATA_DIR to generate aggregated tactical cards.</p>
      </main>
    );
  }

  if (!dataset || !activeCard) {
    return (
      <main className="state-screen">
        <h1>Loading ScrimCard Tactical Aggregates...</h1>
        <p className="mono">Calibrating GRID spatial coordinates &amp; Leave-One-Series-Out evidence.</p>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="brand-group">
          <span className="brand-mark" aria-hidden="true">
            <CrosshairIcon size={18} />
          </span>
          <div>
            <div className="brand-name">ScrimCard</div>
            <div className="brand-sub">VALORANT Pre-Scrim Tactical Card &amp; Robustness Verifier</div>
          </div>
        </div>

        <div className="topbar-right">
          <div className="audit-chip mono" title="Aggregated strictly from official GRID starter feeds">
            {dataset.audit.seriesScanned} series · {dataset.audit.observableUtilityRounds.toLocaleString()} obs rds ·{' '}
            {dataset.audit.operatorHeldRoundsVerified} Op rounds
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setBriefOpen(true)}
          >
            <PrinterIcon size={15} />
            <span>Scrim Brief ({pinnedItems.length})</span>
          </button>
        </div>
      </header>

      {/* Compact Single-Row Coach Filter Bar */}
      <nav className="filter-bar no-print" aria-label="Scouting filters">
        <div className="filter-group">
          <label htmlFor="circuit-select">Circuit</label>
          <select
            id="circuit-select"
            value={circuit}
            onChange={e => handleCircuitChange(e.target.value as CircuitId)}
          >
            {dataset.audit.circuits.map(c => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="team-select">Target Team</label>
          <select
            id="team-select"
            value={team}
            onChange={e => {
              setTeam(e.target.value);
              setDropTopSeries(false);
              setSelectedCardId(null);
            }}
          >
            {(circuitMeta?.teams || []).map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="map-select">Map</label>
          <select
            id="map-select"
            value={map}
            onChange={e => {
              setMap(e.target.value as MapKey);
              setDropTopSeries(false);
              setSelectedCardId(null);
            }}
          >
            <option value="haven">Haven</option>
            <option value="lotus">Lotus</option>
          </select>
        </div>

        <div className="filter-group">
          <span className="filter-label">Lens</span>
          <div className="segmented" role="group" aria-label="Scouting lens">
            <button
              type="button"
              className={lens === 'utility' ? 'seg-active' : ''}
              onClick={() => {
                setLens('utility');
                setDropTopSeries(false);
                setSelectedCardId(null);
              }}
            >
              Utility Placement
            </button>
            <button
              type="button"
              className={lens === 'operator' ? 'seg-active' : ''}
              onClick={() => {
                setLens('operator');
                setDropTopSeries(false);
                setSelectedCardId(null);
              }}
            >
              Operator Profiler
            </button>
          </div>
        </div>

        <div className="filter-group">
          <span className="filter-label">Side</span>
          <div className="segmented" role="group" aria-label="Side filter">
            <button
              type="button"
              className={side === 'defender' ? 'seg-active' : ''}
              onClick={() => {
                setSide('defender');
                setDropTopSeries(false);
                setSelectedCardId(null);
              }}
            >
              Defender
            </button>
            <button
              type="button"
              className={side === 'attacker' ? 'seg-active' : ''}
              onClick={() => {
                setSide('attacker');
                setDropTopSeries(false);
                setSelectedCardId(null);
              }}
            >
              Attacker
            </button>
          </div>
        </div>
      </nav>

      {/* Sub-card variant pills when multiple buy/utility slices exist */}
      {matchingCards.length > 1 && (
        <div className="variant-strip no-print" role="tablist" aria-label="Tactical card slices">
          {matchingCards.map(c => {
            const label =
              c.lens === 'operator'
                ? `Operator (${c.side} full buy)`
                : `${c.utilityCategory[0].toUpperCase() + c.utilityCategory.slice(1)} · ${c.buyTier === 'all' ? 'All Buys' : 'Full Buy'} · ${c.primaryZoneLabel}`;
            const pillRate = dropTopSeries && c.id === activeCard.id && c.loso ? c.loso.remainingRate : c.rate;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={activeCard.id === c.id}
                className={`variant-pill ${activeCard.id === c.id ? 'variant-active' : ''}`}
                onClick={() => {
                  setSelectedCardId(c.id);
                  setDropTopSeries(false);
                }}
              >
                <span>{label}</span>
                <span className="mono">{(pillRate * 100).toFixed(0)}%</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Primary Two-Column Workspace: Map + Pre-Scrim Drill Card */}
      <main className="workspace no-print">
        <TacticalMap
          map={activeCard.map}
          allZones={dataset.maps[activeCard.map].zones}
          card={activeCard}
          dropTopSeries={dropTopSeries}
          showSelfOverlap={showSelfOverlap}
        />

        <DrillCard
          card={activeCard}
          dropTopSeries={dropTopSeries}
          onToggleDropTopSeries={() => setDropTopSeries(prev => !prev)}
          showSelfOverlap={showSelfOverlap}
          onToggleSelfOverlap={() => setShowSelfOverlap(prev => !prev)}
          isPinned={pinnedItems.some(p => p.id === activeCard.id)}
          onTogglePin={() => togglePin(activeCard.id, dropTopSeries)}
        />
      </main>

      <footer className="footer no-print">
        <span>
          Match telemetry powered by <strong>GRID</strong> (aggregated summaries only; zero raw event files redistributed).
          Built for <strong>Cloud9 x JetBrains: Sky&apos;s The Limit Hackathon 2026</strong>.
        </span>
        <span className="mono">
          Observable Utility Rounds: {dataset.audit.observableUtilityRounds} · Excluded Unobservable:{' '}
          {dataset.audit.excludedUnobservableRounds} · Casts Joined: {dataset.audit.abilityCastsJoined.toLocaleString()}
        </span>
      </footer>

      {briefOpen && (
        <ScrimBriefModal
          items={pinnedBriefItems}
          onRemove={id => togglePin(id)}
          onClose={() => setBriefOpen(false)}
        />
      )}
    </div>
  );
};
