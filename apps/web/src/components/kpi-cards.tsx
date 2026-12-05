import { cn } from '@/lib/utils';
import { fmtNum } from '@/lib/format';
import type { summarize } from '@/lib/ranks';
import { Skeleton } from '@/components/ui/skeleton';

type Summary = ReturnType<typeof summarize>;

function Change({ value, lowerIsBetter = false, unit = '' }: { value: number | null; lowerIsBetter?: boolean; unit?: string }) {
  if (value == null) return <span className="text-muted-foreground">no 7-day history yet</span>;
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return <span className="text-muted-foreground">unchanged vs 7 days ago</span>;
  const good = lowerIsBetter ? rounded < 0 : rounded > 0;
  return (
    <span>
      <span className={cn('num font-medium', good ? 'text-success' : 'text-destructive')}>
        {rounded > 0 ? '+' : '−'}
        {fmtNum(Math.abs(rounded))}
        {unit}
      </span>{' '}
      <span className="text-muted-foreground">vs 7 days ago</span>
    </span>
  );
}

function Kpi({ label, value, foot }: { label: string; value: string; foot: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="num font-heading text-3xl font-semibold tracking-tight">{value}</span>
      <span className="text-xs">{foot}</span>
    </div>
  );
}

export function KpiCards({ summary, configured }: { summary: Summary | null; configured: number }) {
  if (!summary) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[106px] rounded-lg" />
        ))}
      </div>
    );
  }
  const s = summary;
  const hasPrev = s.rankedPrev > 0;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi
        label="In top 10"
        value={fmtNum(s.top10)}
        foot={<Change value={hasPrev ? s.top10 - s.top10Prev : null} />}
      />
      <Kpi
        label="Average position"
        value={s.avg == null ? '—' : fmtNum(Math.round(s.avg))}
        foot={<Change value={s.avg != null && s.avgPrev != null ? s.avg - s.avgPrev : null} lowerIsBetter />}
      />
      <Kpi
        label="Moved in 7 days"
        value={fmtNum(s.up + s.down)}
        foot={
          <span>
            <span className="num font-medium text-success">{s.up} up</span>
            <span className="text-muted-foreground"> · </span>
            <span className={cn('num font-medium', s.down ? 'text-destructive' : 'text-muted-foreground')}>
              {s.down} down
            </span>
          </span>
        }
      />
      <Kpi
        label="Ranked in top 200"
        value={fmtNum(s.ranked)}
        foot={
          <span className="text-muted-foreground">
            of {fmtNum(s.total)} collected · {fmtNum(configured)} configured
          </span>
        }
      />
    </div>
  );
}
