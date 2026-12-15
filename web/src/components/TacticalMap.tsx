import React, { useState } from 'react';
import type { MapKey, TacticalCard } from '../types';

interface TacticalMapProps {
  map: MapKey;
  allZones: Array<{ id: string; label: string; superRegion: string; u: number; v: number }>;
  card: TacticalCard;
  dropTopSeries: boolean;
  showSelfOverlap: boolean;
}

const VIEW_SIZE = 640;

function toPx(val: number): number {
  return Math.round(val * VIEW_SIZE * 10) / 10;
}

// Clean architectural tactical lane guides connecting official site callouts
const MAP_LANES: Record<MapKey, Array<[string, string]>> = {
  lotus: [
    ['lotus_a_root', 'lotus_a_main'],
    ['lotus_a_main', 'lotus_a_tree'],
    ['lotus_a_tree', 'lotus_a_site'],
    ['lotus_a_main', 'lotus_a_link'],
    ['lotus_a_link', 'lotus_b_site'],
    ['lotus_b_main', 'lotus_b_site'],
    ['lotus_b_site', 'lotus_c_link'],
    ['lotus_c_mound', 'lotus_c_main'],
    ['lotus_c_main', 'lotus_c_site'],
    ['lotus_c_link', 'lotus_c_site'],
  ],
  haven: [
    ['haven_a_long', 'haven_a_site'],
    ['haven_a_short', 'haven_a_site'],
    ['haven_a_site', 'haven_a_link'],
    ['haven_a_link', 'haven_b_site'],
    ['haven_mid_window', 'haven_mid_courtyard'],
    ['haven_mid_courtyard', 'haven_b_site'],
    ['haven_mid_courtyard', 'haven_garage'],
    ['haven_garage', 'haven_c_window'],
    ['haven_c_window', 'haven_c_site'],
    ['haven_c_long', 'haven_c_site'],
  ],
};

