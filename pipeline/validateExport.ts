import fs from 'node:fs';
import path from 'node:path';
import type { ScrimCardDataset } from './types.ts';

const FORBIDDEN_KEYS = new Set([
  'events',
  'sequenceNumber',
  'correlationId',
  'seriesState',
  'seriesStateDelta',
  'frame_before',
  'frame_after',
  'occurredAt',
  'occurred_at',
  'grid_event_id',
  'inventory',
  'items',
  'loadoutValue',
  'roundNumber',
  'gameId',
  'playerId',
  'worldX',
  'worldY',
  'worldZ',
  'timestamp',
  'playerName',
]);

export function validateDatasetAllowlist(dataset: ScrimCardDataset): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!dataset || typeof dataset !== 'object') {
    return { ok: false, errors: ['Dataset is not an object'] };
  }

  // Deep scan for forbidden raw GRID fields
  const walk = (node: unknown, keyPath: string) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) walk(node[i], `${keyPath}[${i}]`);
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) {
        errors.push(`Forbidden raw GRID field "${k}" detected at ${keyPath}.${k}`);
      }
      walk(v, `${keyPath}.${k}`);
    }
  };
  walk(dataset, 'root');

  if (!Array.isArray(dataset.cards) || dataset.cards.length === 0) {
    errors.push('Dataset must contain at least one aggregated TacticalCard');
  }

  for (const card of dataset.cards || []) {
    if (card.hits > card.observableRounds) {
      errors.push(`Card ${card.id}: hits (${card.hits}) exceeds observableRounds (${card.observableRounds})`);
    }
    if (card.rate < 0 || card.rate > 1.0001) {
      errors.push(`Card ${card.id}: invalid rate ${card.rate}`);
    }
    if (Array.isArray(card.castVectors) && card.castVectors.length > 100) {
      errors.push(`Card ${card.id}: castVectors exceeds 100-item visualization cap`);
    }
    if (Array.isArray(card.sightlines) && card.sightlines.length > 40) {
      errors.push(`Card ${card.id}: sightlines exceeds 40-item visualization cap`);
    }
  }

  return { ok: errors.length === 0, errors };
}

// CLI execution when run directly via `npm run verify-export`
const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('validateExport.ts');
if (isMain) {
  const target = path.resolve(process.cwd(), 'web/public/data/scrimcard_aggregates.json');
  if (!fs.existsSync(target)) {
    console.error(`FAIL: Export file not found at ${target}`);
    process.exit(1);
  }
  const stat = fs.statSync(target);
  if (stat.size > 4 * 1024 * 1024) {
    console.error(`FAIL: Export file too large (${stat.size} bytes > 4MB cap)`);
    process.exit(1);
  }
  const dataset = JSON.parse(fs.readFileSync(target, 'utf8')) as ScrimCardDataset;
  const res = validateDatasetAllowlist(dataset);
  if (!res.ok) {
    console.error('FAIL: Export allowlist validation errors:\n' + res.errors.join('\n'));
    process.exit(1);
  }
  console.log(`PASS: Export validated (${dataset.cards.length} cards, ${(stat.size / 1024).toFixed(1)} KB, zero raw GRID fields).`);
}
