import { useState } from 'react';
import type { BoardHistory } from '../../../../shared/api';
import { fmtDay } from '@/lib/format';
import { cn } from '@/lib/utils';

const W = 400;
const H = 168;
const PAD = { top: 8, right: 8, bottom: 18, left: 24 };
const RIVALS = 5;
// Neutral greys for rivals so the selected app, in the focus colour, stays the only accent.
const RIVAL_TONES = ['oklch(0.55 0 0)', 'oklch(0.62 0 0)', 'oklch(0.68 0 0)', 'oklch(0.73 0 0)', 'oklch(0.78 0 0)'];

/** Positions of the board's leaders over time; #1 at the top, gaps where an app was outside the top 200. */
export function BoardChart({ history, myAppId }: { history: BoardHistory; myAppId: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const { dates } = history;
  const mine = history.rows.find((r) => r.id === myAppId);
  const lines = [...history.rows.filter((r) => r.id !== myAppId).slice(0, RIVALS), ...(mine ? [mine] : [])];
  const values = lines.flatMap((l) => l.positions).filter((p): p is number => p != null);
  if (dates.length < 2 || !values.length) return null;

  const max = Math.max(10, ...values);
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / (dates.length - 1);
  const y = (p: number) => PAD.top + ((p - 1) * (H - PAD.top - PAD.bottom)) / (max - 1);
  const path = (positions: (number | null)[]) => {
    let d = '';
    let pen = false;
    positions.forEach((p, i) => {
      if (p == null) return void (pen = false);
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const ticks = [1, 10, ...(max > 50 ? [50] : []), ...(max > 100 ? [100] : [])].filter((t) => t <= max);
  const tone = (id: string, i: number) => (id === myAppId ? 'var(--focus)' : RIVAL_TONES[i]);

  return (
    <figure className="border-b px-[18px] pt-3 pb-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Positions over the last 30 days">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === 10 ? undefined : '2 3'} />
            <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-muted-foreground text-[10px]">
              {t}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 4} className="fill-muted-foreground text-[10px]">
          {fmtDay(dates[0])}
        </text>
        <text x={W - PAD.right} y={H - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
          {fmtDay(dates.at(-1)!)}
        </text>
        {lines.map((l, i) => (
          <path
            key={l.id}
            d={path(l.positions)}
            fill="none"
            stroke={tone(l.id, i)}
            strokeWidth={l.id === myAppId || hover === l.id ? 2.25 : 1.25}
            opacity={hover && hover !== l.id ? 0.25 : 1}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {lines.map((l, i) => (
          <span
            key={l.id}
            className={cn('flex max-w-40 items-center gap-1.5', l.id === myAppId && 'font-medium text-foreground')}
            onMouseEnter={() => setHover(l.id)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: tone(l.id, i) }} />
            <span className="truncate">{l.id === myAppId ? 'You' : l.name}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
