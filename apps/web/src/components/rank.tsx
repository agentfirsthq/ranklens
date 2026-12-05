import { cn } from '@/lib/utils';
import { initials } from '@/lib/format';
import { delta } from '@/lib/ranks';

export function Position({ value, className }: { value: number | null; className?: string }) {
  if (value == null) return <span className={cn('text-muted-foreground', className)}>—</span>;
  return (
    <span
      className={cn(
        'num font-medium',
        value <= 10 ? 'text-success' : value > 50 && 'text-muted-foreground',
        className,
      )}
    >
      {value}
    </span>
  );
}

export function Delta({ prev, position }: { prev: number | null; position: number | null }) {
  const value = delta(prev, position);
  if (value == null) return <span className="text-muted-foreground">—</span>;
  if (value === 0) return <span className="num text-muted-foreground">0</span>;
  const up = value > 0;
  return (
    <span
      className={cn('num font-medium', up ? 'text-success' : 'text-destructive')}
      aria-label={`${up ? 'up' : 'down'} ${Math.abs(value)}`}
    >
      {up ? '↑' : '↓'}
      {Math.abs(value)}
    </span>
  );
}

export function AppIcon({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const base = cn('size-4 shrink-0 rounded-[22%] ring-1 ring-border', className);
  return src ? (
    <img className={base} src={src} alt="" loading="lazy" />
  ) : (
    <span className={cn(base, 'grid place-items-center bg-muted text-[8px] font-semibold text-muted-foreground')}>
      {initials(name)}
    </span>
  );
}
