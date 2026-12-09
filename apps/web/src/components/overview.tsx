import { useMemo, useState, type ReactNode } from 'react';
import type { AppHistory, CompetitorRow, RankRow } from '../../../../shared/api';
import { cn } from '@/lib/utils';
import { fmtNum } from '@/lib/format';
import {
  countByDay,
  EVENT_LABEL,
  pairKey,
  seriesByPair,
  visibilityByDay,
  weeklyMoves,
  type Move,
} from '@/lib/history';
import type { RequestState } from '@/hooks/use-request';
import { StoreTag } from '@/components/keyword-table';
import { AppIcon, Delta, Position } from '@/components/rank';
import { RankSparkline, ValueSparkline } from '@/components/sparkline';
import { PanelEmpty, PanelError, RowsSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

type Open = (row: { term: string; storefront: string; position: number | null }) => void;

const MOVE_LIMIT = 12;
const WEEK = 7;

function Panel({ title, hint, aside, children, className }: { title: string; hint?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col overflow-clip rounded-xl border bg-card shadow-card', className)}>
      <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-semibold">{title}</h2>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {aside ? <div className="flex items-center gap-2">{aside}</div> : null}
      </header>
      {children}
    </section>
  );
}

function Signed({ value, digits = 0, lowerIsBetter = false }: { value: number | null; digits?: number; lowerIsBetter?: boolean }) {
  if (value == null) return null;
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  if (rounded === 0) return <span className="num text-xs text-muted-foreground">no change</span>;
  const good = lowerIsBetter ? rounded < 0 : rounded > 0;
  return (
    <span className={cn('num text-xs font-medium', good ? 'text-success' : 'text-destructive')}>
      {rounded > 0 ? '+' : '−'}
      {fmtNum(Math.abs(rounded))}
    </span>
  );
}

function Kpi({ label, value, change, trend, help }: { label: string; value: ReactNode; change?: ReactNode; trend?: number[]; help: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border bg-card px-4 pt-3 shadow-card" title={help}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num text-[22px] leading-[30px] font-semibold tracking-[-0.015em] whitespace-nowrap">{value}</span>
        {change}
      </div>
      <div className="mt-auto -mx-4 pt-2 text-focus">{trend ? <ValueSparkline values={trend} /> : <div className="h-8" />}</div>
    </div>
  );
}

const weekAgo = (series: number[]) => (series.length > WEEK ? series[series.length - 1 - WEEK] : null);

function Kpis({ rows, history, stores }: { rows: RankRow[]; history: AppHistory | undefined; stores: string[] }) {
  if (!history) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
    );
  }
  const keep = (s: string) => stores.includes(s);
  const vis = visibilityByDay(history, keep);
  const top10 = countByDay(history, keep, (p) => p <= 10);
  const ranked = countByDay(history, keep, () => true);
  const moves = weeklyMoves(rows);
  const up = moves.filter((m) => m.good).length;
  const down = moves.length - up;
  const visNow = vis.at(-1) ?? 0;
  const visPrev = weekAgo(vis);
  const top10Prev = weekAgo(top10);
  const rankedPrev = weekAgo(ranked);
  const top10Now = rows.filter((r) => r.position != null && r.position <= 10).length;
  const rankedNow = rows.filter((r) => r.position != null).length;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi
        label="Visibility"
        help="Mean of 1 ÷ position across tracked keyword × store pairs, as a share of holding #1 everywhere. Trend: 30 days."
        value={visNow.toFixed(1)}
        change={<Signed value={visPrev == null ? null : visNow - visPrev} digits={1} />}
        trend={vis}
      />
      <Kpi
        label="In top 10"
        help="Pairs where the app shows in the first 10 results. Trend: 30 days."
        value={fmtNum(top10Now)}
        change={<Signed value={top10Prev == null ? null : top10Now - top10Prev} />}
        trend={top10}
      />
      <Kpi
        label="Moves this week"
        help="Pairs that changed position over 7 days, including entering or leaving the top 200."
        value={
          <>
            <span className="text-success">{up}↑</span> <span className={down ? 'text-destructive' : 'text-muted-foreground'}>{down}↓</span>
          </>
        }
        change={<span className="hidden text-xs text-muted-foreground sm:inline">of {fmtNum(rows.length)}</span>}
      />
      <Kpi
        label="Ranked"
        help="Pairs where the app appears anywhere in the top 200. Trend: 30 days."
        value={
          <>
            {fmtNum(rankedNow)}
            <span className="text-[15px] font-normal text-muted-foreground"> / {fmtNum(rows.length)}</span>
          </>
        }
        change={<Signed value={rankedPrev == null ? null : rankedNow - rankedPrev} />}
        trend={ranked}
      />
    </div>
  );
}

