import type { RankRow } from '../../../../shared/api';
import type { SortKey } from './prefs';

/** Positive = moved up the chart over 7 days. */
export function delta(prev: number | null, position: number | null): number | null {
  if (prev == null || position == null) return null;
  return prev - position;
}

export const BUCKETS = [
  { id: 'top3', label: 'Top 3', test: (p: number | null) => p != null && p <= 3 },
  { id: 'top10', label: '4–10', test: (p: number | null) => p != null && p > 3 && p <= 10 },
  { id: 'top50', label: '11–50', test: (p: number | null) => p != null && p > 10 && p <= 50 },
  { id: 'top200', label: '51–200', test: (p: number | null) => p != null && p > 50 },
  { id: 'none', label: 'Not ranked', test: (p: number | null) => p == null },
] as const;

export type BucketId = (typeof BUCKETS)[number]['id'];

export function bucketOf(position: number | null): BucketId {
  return BUCKETS.find((b) => b.test(position))!.id;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}

/** Every figure is paired with the same figure seven days earlier. */
export function summarize(rows: RankRow[]) {
  const ranked = rows.filter((r) => r.position != null);
  const comparable = rows.filter((r) => r.position != null && r.prev7 != null);
  const moves = rows.map((r) => delta(r.prev7, r.position)).filter((d): d is number => d != null);
  return {
    total: rows.length,
    ranked: ranked.length,
    rankedPrev: rows.filter((r) => r.prev7 != null).length,
    top10: rows.filter((r) => r.position != null && r.position <= 10).length,
    top10Prev: rows.filter((r) => r.prev7 != null && r.prev7 <= 10).length,
    avg: mean(comparable.map((r) => r.position!)),
    avgPrev: mean(comparable.map((r) => r.prev7!)),
    up: moves.filter((d) => d > 0).length,
    down: moves.filter((d) => d < 0).length,
  };
}

type Sortable = Pick<RankRow, 'term' | 'storefront' | 'position'> & { prev7?: number | null; top5?: number };

const byText = (a: Sortable, b: Sortable) =>
  a.term.localeCompare(b.term) || a.storefront.localeCompare(b.storefront);

const COMPARE: Record<SortKey, (a: Sortable, b: Sortable) => number> = {
  keyword: byText,
  store: (a, b) => a.storefront.localeCompare(b.storefront) || a.term.localeCompare(b.term),
  position: (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || byText(a, b),
  delta: (a, b) =>
    (delta(b.prev7 ?? null, b.position) ?? -Infinity) - (delta(a.prev7 ?? null, a.position) ?? -Infinity) || byText(a, b),
  top5: (a, b) => (b.top5 ?? 0) - (a.top5 ?? 0) || byText(a, b),
};

export function filterAndSort<T extends Sortable>(
  rows: T[],
  query: string,
  sort: SortKey,
  bucket: BucketId | null,
): T[] {
  const q = query.trim().toLowerCase();
  return rows
    .filter((r) => !q || r.term.toLowerCase().includes(q) || r.storefront.toLowerCase().includes(q))
    .filter((r) => !bucket || bucketOf(r.position) === bucket)
    .sort(COMPARE[sort]);
}

export const sortDirection = (sort: SortKey) =>
  sort === 'delta' || sort === 'top5' ? 'descending' : 'ascending';
