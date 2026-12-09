import type { AppHistory, RankRow } from '../../../../shared/api';
import { delta } from './ranks';

export const pairKey = (term: string, storefront: string) => `${term}|${storefront}`;

export function seriesByPair(history: AppHistory | undefined): Map<string, (number | null)[]> {
  return new Map((history?.rows ?? []).map((r) => [pairKey(r.term, r.storefront), r.positions]));
}

// 1/position puts #1 at full weight and #10 at a tenth: close to how search clicks fall off by rank.
const weight = (p: number | null) => (p == null ? 0 : 1 / p);

/** Share of the best possible visibility (every pair at #1), 0–100, one value per day. */
export function visibilityByDay(history: AppHistory, keep: (storefront: string) => boolean): number[] {
  const rows = history.rows.filter((r) => keep(r.storefront));
  if (!rows.length) return history.dates.map(() => 0);
  return history.dates.map((_, i) => (100 * rows.reduce((sum, r) => sum + weight(r.positions[i]), 0)) / rows.length);
}

export function countByDay(history: AppHistory, keep: (storefront: string) => boolean, test: (p: number) => boolean): number[] {
  const rows = history.rows.filter((r) => keep(r.storefront));
  return history.dates.map((_, i) => rows.filter((r) => r.positions[i] != null && test(r.positions[i]!)).length);
}

export type EventKind = 'entered-top10' | 'left-top10' | 'new' | 'dropped';

export const EVENT_LABEL: Record<EventKind, string> = {
  'entered-top10': 'Entered top 10',
  'left-top10': 'Left top 10',
  new: 'New in top 200',
  dropped: 'Fell out of top 200',
};

/** Threshold crossings over 7 days: the moves that change what a searcher sees, not just a number. */
export function eventOf(prev: number | null, position: number | null): EventKind | null {
  if (prev == null && position != null) return 'new';
  if (prev != null && position == null) return 'dropped';
  if (prev == null || position == null) return null;
  if (prev > 10 && position <= 10) return 'entered-top10';
  if (prev <= 10 && position > 10) return 'left-top10';
  return null;
}

export interface Move {
  row: RankRow;
  delta: number | null;
  event: EventKind | null;
  good: boolean;
}

/** Rows that changed over 7 days, threshold crossings first, then by size of the move. */
export function weeklyMoves(rows: RankRow[]): Move[] {
  return rows
    .map((row) => {
      const d = delta(row.prev7, row.position);
      const event = eventOf(row.prev7, row.position);
      const good = event ? event === 'new' || event === 'entered-top10' : (d ?? 0) > 0;
      return { row, delta: d, event, good };
    })
    .filter((m) => m.event || (m.delta != null && m.delta !== 0))
    .sort((a, b) => Number(!!b.event) - Number(!!a.event) || Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0));
}
