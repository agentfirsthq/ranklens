const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const fmtNum = (value: number) => number.format(value);

/** Snapshot dates are UTC calendar days (YYYY-MM-DD). */
export const fmtDay = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`));

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
}
