import React from 'react';
import type { TacticalCard } from '../types';
import { CloseIcon, PrinterIcon } from './Icons';

export interface PinnedBriefItem {
  card: TacticalCard;
  excludeTopSeries: boolean;
}

interface ScrimBriefModalProps {
  items: PinnedBriefItem[];
  onRemove: (id: string) => void;
  onClose: () => void;
}

export const ScrimBriefModal: React.FC<ScrimBriefModalProps> = ({ items, onRemove, onClose }) => {
  return (
    <div className="brief-overlay" role="dialog" aria-modal="true" aria-label="Printable 1-Page Scrim Brief">
      <div className="brief-sheet">
        <div className="brief-sheet-bar no-print">
          <div>
            <h2>
              Pre-Scrim Brief ({items.length} pinned {items.length === 1 ? 'card' : 'cards'})
            </h2>
            <p>Ready to print or export as PDF for pre-match player review.</p>
          </div>
          <div className="brief-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              <PrinterIcon size={15} />
              <span>Print 1-Page Sheet</span>
            </button>
            <button type="button" className="btn btn-outline" onClick={onClose} aria-label="Close brief">
              <CloseIcon size={15} />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="brief-print-header">
          <h1>ScrimCard — Pre-Scrim Tactical Brief</h1>
          <p className="mono">
            Source: Official GRID Pro Match Telemetry · Verified Observable Denominators &amp; LOSO Robustness
          </p>
        </div>

        {items.length === 0 ? (
          <p className="brief-empty">No tactical cards pinned yet. Pin at least one verified card to build your brief.</p>
        ) : (
          <div className="brief-list">
            {items.map(({ card: c, excludeTopSeries }, idx) => {
              const useLoso = excludeTopSeries && Boolean(c.loso);
              const hits = useLoso ? c.loso!.remainingHits : c.hits;
              const rounds = useLoso ? c.loso!.remainingRounds : c.observableRounds;
              const series = useLoso ? c.loso!.remainingSeriesCount : c.seriesCount;
              const rate = useLoso ? c.loso!.remainingRate : c.rate;
              const verdict = useLoso ? c.loso!.verdictAfterDrop : c.verdict;
              const buyText = c.buyTier === 'full_buy' ? ' full-buy' : '';
              const summaryText =
                c.lens === 'operator'
                  ? `${c.teamName} equips an Operator on ${hits}/${rounds} ${c.side} full-buy rounds (${(rate * 100).toFixed(1)}% map-wide${useLoso ? ` excluding ${c.loso!.droppedSeriesLabel}` : ''}), centered on ${c.primaryZoneLabel}.`
                  : `${c.teamName} (${c.side}) records ${c.utilityCategory} utility in ${c.primaryZoneLabel} on ${hits}/${rounds} observable${buyText} rounds (${(rate * 100).toFixed(1)}%${useLoso ? ` excluding ${c.loso!.droppedSeriesLabel}` : ''}). Most common: ${c.primaryAbilityLabel}.`;
              return (
                <article key={c.id} className="brief-item">
                  <div className="brief-item-head">
                    <div>
                      <span className="mono brief-tag">
                        #{idx + 1} · {c.map.toUpperCase()} · {c.teamName} · {c.side.toUpperCase()} · {c.lens.toUpperCase()} ·{' '}
                        {verdict.toUpperCase()}
                      </span>
                      <h3>{c.headlineDrill}</h3>
                    </div>
                    <button
                      type="button"
                      className="btn-link no-print"
                      onClick={() => onRemove(c.id)}
                    >
                      Remove
                    </button>
                  </div>
                  <p>{summaryText}</p>
                  <div className="brief-metrics mono">
                    <span>
                      Active Evidence: {hits}/{rounds} obs rds ({(rate * 100).toFixed(1)}%) in {series} series
                    </span>
                    {c.loso && (
                      <span>
                        {useLoso
                          ? `Baseline (all series): ${c.hits}/${c.observableRounds} (${(c.rate * 100).toFixed(1)}%)`
                          : `LOSO (drop top): ${c.loso.remainingHits}/${c.loso.remainingRounds} (${(c.loso.remainingRate * 100).toFixed(1)}%) → ${c.loso.verdictAfterDrop.toUpperCase()}`}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
