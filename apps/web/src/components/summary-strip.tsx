import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { fmtNum } from '@/lib/format';
import { BUCKETS, bucketOf, type BucketId, type summarize } from '@/lib/ranks';
import { Skeleton } from '@/components/ui/skeleton';

type Summary = ReturnType<typeof summarize>;

function Change({ value, lowerIsBetter = false }: { value: number | null; lowerIsBetter?: boolean }) {
  if (value == null) return null;
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return null;
  const good = lowerIsBetter ? rounded < 0 : rounded > 0;
  return (
    <span className={cn('num', good ? 'text-success' : 'text-destructive')} title="vs 7 days ago">
      {rounded > 0 ? '+' : '−'}
      {fmtNum(Math.abs(rounded))}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </span>
  );
}

/** Today's numbers for the visible keyword × storefront pairs; a bucket chip filters the table. */
export function SummaryStrip({
  summary,
  positions,
  configured,
  bucket,
  onBucket,
}: {
  summary: Summary | null;
  positions: (number | null)[];
  configured: number;
  bucket: BucketId | null;
  onBucket: (bucket: BucketId | null) => void;
}) {
  if (!summary) return <Skeleton className="h-[42px] rounded-xl" />;
  const s = summary;
  const counts = Object.fromEntries(BUCKETS.map((b) => [b.id, 0])) as Record<BucketId, number>;
  for (const p of positions) counts[bucketOf(p)] += 1;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border bg-card px-3.5 py-2 shadow-card">
      <Stat label="Top 10">
        <b className="num font-semibold">{fmtNum(s.top10)}</b>
        <Change value={s.rankedPrev > 0 ? s.top10 - s.top10Prev : null} />
      </Stat>
      <Stat label="Avg position">
        <b className="num font-semibold">{s.avg == null ? '—' : fmtNum(Math.round(s.avg))}</b>
        <Change value={s.avg != null && s.avgPrev != null ? s.avg - s.avgPrev : null} lowerIsBetter />
      </Stat>
      <Stat label="Moved 7d">
        <b className="num font-semibold">{fmtNum(s.up + s.down)}</b>
        <span className="num text-success">{s.up}↑</span>
        <span className={cn('num', s.down ? 'text-destructive' : 'text-muted-foreground')}>{s.down}↓</span>
      </Stat>
      <Stat label="Ranked">
        <b className="num font-semibold">{fmtNum(s.ranked)}</b>
        <span className="num text-muted-foreground" title={`${fmtNum(configured)} configured`}>
          / {fmtNum(s.total)}
        </span>
      </Stat>
      <ul className="flex flex-wrap gap-1 sm:ml-auto" aria-label="Filter by position">
        {BUCKETS.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              aria-pressed={bucket === b.id}
              disabled={counts[b.id] === 0}
              onClick={() => onBucket(bucket === b.id ? null : b.id)}
              className={cn(
                'inline-flex h-6 items-center gap-1.5 rounded-sm border bg-card px-2 text-xs disabled:opacity-40',
                bucket === b.id ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              <span className={bucket === b.id ? undefined : 'text-muted-foreground'}>{b.label}</span>
              <span className="num font-medium">{counts[b.id]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
