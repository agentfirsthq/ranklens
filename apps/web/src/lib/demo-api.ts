// Mock of `api` for the static demo build (`pnpm build:demo`); same shape as lib/api.ts.
// Data is deterministic per app/keyword/storefront so screenshots are reproducible.
import type {
  AppItem,
  AppKeyword,
  BoardRow,
  CompetitorRow,
  MoverRow,
  OppRow,
  RankRow,
  StatusResponse,
  Storefront,
} from '../../../../shared/api';
import { ApiError, type api as realApi } from './api';

export { ApiError };

// The demo has no Worker behind it, so edits always succeed and live until reload.
export const adminToken = { get: () => 'demo', set: (_token: string) => {} };

const STOREFRONTS = ['US', 'GB', 'DE', 'FR', 'JP'];
const BOARD_SIZE = 200;
const TODAY = new Date().toISOString().slice(0, 10);

const APPS = [
  {
    id: '6448123456',
    name: 'Habit Loop: Daily Streak Tracker',
    developer: 'North Studio',
    keywords: [
      'habit tracker', 'daily planner', 'routine planner', 'streak tracker', 'goal tracker',
      'morning routine', 'productivity planner', 'self care tracker', 'journal', 'mood tracker',
      'weekly planner', 'habit builder', 'discipline tracker', 'focus timer',
    ],
  },
  {
    id: '6451237890',
    name: 'Focus Atlas',
    developer: 'Atlas Labs',
    keywords: [
      'focus timer', 'pomodoro timer', 'deep work', 'study timer', 'productivity timer',
      'adhd focus', 'time blocking', 'work timer', 'concentration', 'flow timer',
      'study planner', 'distraction blocker',
    ],
  },
  {
    id: '6449988776',
    name: 'Sleep Tide',
    developer: 'Tide Audio',
    keywords: [
      'sleep sounds', 'white noise', 'sleep tracker', 'rain sounds', 'meditation', 'sleep timer',
      'calm', 'bedtime stories', 'snoring', 'sleep cycle', 'relaxing sounds', 'dream journal',
    ],
  },
  {
    id: '6455001122',
    name: 'Macro Mate',
    developer: 'Mate Health',
    keywords: [
      'calorie tracker', 'macro tracker', 'food diary', 'nutrition tracker', 'meal planner',
      'protein tracker', 'diet tracker', 'fasting timer', 'water tracker', 'barcode scanner',
      'weight tracker', 'recipe manager',
    ],
  },
];

const COMPETITORS = [
  'Streaks', 'Done', 'Fabulous', 'Habitica', 'Loop Habit Tracker', 'Everyday', 'Routinery',
  'HabitNow', 'Tally', 'Way of Life', 'Productive', 'Habitify', 'HabitMinder', 'Strides',
  'Coach.me', 'Momentum', 'Focus To-Do', 'Forest', 'Pomofocus', 'Session', 'Be Focused',
  'Flow', 'RescueTime', 'Toggl Track', 'Clockify', 'Structured', 'Tiimo', 'Sunsama',
  'Things 3', 'Todoist', 'TickTick', 'Notion', 'Obsidian', 'Bear', 'Day One', 'Headspace',
  'Calm', 'Insight Timer', 'Sleep Cycle', 'Pillow', 'AutoSleep', 'SnoreLab', 'Rain Rain',
  'White Noise', 'BetterSleep', 'MyFitnessPal', 'Lose It!', 'MacroFactor', 'Cronometer',
  'Yazio', 'Lifesum', 'Noom', 'Zero', 'Fastic', 'WaterMinder', 'Happy Scale', 'Strong',
  'Hevy', 'Strava', 'AllTrails', 'TripIt', 'Wanderlog', 'Roadtrippers', 'Sygic',
];

// Suffixes stretch the competitor list past BOARD_SIZE while keeping every name unique.
const VARIANTS = ['', ' Pro', ' Lite', ' Plus', ' Daily'];