export const TacticalMap: React.FC<TacticalMapProps> = ({
  map,
  allZones,
  card,
  dropTopSeries,
  showSelfOverlap,
}) => {
  const [hoveredZone, setHoveredZone] = useState<string | null>(null);
  const droppedId = dropTopSeries ? card.loso?.droppedSeriesId : null;
  const zoneMap = new Map(allZones.map(z => [z.id, z]));

  const visibleVectors = droppedId
    ? card.castVectors.filter(v => v.seriesId !== droppedId)
    : card.castVectors;

  const visibleSightlines = droppedId
    ? card.sightlines.filter(s => s.seriesId !== droppedId)
    : card.sightlines;

  const hoveredBucket = card.zoneHeatmap.find(z => z.zoneId === hoveredZone);

  return (
    <div className="map-panel">
      <div className="map-header">
        <div>
          <h2 className="map-title">{map === 'lotus' ? 'Lotus' : 'Haven'} Tactical Plane</h2>
          <p className="map-subtitle">
            Calibrated GRID world coordinates · <span className="mono">{card.spatialSemantics}</span>
          </p>
        </div>
        <div className="map-badges">
          <span className="pill pill-neutral">{card.samplingBadge}</span>
          {dropTopSeries && card.loso && (
            <span className="pill pill-warn">Excluding {card.loso.droppedSeriesLabel}</span>
          )}
        </div>
      </div>

      <div className="map-canvas-wrap">
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="tactical-svg"
          role="img"
          aria-label={`${map} tactical map showing ${card.teamName} ${card.lens} patterns`}
        >
          <defs>
            <marker
              id="aimArrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#60A5FA" />
            </marker>
            <marker
              id="opArrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#F87171" />
            </marker>
          </defs>

          {/* Calibrated dark tactical slate background with coordinate reference grid */}
          <rect x="0" y="0" width={VIEW_SIZE} height={VIEW_SIZE} rx="10" fill="#0F172A" />
          {[0.2, 0.4, 0.6, 0.8].map(t => (
            <g key={t} stroke="#1E293B" strokeWidth="1">
              <line x1={toPx(t)} y1="16" x2={toPx(t)} y2={VIEW_SIZE - 16} />
              <line x1="16" y1={toPx(t)} x2={VIEW_SIZE - 16} y2={toPx(t)} />
            </g>
          ))}

          {/* Architectural lane corridors between calibrated callouts */}
          <g stroke="#334155" strokeWidth="10" strokeLinecap="round" opacity="0.45">
            {MAP_LANES[map].map(([aId, bId]) => {
              const a = zoneMap.get(aId);
              const b = zoneMap.get(bId);
              if (!a || !b) return null;
              return (
                <line
                  key={`${aId}-${bId}`}
                  x1={toPx(a.u)}
                  y1={toPx(a.v)}
                  x2={toPx(b.u)}
                  y2={toPx(b.v)}
                />
              );
            })}
          </g>

          {/* Site anchor pads */}
          {allZones
            .filter(z => z.label.endsWith('Site'))
            .map(z => (
              <g key={z.id}>
                <rect
                  x={toPx(z.u) - 34}
                  y={toPx(z.v) - 28}
                  width="68"
                  height="56"
                  rx="6"
                  fill="#1E293B"
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </g>
            ))}

          {/* Zone Density Circles */}
          {card.zoneHeatmap.map(z => {
            const isPrimary = z.zoneId === card.primaryZoneId;
            const radius = Math.max(18, Math.min(54, 18 + z.rate * 52));
            return (
              <g
                key={z.zoneId}
                onMouseEnter={() => setHoveredZone(z.zoneId)}
                onMouseLeave={() => setHoveredZone(null)}
                style={{ cursor: 'pointer' }}
              >
                <circle
                  cx={toPx(z.u)}
                  cy={toPx(z.v)}
                  r={radius}
                  fill={isPrimary ? (card.lens === 'operator' ? 'rgba(220,38,38,0.22)' : 'rgba(37,99,235,0.28)') : 'rgba(148,163,184,0.14)'}
                  stroke={isPrimary ? (card.lens === 'operator' ? '#F87171' : '#60A5FA') : '#64748B'}
                  strokeWidth={isPrimary ? '2' : '1'}
                />
                {isPrimary && (
                  <circle
                    cx={toPx(z.u)}
                    cy={toPx(z.v)}
                    r={radius + 7}
                    fill="none"
                    stroke={card.lens === 'operator' ? '#F87171' : '#93C5FD'}
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    opacity="0.7"
                  />
                )}
              </g>
            );
          })}

          {/* Aggregated Zone-Direction Cast Flows (Utility Lens) */}
          {card.lens === 'utility' &&
            visibleVectors.map((vec, i) => (
              <g key={i} opacity="0.82">
                <line
                  x1={toPx(vec.u)}
                  y1={toPx(vec.v)}
                  x2={toPx(vec.aimU)}
                  y2={toPx(vec.aimV)}
                  stroke="#60A5FA"
                  strokeWidth={Math.min(2.6, 1.3 + ((vec.count || 1) - 1) * 0.25)}
                  markerEnd="url(#aimArrow)"
                />
                <circle cx={toPx(vec.u)} cy={toPx(vec.v)} r="3.2" fill="#E0F2FE" stroke="#1D4ED8" strokeWidth="1" />
              </g>
            ))}

          {/* Operator Sightlines (Operator Lens) */}
          {card.lens === 'operator' &&
            visibleSightlines.map((sl, i) => (
              <g key={i} opacity={sl.openingKill ? 0.95 : 0.65}>
                <line
                  x1={toPx(sl.fromU)}
                  y1={toPx(sl.fromV)}
                  x2={toPx(sl.toU)}
                  y2={toPx(sl.toV)}
                  stroke={sl.openingKill ? '#F87171' : '#FBBF24'}
                  strokeWidth={sl.openingKill ? '2.2' : '1.4'}
                  markerEnd="url(#opArrow)"
                />
                <circle
                  cx={toPx(sl.fromU)}
                  cy={toPx(sl.fromV)}
                  r="4"
                  fill={sl.openingKill ? '#DC2626' : '#D97706'}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
              </g>
            ))}

          {/* Self-Scout Overlap Points (Cloud9 GC / Cloud9) */}
          {showSelfOverlap &&
            card.selfOverlap &&
            card.selfOverlap.zonePoints.map((pt, i) => (
              <circle
                key={`self-${i}`}
                cx={toPx(pt.u)}
                cy={toPx(pt.v)}
                r="4.2"
                fill="#10B981"
                fillOpacity="0.85"
                stroke="#064E3B"
                strokeWidth="1"
              />
            ))}

          {/* Callout Labels */}
          {allZones.map(z => {
            const isPrimary = z.id === card.primaryZoneId;
            return (
              <g key={`lbl-${z.id}`} pointerEvents="none">
                <text
                  x={toPx(z.u)}
                  y={toPx(z.v) - 10}
                  textAnchor="middle"
                  fill={isPrimary ? '#FFFFFF' : '#CBD5E1'}
                  fontSize={isPrimary ? '12' : '10.5'}
                  fontWeight={isPrimary ? '700' : '500'}
                  fontFamily="Fira Sans, sans-serif"
                >
                  {z.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredBucket && (
          <div className="map-tooltip" role="status">
            <strong>{hoveredBucket.label}</strong>
            <span className="mono">
              {hoveredBucket.hits} rounds ({(hoveredBucket.rate * 100).toFixed(0)}%) · {hoveredBucket.topAbility}
            </span>
          </div>
        )}
      </div>

      <div className="map-legend">
        {card.lens === 'utility' ? (
          <>
            <span className="legend-item">
              <span className="dot dot-primary" />
              Zone-Direction Flows ({visibleVectors.length} aggregated clusters)
            </span>
            <span className="legend-item">
              <span className="dot dot-zone" />
              Primary Drill Zone ({card.primaryZoneLabel})
            </span>
          </>
        ) : (
          <>
            <span className="legend-item">
              <span className="dot dot-danger" />
              Opening Operator Kill Sightline
            </span>
            <span className="legend-item">
              <span className="dot dot-warn" />
              Mid-Round Operator Sightline ({visibleSightlines.length} aggregated)
            </span>
          </>
        )}
        {showSelfOverlap && card.selfOverlap && (
          <span className="legend-item">
            <span className="dot dot-self" />
            {card.selfOverlap.selfTeamName} Overlap ({card.selfOverlap.selfHits}/{card.selfOverlap.selfObservableRounds} rds)
          </span>
        )}
      </div>
    </div>
  );
};
