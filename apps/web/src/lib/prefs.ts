export type Density = 'comfortable' | 'compact';
export type SortKey = 'keyword' | 'store' | 'position' | 'delta' | 'top5';

export interface Preferences {
  density: Density;
  /** Visible storefronts; empty means all. */
  stores: string[];
  sort: Record<Tab, SortKey>;
}

export type Tab = 'rankings' | 'opportunities';

const KEY = 'ranklens.prefs.v2';

export const DEFAULT_PREFS: Preferences = {
  density: 'comfortable',
  stores: [],
  sort: { rankings: 'keyword', opportunities: 'top5' },
};

const RANKING_SORTS: SortKey[] = ['keyword', 'store', 'position', 'delta'];
const OPPORTUNITY_SORTS: SortKey[] = ['keyword', 'store', 'position', 'top5'];

const pick = (value: unknown, allowed: SortKey[], fallback: SortKey): SortKey =>
  allowed.includes(value as SortKey) ? (value as SortKey) : fallback;

export function loadPrefs(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Preferences>;
    return {
      density: raw.density === 'compact' ? 'compact' : 'comfortable',
      stores: Array.isArray(raw.stores) ? raw.stores.filter((s) => typeof s === 'string') : [],
      sort: {
        rankings: pick(raw.sort?.rankings, RANKING_SORTS, DEFAULT_PREFS.sort.rankings),
        opportunities: pick(raw.sort?.opportunities, OPPORTUNITY_SORTS, DEFAULT_PREFS.sort.opportunities),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Preferences stay in memory when storage is blocked.
  }
}