// FNV-1a: a stable 32-bit seed from any string.
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

// mulberry32 PRNG.
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), 250 + Math.random() * 350));

const findApp = (id: string) => APPS.find((a) => a.id === id) ?? APPS[0];

const TARGETS = new Map<string, AppKeyword[]>(
  APPS.map((app) => [app.id, app.keywords.map((term) => ({ term, storefronts: [...STOREFRONTS] }))]),
);
const targetsOf = (appId: string) => TARGETS.get(findApp(appId).id) ?? [];
const pairs = (appId: string, country?: string) =>
  targetsOf(appId).flatMap(({ term, storefronts }) =>
    storefronts.filter((s) => !country || s === country.toUpperCase()).map((storefront) => ({ term, storefront })),
  );

function normalize(term: unknown): string {
  const t = String(term ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (t.length > 100) throw new ApiError('Keyword is longer than 100 characters', 400);
  return t;
}

function codes(raw: unknown[]): string[] {
  const list = [...new Set(raw.map((c) => String(c).trim().toUpperCase()))];
  const bad = list.find((c) => !/^[A-Z]{2}$/.test(c));
  if (bad !== undefined) throw new ApiError(`Storefront must be a two-letter country code: "${bad}"`, 400);
  return list;
}

function edit(appId: string, change: (list: AppKeyword[]) => AppKeyword[]): Promise<AppKeyword[]> {
  try {
    const id = findApp(appId).id;
    const next = change(targetsOf(id).map((k) => ({ ...k, storefronts: [...k.storefronts] })))
      .filter((k) => k.storefronts.length)
      .sort((a, b) => a.term.localeCompare(b.term));
    TARGETS.set(id, next);
    return delay(next);
  } catch (error) {
    return delay(null).then(() => Promise.reject(error));
  }
}

const tracks = (appId: string, term: string) => targetsOf(appId).some((k) => k.term === term);

function positionOf(appId: string, term: string, store: string): { position: number | null; prev7: number | null } {
  const r = rng(hash(`${appId}|${term}|${store}`));
  const roll = r();
  if (roll < 0.18) return { position: null, prev7: r() < 0.3 ? 120 + Math.floor(r() * 80) : null };
  const position = roll < 0.45 ? 1 + Math.floor(r() * 10) : roll < 0.75 ? 11 + Math.floor(r() * 40) : 51 + Math.floor(r() * 150);
  const drift = Math.round((r() - 0.45) * Math.min(30, position));
  const prev7 = r() < 0.1 ? null : Math.max(1, Math.min(BOARD_SIZE, position + drift));
  return { position, prev7 };
}

function board(term: string, store: string): BoardRow[] {
  const r = rng(hash(`board|${term}|${store}`));
  const rows = COMPETITORS.flatMap((name) => VARIANTS.map((suffix) => `${name}${suffix}`))
    .map((name) => ({ id: `c${hash(name)}`, name, key: r() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, BOARD_SIZE)
    .map(({ id, name }) => ({ id, name }));
  // Ascending order so each insert lands at its own position without shifting earlier ones.
  const mine = APPS.filter((app) => tracks(app.id, term))
    .map((app) => ({ app, position: positionOf(app.id, term, store).position }))
    .filter((m): m is { app: (typeof APPS)[number]; position: number } => m.position != null)
    .sort((a, b) => a.position - b.position);
  for (const { app, position } of mine) rows.splice(position - 1, 0, { id: app.id, name: app.name });
  const today = rows.slice(0, BOARD_SIZE).map((row, i) => ({ ...row, icon: null, position: i + 1, prev7: null as number | null }));
  for (const row of today) {
    const mine = APPS.find((a) => a.id === row.id);
    const p = mine ? positionOf(mine.id, term, store).prev7 : r() < 0.08 ? null : Math.max(1, Math.min(BOARD_SIZE, row.position + Math.round((r() - 0.5) * 24)));
    row.prev7 = p;
  }
  return today;
}

const HISTORY_DAYS = 30;
const DATES = Array.from({ length: HISTORY_DAYS }, (_, i) =>
  new Date(Date.parse(`${TODAY}T00:00:00Z`) - (HISTORY_DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10),
);
const WEEK_AGO = HISTORY_DAYS - 8;

/** A 30-day path that lands exactly on `prev7` a week ago and on `position` today. */
function walk(seed: string, position: number | null, prev7: number | null): (number | null)[] {
  const r = rng(hash(`walk|${seed}`));
  const out: (number | null)[] = Array(HISTORY_DAYS).fill(null);
  const jitter = (base: number) => Math.round((r() - 0.5) * Math.max(1.5, base * 0.12));
  const clamp = (v: number) => (v > BOARD_SIZE ? null : Math.max(1, v));
  const cut = 1 + Math.floor(r() * 6);
  for (let i = WEEK_AGO; i < HISTORY_DAYS; i++) {
    const t = (i - WEEK_AGO) / 7;
    if (prev7 != null && position != null) out[i] = clamp(Math.round(prev7 + (position - prev7) * t) + (t > 0 && t < 1 ? jitter(position) : 0));
    else if (position != null) out[i] = i >= HISTORY_DAYS - cut ? clamp(position + (i < HISTORY_DAYS - 1 ? jitter(position) : 0)) : null;
    else if (prev7 != null) out[i] = i < WEEK_AGO + cut ? clamp(prev7 + (i > WEEK_AGO ? jitter(prev7) : 0)) : null;
  }
  for (let i = WEEK_AGO - 1; i >= 0; i--) {
    const next = out[i + 1];
    out[i] = next == null ? null : clamp(next + jitter(next));
  }
  return out;
}

export const api: typeof realApi = {
  history: (appId, country) => {
    const app = findApp(appId);
    const rows = pairs(app.id, country).map(({ term, storefront }) => {
      const { position, prev7 } = positionOf(app.id, term, storefront);
      return { term, storefront, positions: walk(`${app.id}|${term}|${storefront}`, position, prev7) };
    });
    return delay({ dates: DATES, rows });
  },

  boardHistory: (term, country, appId) => {
    const store = country.toUpperCase();
    const rows = board(term, store)
      .filter((row) => row.position <= 10 || row.id === appId)
      .map((row) => ({
        id: row.id,
        name: row.name,
        icon: row.icon,
        positions: walk(APPS.some((a) => a.id === row.id) ? `${row.id}|${term}|${store}` : `${row.id}|${term}|${store}|board`, row.position, row.prev7),
      }));
    return delay({ dates: DATES, rows });
  },

  competitors: (appId, country) => {
    const app = findApp(appId);
    const mine = new Set(APPS.map((a) => a.id));
    const acc = new Map<string, CompetitorRow & { sum: number; moves: number[] }>();
    for (const { term, storefront } of pairs(app.id, country)) {
      const my = positionOf(app.id, term, storefront).position ?? Infinity;
      for (const row of board(term, storefront)) {
        if (mine.has(row.id)) continue;
        const c = acc.get(row.id) ?? { id: row.id, name: row.name, icon: null, pairs: 0, top10: 0, above: 0, avg: 0, delta7: null, sum: 0, moves: [] };
        c.pairs += 1;
        c.sum += row.position;
        if (row.position <= 10) c.top10 += 1;
        if (row.position < my) c.above += 1;
        if (row.prev7 != null) c.moves.push(row.prev7 - row.position);
        acc.set(row.id, c);
      }
    }
    const rows: CompetitorRow[] = [...acc.values()]
      .map(({ sum, moves, ...c }) => ({
        ...c,
        avg: Math.round((sum / c.pairs) * 10) / 10,
        delta7: moves.length ? Math.round((moves.reduce((s, m) => s + m, 0) / moves.length) * 10) / 10 : null,
      }))
      .sort((a, b) => b.top10 - a.top10 || b.above - a.above || a.avg - b.avg)
      .slice(0, 20);
    return delay(rows);
  },


  apps: () =>
    delay<AppItem[]>(
      APPS.map(({ id, name, developer }) => {
        const list = targetsOf(id);
        const used = [...new Set(list.flatMap((k) => k.storefronts))].sort();
        return {
          id, name, developer, icon: '', keywords: list.length,
          storefronts: used.map((code) => ({ code, keywords: list.filter((k) => k.storefronts.includes(code)).length })),
        };
      }),
    ),

  storefronts: () =>
    delay<Storefront[]>(
      [...new Set(APPS.flatMap((app) => targetsOf(app.id).flatMap((k) => k.storefronts)))].sort().map((code) => ({ code })),
    ),

  status: () => {
    const total = new Set(APPS.flatMap((app) => pairs(app.id).map((p) => `${p.term}|${p.storefront}`))).size;
    const pending = Math.round(total * 0.06);
    return delay<StatusResponse>({ date: TODAY, total, complete: total - pending, pending, rpm: 2, retentionDays: 730 });
  },

  rankings: (appId, country) => {
    const app = findApp(appId);
    const rows: RankRow[] = pairs(app.id, country).map(({ term, storefront }) => {
      const { position, prev7 } = positionOf(app.id, term, storefront);
      return { term, storefront, date: TODAY, position, prev7, above: position ? position - 1 : BOARD_SIZE };
    });
    return delay(rows);
  },

  opportunities: (appId, country) => {
    const app = findApp(appId);
    const rows: OppRow[] = pairs(app.id, country)
      .map(({ term, storefront }) => {
        const { position } = positionOf(app.id, term, storefront);
        const top5 = board(term, storefront).slice(0, 5).filter((row) => row.id !== app.id).length;
        return { term, storefront, position, top5 };
      })
      .filter((row) => row.position == null || row.position > 10);
    return delay(rows);
  },

  keywords: (appId) => delay(targetsOf(appId)),

  checkToken: () => delay({ ok: true as const }),

  addKeywords: (appId, terms, storefronts) =>
    edit(appId, (list) => {
      const add = [...new Set(terms.map(normalize).filter(Boolean))];
      const stores = codes(storefronts);
      if (!stores.length) throw new ApiError('Pick at least one storefront', 400);
      if (!add.length) throw new ApiError('Type at least one keyword', 400);
      for (const term of add) {
        const found = list.find((k) => k.term === term);
        if (found) found.storefronts = [...new Set([...found.storefronts, ...stores])].sort();
        else list.push({ term, storefronts: [...stores].sort() });
      }
      return list;
    }),

  updateKeyword: (appId, previous, next) =>
    edit(appId, (list) => {
      const term = normalize(next.term);
      if (!term) throw new ApiError("Keyword can't be empty", 400);
      const stores = codes(next.storefronts);
      if (!stores.length) throw new ApiError('Pick at least one storefront, or delete the keyword', 400);
      const merged = list.find((k) => k.term === term && term !== previous)?.storefronts ?? [];
      const rest = list.filter((k) => k.term !== previous && k.term !== term);
      return [...rest, { term, storefronts: [...new Set([...merged, ...stores])].sort() }];
    }),

  removeKeyword: (appId, term) => edit(appId, (list) => list.filter((k) => k.term !== term)),

  board: (term, country) => delay(board(term, country.toUpperCase())),

  movers: (term, country) => {
    const today = board(term, country.toUpperCase());
    const rows: MoverRow[] = today
      .filter((row): row is BoardRow & { prev7: number } => row.prev7 != null && row.prev7 !== row.position)
      .map((row) => ({ id: row.id, name: row.name, position: row.position, prev: row.prev7, delta: row.prev7 - row.position }))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 20);
    return delay(rows);
  },
};
