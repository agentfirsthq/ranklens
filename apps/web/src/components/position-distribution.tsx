import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BUCKETS, bucketOf, type BucketId } from '@/lib/ranks';
import { Button } from '@/components/ui/button';

const COLOR: Record<BucketId, string> = {
  top3: 'bg-chart-1',
  top10: 'bg-chart-2',
  top50: 'bg-chart-3',
  top200: 'bg-chart-4',
  none: 'bg-chart-5',
};

/** Where the app sits today across all visible keyword × storefront pairs; a bucket filters the table. */
export function PositionDistribution({
  positions,
  active,
  onSelect,
}: {
  positions: (number | null)[];
  active: BucketId | null;
  onSelect: (bucket: BucketId | null) => void;
}) {
  const counts = Object.fromEntries(BUCKETS.map((b) => [b.id, 0])) as Record<BucketId, number>;
  for (const p of positions) counts[bucketOf(p)] += 1;
  const total = positions.length;

  return (
    <section aria-labelledby="dist-title" className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h2 id="dist-title" className="text-base font-semibold">
          Where you rank
        </h2>
        <span className="text-sm text-muted-foreground">today, {total} keyword × storefront pairs</span>
        {active ? (
          <Button variant="ghost" size="sm" className="ml-auto h-7" onClick={() => onSelect(null)}>
            <X /> Clear filter
          </Button>
        ) : null}
      </div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        {total > 0 &&
          BUCKETS.filter((b) => counts[b.id] > 0).map((b) => (
            <div
              key={b.id}
              className={cn(COLOR[b.id], 'transition-opacity', active && active !== b.id && 'opacity-25')}
              style={{ width: `${(counts[b.id] / total) * 100}%` }}
            />
          ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-1">
        {BUCKETS.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              aria-pressed={active === b.id}
              disabled={counts[b.id] === 0}
              onClick={() => onSelect(active === b.id ? null : b.id)}
              className={cn(
                'flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50',
                active === b.id && 'bg-accent',
              )}
            >
              <span className={cn('size-2.5 rounded-sm', COLOR[b.id], b.id === 'none' && 'ring-1 ring-border')} />
              <span className="text-muted-foreground">{b.label}</span>
              <span className="num font-medium">{counts[b.id]}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