type MoveFilter = 'all' | 'gains' | 'losses';

function MoveRow({ move, series, onOpen }: { move: Move; series: (number | null)[] | undefined; onOpen: Open }) {
  const { row, event, good } = move;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(row)}
        className="grid h-10 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-4 text-left hover:bg-muted sm:grid-cols-[minmax(0,1fr)_auto_72px_88px_40px]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{row.term}</span>
          <StoreTag code={row.storefront} />
        </span>
        <span className="hidden sm:block">
          {event ? (
            <span className={cn('rounded-sm px-1.5 py-px text-2xs font-medium', good ? 'bg-success/12 text-success' : 'bg-destructive/10 text-destructive')}>
              {EVENT_LABEL[event]}
            </span>
          ) : null}
        </span>
        <RankSparkline positions={series} className={cn('hidden sm:inline-block', good ? 'text-success' : 'text-destructive')} />
        <span className="num text-right text-muted-foreground">
          {row.prev7 ?? '—'} → <Position value={row.position} />
        </span>
        <span className="hidden text-right sm:block">
          <Delta prev={row.prev7} position={row.position} />
        </span>
      </button>
    </li>
  );
}

function Moves({ rows, series, onOpen, onShowAll }: { rows: RankRow[]; series: Map<string, (number | null)[]>; onOpen: Open; onShowAll: () => void }) {
  const [filter, setFilter] = useState<MoveFilter>('all');
  const all = useMemo(() => weeklyMoves(rows), [rows]);
  const shown = all.filter((m) => filter === 'all' || (filter === 'gains') === m.good);
  return (
    <Panel
      title="What moved this week"
      hint="Crossing the top 10 or the top 200 first, then the biggest shifts. Open a row to see its board."
      aside={
        <div role="tablist" aria-label="Moves" className="seg">
          {(['all', 'gains', 'losses'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className="capitalize hover:text-foreground">
              {id}
            </button>
          ))}
        </div>
      }
    >
      {shown.length === 0 ? (
        <PanelEmpty title={all.length ? `No ${filter} this week` : 'Nothing moved in the last 7 days'} />
      ) : (
        <>
          <ul>
            {shown.slice(0, MOVE_LIMIT).map((m) => (
              <MoveRow key={pairKey(m.row.term, m.row.storefront)} move={m} series={series.get(pairKey(m.row.term, m.row.storefront))} onOpen={onOpen} />
            ))}
          </ul>
          {shown.length > MOVE_LIMIT ? (
            <div className="px-4 py-2">
              <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={onShowAll}>
                All {shown.length} moves in Keywords
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}

function WithinReach({ rows, series, onOpen }: { rows: RankRow[]; series: Map<string, (number | null)[]>; onOpen: Open }) {
  const near = rows
    .filter((r) => r.position != null && r.position > 10 && r.position <= 20)
    .sort((a, b) => a.position! - b.position!);
  return (
    <Panel title="One step from the top 10" hint="Positions 11–20: the cheapest wins for a metadata update.">
      {near.length === 0 ? (
        <PanelEmpty title="Nothing at 11–20 right now" />
      ) : (
        <ul>
          {near.slice(0, 8).map((r) => (
            <li key={pairKey(r.term, r.storefront)}>
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="grid h-10 w-full grid-cols-[minmax(0,1fr)_72px_64px] items-center gap-3 border-b px-4 text-left hover:bg-muted"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{r.term}</span>
                  <StoreTag code={r.storefront} />
                </span>
                <RankSparkline positions={series.get(pairKey(r.term, r.storefront))} className="text-muted-foreground" />
                <span className="num text-right">
                  <Position value={r.position} /> <span className="text-xs text-muted-foreground">−{r.position! - 10}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Competitors({ state, pairs }: { state: RequestState<CompetitorRow[]> | undefined; pairs: number }) {
  return (
    <Panel title="Who holds your boards" hint={pairs ? `Apps ranked on your ${fmtNum(pairs)} keyword × store pairs, by top-10 presence.` : 'Apps ranked on your keyword × store pairs.'}>
      {state?.error ? (
        <PanelError what="competitors" message={state.error} />
      ) : !state ? (
        <RowsSkeleton rows={6} />
      ) : !state.data?.length ? (
        <PanelEmpty title="No competitors seen yet" />
      ) : (
        <table className="w-full border-separate border-spacing-0 whitespace-nowrap">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="h-8 w-full border-b pl-4 text-left font-medium">App</th>
              <th className="h-8 border-b px-3 text-right font-medium" title="Pairs where it is in the top 10">Top 10</th>
              <th className="h-8 border-b px-3 text-right font-medium" title="Pairs where it ranks above you">Above you</th>
              <th className="h-8 border-b pr-4 text-right font-medium" title="Average 7-day move across its pairs">7d</th>
            </tr>
          </thead>
          <tbody>
            {state.data.slice(0, 8).map((c) => (
              <tr key={c.id} className="[&:last-child>td]:border-b-0">
                <td className="h-10 max-w-0 border-b pl-4" title={c.name}>
                  <span className="flex min-w-0 items-center gap-2">
                    <AppIcon src={c.icon} name={c.name} className="size-5" />
                    <span className="truncate">{c.name}</span>
                  </span>
                </td>
                <td className="num h-10 border-b px-3 text-right font-medium">{c.top10}</td>
                <td className="num h-10 border-b px-3 text-right text-muted-foreground">
                  {c.above}
                  <span className="text-xs">/{c.pairs}</span>
                </td>
                <td className="num h-10 border-b pr-4 text-right">
                  {c.delta7 == null || Math.round(c.delta7) === 0 ? (
                    <span className="text-muted-foreground">0</span>
                  ) : (
                    <span className={c.delta7 > 0 ? 'text-success' : 'text-destructive'}>
                      {c.delta7 > 0 ? '↑' : '↓'}
                      {Math.abs(Math.round(c.delta7))}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function Overview({
  rows,
  rankings,
  history,
  competitors,
  stores,
  onOpen,
  onShowAllMoves,
}: {
  rows: RankRow[];
  rankings: RequestState<RankRow[]> | undefined;
  history: RequestState<AppHistory> | undefined;
  competitors: RequestState<CompetitorRow[]> | undefined;
  stores: string[];
  onOpen: Open;
  onShowAllMoves: () => void;
}) {
  const series = useMemo(() => seriesByPair(history?.data), [history]);
  if (rankings?.error) return <PanelError what="rankings" message={rankings.error} />;
  if (rankings?.data && rows.length === 0) {
    return (
      <div className="rounded-xl border bg-card shadow-card">
        <PanelEmpty title="No positions collected yet">The cron job fills today’s snapshot a few keywords per minute. Check back soon.</PanelEmpty>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Kpis rows={rows} history={rankings?.data ? history?.data : undefined} stores={stores} />
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {rankings?.data ? <Moves rows={rows} series={series} onOpen={onOpen} onShowAll={onShowAllMoves} /> : <Skeleton className="h-96 rounded-xl" />}
        </div>
        <div className="flex flex-col gap-3 lg:col-span-5">
          <Competitors state={competitors} pairs={rows.length} />
          {rankings?.data ? <WithinReach rows={rows} series={series} onOpen={onOpen} /> : null}
        </div>
      </div>
    </div>
  );
}
