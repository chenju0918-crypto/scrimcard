import React from 'react';
import type { TacticalCard } from '../types';
import { CloseIcon, PrinterIcon } from './Icons';

interface ScrimBriefModalProps {
  cards: TacticalCard[];
  onRemove: (id: string) => void;
  onClose: () => void;
}

export const ScrimBriefModal: React.FC<ScrimBriefModalProps> = ({ cards, onRemove, onClose }) => {
  return (
    <div className="brief-overlay" role="dialog" aria-modal="true" aria-label="Printable 1-Page Scrim Brief">
      <div className="brief-sheet">
        <div className="brief-sheet-bar no-print">
          <div>
            <h2>
              Pre-Scrim Brief ({cards.length} pinned {cards.length === 1 ? 'card' : 'cards'})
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

        {cards.length === 0 ? (
          <p className="brief-empty">No tactical cards pinned yet. Pin at least one verified card to build your brief.</p>
        ) : (
          <div className="brief-list">
            {cards.map((c, idx) => (
              <article key={c.id} className="brief-item">
                <div className="brief-item-head">
                  <div>
                    <span className="mono brief-tag">
                      #{idx + 1} · {c.map.toUpperCase()} · {c.teamName} · {c.side.toUpperCase()} · {c.lens.toUpperCase()}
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
                <p>{c.actionDetail}</p>
                <div className="brief-metrics mono">
                  <span>
                    Evidence: {c.hits}/{c.observableRounds} obs rds ({(c.rate * 100).toFixed(1)}%) across {c.seriesCount} series
                  </span>
                  {c.loso && (
                    <span>
                      LOSO (drop top): {c.loso.remainingHits}/{c.loso.remainingRounds} ({(c.loso.remainingRate * 100).toFixed(1)}%) →{' '}
                      {c.loso.verdictAfterDrop.toUpperCase()}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
