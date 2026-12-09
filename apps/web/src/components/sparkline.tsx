import { cn } from '@/lib/utils';

/**
 * Rank trend: lower position draws higher. Days outside the top 200 break the line
 * instead of being bridged, so a gap reads as "was not on the board".
 */
export function RankSparkline({
  positions,
  className,
  width = 72,
  height = 20,
}: {
  positions: (number | null)[] | undefined;
  className?: string;
  width?: number;
  height?: number;
}) {
  const values = (positions ?? []).filter((p): p is number => p != null);
  if (!positions || values.length < 2) {
    return <span className={cn('inline-block text-muted-foreground', className)} style={{ width }} aria-hidden />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 4);
  const pad = 2;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (positions.length - 1);
  const y = (p: number) => pad + ((p - min) * (height - pad * 2)) / span;

  let d = '';
  let pen = false;
  positions.forEach((p, i) => {
    if (p == null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`;
    pen = true;
  });
  const last = positions.length - 1;
  const end = positions[last];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('inline-block shrink-0 overflow-visible align-middle', className)}
      aria-hidden
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      {end != null ? <circle cx={x(last)} cy={y(end)} r={2} fill="currentColor" /> : null}
    </svg>
  );
}

/** Plain value trend for KPI cards: higher value draws higher. */
export function ValueSparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map(
    (v, i) => `${((i * width) / (values.length - 1)).toFixed(1)},${(height - 2 - ((v - min) * (height - 4)) / span).toFixed(1)}`,
  );
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={cn('h-8 w-full', className)} aria-hidden>
      <polygon points={`0,${height} ${pts.join(' ')} ${width},${height}`} fill="currentColor" opacity={0.08} />
      <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
