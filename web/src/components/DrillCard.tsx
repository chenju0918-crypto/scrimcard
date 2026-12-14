import React from 'react';
import type { TacticalCard, VerdictStatus } from '../types';
import {
  AlertTriangleIcon,
  FilterOffIcon,
  LayersIcon,
  PinIcon,
  ShieldCheckIcon,
} from './Icons';

interface DrillCardProps {
  card: TacticalCard;
  dropTopSeries: boolean;
  onToggleDropTopSeries: () => void;
  showSelfOverlap: boolean;
  onToggleSelfOverlap: () => void;
  isPinned: boolean;
  onTogglePin: () => void;
}

function verdictLabel(v: VerdictStatus): string {
  if (v === 'confirmed') return 'Confirmed — Ready for Scrim Brief';
  if (v === 'monitor') return 'Monitor Next Match — Single-Series Risk';
  return 'Insufficient Cross-Series Sample';
}

function formatAgentLabel(agent: string): string {
  return agent ? agent[0].toUpperCase() + agent.slice(1) : 'Unknown';
}

function formatMapLabel(map: string): string {
  return map ? map[0].toUpperCase() + map.slice(1) : map;
}

export const DrillCard: React.FC<DrillCardProps> = ({
  card,
  dropTopSeries,
  onToggleDropTopSeries,
  showSelfOverlap,
  onToggleSelfOverlap,
  isPinned,
  onTogglePin,
}) => {
  const activeHits = dropTopSeries && card.loso ? card.loso.remainingHits : card.hits;
  const activeRounds = dropTopSeries && card.loso ? card.loso.remainingRounds : card.observableRounds;
  const activeSeries = dropTopSeries && card.loso ? card.loso.remainingSeriesCount : card.seriesCount;
  const activeRate = dropTopSeries && card.loso ? card.loso.remainingRate : card.rate;
  const activeVerdict: VerdictStatus = dropTopSeries && card.loso ? card.loso.verdictAfterDrop : card.verdict;
  const totalAuditedVisible =
    dropTopSeries && card.loso ? Math.max(0, card.seriesBreakdown.length - 1) : card.seriesBreakdown.length;

  const buyLabel = card.buyTier === 'all' ? 'all buy tiers' : 'full buy';
  const dropSuffix = dropTopSeries && card.loso ? ` after excluding ${card.loso.droppedSeriesLabel}` : '';
  const detailText =
    card.lens === 'operator'
      ? `${card.teamName} equips an Operator on ${activeHits}/${activeRounds} ${card.side} full-buy rounds (${(activeRate * 100).toFixed(1)}% map-wide${dropSuffix}); primary contact zone is ${card.primaryZoneLabel}${card.operatorStats ? ` (most frequent AWPer: ${card.operatorStats.primaryOpPlayer} on ${formatAgentLabel(card.operatorStats.primaryOpAgent)})` : ''}.`
      : `On ${formatMapLabel(card.map)} (${card.side}, ${buyLabel}), ${card.teamName} records ${card.utilityCategory} utility in ${card.primaryZoneLabel} on ${activeHits}/${activeRounds} observable rounds (${(activeRate * 100).toFixed(1)}%${dropSuffix}). Most common cast: ${card.primaryAbilityLabel}${card.primaryPlayerLabel ? ` (${card.primaryPlayerLabel})` : ''}.`;

  return (
    <section className="drill-card" aria-label="Pre-Scrim Tactical Card">
      <div className="drill-top-row">
        <span className={`verdict-badge verdict-${activeVerdict}`}>
          {activeVerdict === 'confirmed' ? <ShieldCheckIcon size={15} /> : <AlertTriangleIcon size={15} />}
          <span>{verdictLabel(activeVerdict)}</span>
        </span>
        <button
          type="button"
          className={`btn btn-sm ${isPinned ? 'btn-pinned' : 'btn-primary'}`}
          onClick={onTogglePin}
        >
          <PinIcon size={14} />
          <span>{isPinned ? 'Pinned to Brief' : 'Pin to Scrim Brief'}</span>
        </button>
      </div>

      <h1 className="drill-headline">{card.headlineDrill}</h1>
      <p className="drill-detail">{detailText}</p>

      {/* Primary Observable Denominator Strip */}
      <div className="evidence-strip">
        <div className="evidence-cell">
          <span className="evidence-label">Opponent Evidence</span>
          <span className="evidence-value mono">
            {activeHits} / {activeRounds} rounds ({(activeRate * 100).toFixed(1)}%)
          </span>
          <span className="evidence-sub">
            active in <strong className="mono">{activeSeries}</strong> of{' '}
            <strong className="mono">{totalAuditedVisible}</strong> audited series
            {card.excludedUnobservableRounds > 0
              ? ` · ${card.excludedUnobservableRounds} unobservable rounds excluded`
              : ''}
          </span>
        </div>

        {card.operatorStats ? (
          <div className="evidence-cell">
            <span className="evidence-label">Verified Inventory Profile</span>
            <span className="evidence-value mono">
              {card.operatorStats.primaryOpPlayer} (
              {card.operatorStats.primaryOpAgent
                ? card.operatorStats.primaryOpAgent[0].toUpperCase() + card.operatorStats.primaryOpAgent.slice(1)
                : 'Unknown'}
              )
            </span>
            <span className="evidence-sub">
              {card.operatorStats.opKillRounds} kill rds · {card.operatorStats.openingOpKillRounds} opening kills ·{' '}
              {(card.operatorStats.opRoundWinRate * 100).toFixed(0)}% round WR
            </span>
          </div>
        ) : (
          <div className="evidence-cell">
            <span className="evidence-label">Primary Anchor &amp; Utility</span>
            <span className="evidence-value">{card.primaryZoneLabel}</span>
            <span className="evidence-sub">
              {card.primaryAbilityLabel}
              {card.primaryPlayerLabel ? ` · ${card.primaryPlayerLabel}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Killer Interactive Stress-Test: Leave-One-Series-Out */}
      <div className={`loso-box ${dropTopSeries ? 'loso-active' : ''}`}>
        <div className="loso-header">
          <div>
            <h3 className="loso-title">Robustness Stress-Test (Leave-One-Series-Out)</h3>
            <p className="loso-desc">
              {card.loso
                ? dropTopSeries
                  ? card.loso.explanation
                  : `Highest-contributing series: ${card.loso.droppedSeriesLabel}. Drop this match to test if the habit holds.`
                : 'Requires at least 2 independent series to run Leave-One-Series-Out verification.'}
            </p>
          </div>
          {card.loso && (
            <button
              type="button"
              className={`btn btn-sm ${dropTopSeries ? 'btn-warn-solid' : 'btn-outline'}`}
              onClick={onToggleDropTopSeries}
              aria-pressed={dropTopSeries}
            >
              <FilterOffIcon size={14} />
              <span>{dropTopSeries ? 'Restore Top Series' : 'Drop Top Series'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Self-Scout Overlap Toggle */}
      {card.selfOverlap && (
        <div className="overlap-box">
          <div className="overlap-header">
            <div>
              <h3 className="loso-title">Self-Scouting Collision ({card.selfOverlap.selfTeamName})</h3>
              <p className="loso-desc">{card.selfOverlap.overlapSummary}</p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${showSelfOverlap ? 'btn-confirm-solid' : 'btn-outline'}`}
              onClick={onToggleSelfOverlap}
              aria-pressed={showSelfOverlap}
            >
              <LayersIcon size={14} />
              <span>{showSelfOverlap ? 'Hide Self Layer' : `Overlay ${card.selfOverlap.selfTeamName}`}</span>
            </button>
          </div>
        </div>
      )}

      {/* Per-Series Provenance Table */}
      <div className="series-section">
        <div className="series-section-head">
          <h3>Per-Series Breakdown</h3>
          <span className="mono series-count-tag">{card.seriesBreakdown.length} series audited</span>
        </div>
        <div className="table-wrap">
          <table className="series-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Matchup</th>
                <th className="num">Hits / Obs Rds</th>
                <th className="num">Rate</th>
                <th className="num">Share</th>
              </tr>
            </thead>
            <tbody>
              {card.seriesBreakdown.slice(0, 7).map(s => {
                const isDropped = dropTopSeries && card.loso?.droppedSeriesId === s.seriesId;
                const activeShare = isDropped ? null : Math.round((s.hits / Math.max(1, activeHits)) * 100);
                return (
                  <tr key={s.seriesId} className={isDropped ? 'row-dropped' : ''}>
                    <td className="mono">{s.date}</td>
                    <td>
                      <span className="match-opp">vs {s.opponent}</span>
                      <span className="match-event">{s.event}</span>
                    </td>
                    <td className="num mono">
                      {s.hits} / {s.observableRounds}
                    </td>
                    <td className="num mono">{(s.rate * 100).toFixed(0)}%</td>
                    <td className="num mono">{activeShare === null ? '—' : `${activeShare}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
