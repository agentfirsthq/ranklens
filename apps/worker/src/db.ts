import { lookupApp, RateLimitedError, searchApps } from "./itunes";
import type { Env, ITunesApp } from "./types";
import type {
  AppHistory, AppItem, AppKeyword, AppStorefront, BoardHistory, BoardRow, CollectionConfig, CompetitorRow, MoverRow,
  OppRow, RankRow, Status, Storefront,
} from "../../../shared/api";

export function utcDate(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Seeding                                                             */
/* ------------------------------------------------------------------ */

export interface SeedKeyword {
  term: string;
  storefronts?: string[];
}

export interface SeedApp {
  url?: string;
  storeId?: string;
  id?: string;
  name?: string;
  storefronts?: string[];
  keywords?: (string | SeedKeyword)[];
}

export interface SeedPayload {
  storefronts?: string[];
  apps?: SeedApp[];
}

export function parseStoreId(app: SeedApp): string | null {
  if (app.storeId) return String(app.storeId).trim();
  if (app.id) return String(app.id).trim();
  if (app.url) {
    const m = app.url.match(/id(\d+)/);
    if (m) return m[1];
  }
  return null;
}

export function storefrontCodes(raw: string[]): string[] {
  const codes = raw.map((code) => String(code).trim().toUpperCase());
  const bad = codes.find((code) => !/^[A-Z]{2}$/.test(code));
  if (bad !== undefined) throw new Error(`Storefront must be a two-letter country code: "${bad}"`);
  return [...new Set(codes)];
}

export function normalizeTerm(raw: unknown): string {
  const term = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (term.length > 100) throw new Error(`Keyword is longer than 100 characters: "${term.slice(0, 40)}…"`);
  return term;
}

async function keywordId(db: D1Database, term: string): Promise<number> {
  const row = await db
    .prepare("INSERT INTO keywords (term) VALUES (?) ON CONFLICT(term) DO UPDATE SET term = term RETURNING id")
    .bind(term)
    .first<{ id: number }>();
  if (!row) throw new Error(`Could not store keyword "${term}"`);
  return row.id;
}

function insertTargets(db: D1Database, appId: string, id: number, stores: string[]) {
  return stores.map((code) =>
    db
      .prepare("INSERT OR IGNORE INTO app_targets (app_id, keyword_id, storefront) VALUES (?, ?, ?)")
      .bind(appId, id, code),
  );
}

// The closest list wins: keyword, then app, then the payload default. The whole payload is
// checked before the first write, so a bad entry leaves the database untouched.
function resolveSeed(payload: SeedPayload) {
  return (payload.apps ?? []).map((item) => {
    const storeId = parseStoreId(item);
    if (!storeId) throw new Error(`App without a store id: ${JSON.stringify(item)}`);
    const appStores = item.storefronts ?? payload.storefronts ?? [];
    const keywords = (item.keywords ?? []).flatMap((kw) => {
      const entry = typeof kw === "string" ? { term: kw } : kw;
      const term = normalizeTerm(entry.term);
      if (!term) return [];
      const stores = storefrontCodes(entry.storefronts ?? appStores);
      if (!stores.length) throw new Error(`No storefronts for "${term}" in app ${storeId}`);
      return [{ term, stores }];
    });
    return { storeId, name: (item.name ?? "").trim(), keywords };
  });
}

export async function seed(env: Env, payload: SeedPayload) {
  const db = env.DB;
  const now = new Date().toISOString();
  const plan = resolveSeed(payload);
  let keywords = 0;
  let targets = 0;

  for (const item of plan) {
    // Developer and icon otherwise arrive only once the app shows up in a collected top-200.
    const found = await lookupApp(item.storeId);
    const name = item.name || found?.trackName || `App ${item.storeId}`;

    await db
      .prepare(
        `INSERT INTO apps (store_id, name, developer, icon, first_seen, last_seen, is_mine)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT(store_id) DO UPDATE SET
           is_mine = 1,
           name = CASE WHEN excluded.name = '' THEN apps.name ELSE excluded.name END,
           developer = CASE WHEN excluded.developer = '' THEN apps.developer ELSE excluded.developer END,
           icon = CASE WHEN excluded.icon = '' THEN apps.icon ELSE excluded.icon END,
           last_seen = excluded.last_seen`,
      )
      .bind(item.storeId, name, found?.artistName ?? "", found?.artworkUrl100 ?? "", now, now)
      .run();

    for (const { term, stores } of item.keywords) {
      await db.batch(insertTargets(db, item.storeId, await keywordId(db, term), stores));
      keywords++;
      targets += stores.length;
    }
  }

  await ensureDay(db, utcDate());
  return { apps: plan.length, keywords, targets };
}

/* ------------------------------------------------------------------ */
/* Keyword editing                                                     */
/* ------------------------------------------------------------------ */

export class NotFoundError extends Error {}

async function requireMyApp(db: D1Database, appId: string) {
  const row = await db.prepare("SELECT 1 AS ok FROM apps WHERE store_id = ? AND is_mine = 1").bind(appId).first();
  if (!row) throw new NotFoundError(`App ${appId} is not tracked`);
}

// Today's queue follows the targets: new pairs are queued now, dropped ones stop unless already collected.
async function syncToday(db: D1Database) {
  const today = utcDate();
  await ensureDay(db, today);
  await db
    .prepare(
      `DELETE FROM collection_state
       WHERE date = ? AND complete = 0
         AND NOT EXISTS (SELECT 1 FROM app_targets t
                         WHERE t.keyword_id = collection_state.keyword_id
                           AND t.storefront = collection_state.storefront)`,
    )
    .bind(today)
    .run();
}

export async function appKeywords(db: D1Database, appId: string): Promise<AppKeyword[]> {
  await requireMyApp(db, appId);
  const res = await db
    .prepare(
      `SELECT k.term, t.storefront FROM app_targets t
       JOIN keywords k ON k.id = t.keyword_id
       WHERE t.app_id = ?
       ORDER BY k.term, t.storefront`,
    )
    .bind(appId)
    .all<{ term: string; storefront: string }>();
  const out: AppKeyword[] = [];
  for (const row of res.results ?? []) {
    const last = out.at(-1);
    if (last?.term === row.term) last.storefronts.push(row.storefront);
    else out.push({ term: row.term, storefronts: [row.storefront] });
  }
  return out;
}

export async function addKeywords(db: D1Database, appId: string, terms: unknown[], storefronts: unknown[]) {
  await requireMyApp(db, appId);
  const stores = storefrontCodes(storefronts.map(String));
  if (!stores.length) throw new Error("Pick at least one storefront");
  const clean = [...new Set(terms.map(normalizeTerm).filter(Boolean))];
  if (!clean.length) throw new Error("Type at least one keyword");
  for (const term of clean) await db.batch(insertTargets(db, appId, await keywordId(db, term), stores));
  await syncToday(db);
  return appKeywords(db, appId);
}

// Sets the exact storefront list of one keyword; a new `term` renames it. History stays with the old term.
export async function updateKeyword(
  db: D1Database,
  appId: string,
  previous: string,
  next: { term?: unknown; storefronts: unknown[] },
) {
  await requireMyApp(db, appId);
  const from = normalizeTerm(previous);
  const to = next.term === undefined ? from : normalizeTerm(next.term);
  if (!to) throw new Error("Keyword can't be empty");
  const stores = storefrontCodes(next.storefronts.map(String));
  if (!stores.length) throw new Error("Pick at least one storefront, or delete the keyword");
  const id = await keywordId(db, to);
  await db.batch([
    db.prepare(
      `DELETE FROM app_targets WHERE app_id = ?
         AND keyword_id = (SELECT id FROM keywords WHERE term = ?)`,
    ).bind(appId, from),
    ...insertTargets(db, appId, id, stores),
  ]);
  await syncToday(db);
  return appKeywords(db, appId);
}

export async function removeKeyword(db: D1Database, appId: string, term: string) {
  await requireMyApp(db, appId);
  await db
    .prepare(
      `DELETE FROM app_targets WHERE app_id = ?
         AND keyword_id = (SELECT id FROM keywords WHERE term = ?)`,
    )
    .bind(appId, normalizeTerm(term))
    .run();
  await syncToday(db);
  return appKeywords(db, appId);
}

/* ------------------------------------------------------------------ */
/* Collection                                                          */
/* ------------------------------------------------------------------ */

export async function ensureDay(db: D1Database, date: string): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO collection_state (keyword_id, storefront, date, complete, attempts)
       SELECT DISTINCT keyword_id, storefront, ?, 0, 0
       FROM app_targets`,
    )
    .bind(date)
    .run();
}

export async function saveSnapshot(
  db: D1Database,
  keywordId: number,
  storefront: string,
  date: string,
  apps: ITunesApp[],
): Promise<void> {
  const now = new Date().toISOString();
  const results = JSON.stringify(apps.map((app) => ({
    id: String(app.trackId),
    name: app.trackName ?? "",
    developer: app.artistName ?? "",
    icon: app.artworkUrl100 ?? "",
  })));
  await db.batch([
    db.prepare("DELETE FROM ranks WHERE keyword_id = ? AND storefront = ? AND date = ?")
      .bind(keywordId, storefront, date),
    db.prepare(
      `INSERT INTO apps (store_id, name, developer, icon, first_seen, last_seen)
       SELECT value ->> '$.id', value ->> '$.name', value ->> '$.developer',
              value ->> '$.icon', ?, ? FROM json_each(?) WHERE true
       ON CONFLICT(store_id) DO UPDATE SET
         -- Each storefront returns its own localized name, so a tracked app keeps its seeded one;
         -- only the "App <id>" placeholder from a failed lookup is replaced.
         name = CASE WHEN apps.is_mine = 1 AND apps.name NOT IN ('', 'App ' || apps.store_id)
                     THEN apps.name ELSE excluded.name END,
         developer = excluded.developer,
         icon = excluded.icon, last_seen = excluded.last_seen`,
    ).bind(now, now, results),
    db.prepare(
      `INSERT OR REPLACE INTO ranks (keyword_id, storefront, date, app_id, position)
       SELECT ?, ?, ?, value ->> '$.id', key + 1 FROM json_each(?)`,
    ).bind(keywordId, storefront, date, results),
    db.prepare(
      `UPDATE collection_state SET complete = 1, updated_at = ?
       WHERE keyword_id = ? AND storefront = ? AND date = ?`,
    ).bind(now, keywordId, storefront, date),
  ]);
}

export function collectionConfig(env: Env): CollectionConfig {
  return {
    rpm: Math.max(1, Math.min(20, Number.parseInt(env.RPM ?? "2", 10) || 2)),
    retentionDays: Math.max(90, Number.parseInt(env.RETENTION_DAYS ?? "730", 10) || 730),
  };
}

export interface CollectResult {
  collected: number;
  failed: number;
  rateLimited: boolean;
}

export interface PendingPair {
  keywordId: number;
  storefront: string;
  term: string;
  date: string;
}

// Today's unfinished pairs, least-tried first. Both the Cloudflare collector and an outside
// fetcher (POST /admin/ingest) take work from here; a pair fetched twice is saved twice, harmlessly.
export async function pendingPairs(db: D1Database, limit: number): Promise<PendingPair[]> {
  const date = utcDate();
  const row = await db
    .prepare("SELECT 1 AS c FROM collection_state WHERE date = ? LIMIT 1")
    .bind(date)
    .first<{ c: number }>();
  if (!row) await ensureDay(db, date);

  const pending = await db
    .prepare(
      `SELECT cs.keyword_id AS keywordId, cs.storefront, k.term
       FROM collection_state cs
       JOIN keywords k ON k.id = cs.keyword_id
       WHERE cs.date = ? AND cs.complete = 0 AND cs.attempts < 3
       ORDER BY cs.attempts ASC, cs.keyword_id ASC, cs.storefront ASC
       LIMIT ?`,
    )
    .bind(date, limit)
    .all<Omit<PendingPair, "date">>();
  return (pending.results ?? []).map((p) => ({ ...p, date }));
}

async function markFailed(db: D1Database, keywordId: number, storefront: string, date: string) {
  await db
    .prepare(
      `UPDATE collection_state SET attempts = attempts + 1, updated_at = ?
       WHERE keyword_id = ? AND storefront = ? AND date = ?`,
    )
    .bind(new Date().toISOString(), keywordId, storefront, date)
    .run();
}

export interface IngestItem {
  keywordId: number;
  storefront: string;
  date: string;
  /** Search results in store order; absent when the fetch failed for a reason other than rate limiting. */
  apps?: ITunesApp[];
}

export async function ingest(db: D1Database, items: unknown): Promise<{ saved: number; failed: number; skipped: number }> {
  if (!Array.isArray(items) || items.length > 50) throw new Error("items must be an array of at most 50");
  const result = { saved: 0, failed: 0, skipped: 0 };
  for (const raw of items as IngestItem[]) {
    const { keywordId, storefront, date, apps } = raw ?? {};
    if (!Number.isSafeInteger(keywordId) || typeof storefront !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      throw new Error("each item needs keywordId, storefront and date (YYYY-MM-DD)");
    }
    // Only pairs queued for that day are accepted, so a stray payload cannot invent keywords.
    const queued = await db
      .prepare("SELECT complete FROM collection_state WHERE keyword_id = ? AND storefront = ? AND date = ?")
      .bind(keywordId, storefront, date)
      .first<{ complete: number }>();
    if (!queued) {
      result.skipped++;
      continue;
    }
    if (apps === undefined) {
      await markFailed(db, keywordId, storefront, date);
      result.failed++;
      continue;
    }
    if (!Array.isArray(apps) || apps.length > 200 || !apps.every((a) => Number.isSafeInteger(a?.trackId))) {
      throw new Error("apps must be at most 200 results, each with a numeric trackId");
    }
    await saveSnapshot(db, keywordId, storefront, date, apps);
    result.saved++;
  }
  return result;
}

export async function collect(env: Env, limit = collectionConfig(env).rpm): Promise<CollectResult> {
  const db = env.DB;
  const result: CollectResult = { collected: 0, failed: 0, rateLimited: false };
  const pending = await pendingPairs(db, limit);

  for (const job of pending) {
    try {
      const apps = await searchApps(job.term, job.storefront);
      await saveSnapshot(db, job.keywordId, job.storefront, job.date, apps);
      result.collected++;
    } catch (err) {
      // A 429 says nothing about the pair, so it keeps its attempts; the rest of the tick would hit the same limit.
      if (err instanceof RateLimitedError) {
        result.rateLimited = true;
        console.warn(err.message);
        break;
      }
      result.failed++;
      await markFailed(db, job.keywordId, job.storefront, job.date);
      console.error("collection failed", job, err);
    }
  }
  return result;
}

export async function maintenance(env: Env): Promise<void> {
  const db = env.DB;
  const { retentionDays: retention } = collectionConfig(env);

  // Keep daily detail for 90 days, then only Mondays.
  await db
    .prepare(
      `DELETE FROM ranks
       WHERE date < date('now', '-90 days')
         AND CAST(strftime('%w', date) AS INTEGER) != 1`,
    )
    .run();

  // Hard retention limit.
  await db.prepare(`DELETE FROM ranks WHERE date < date('now', '-${retention} days')`).run();
  await db.prepare(
    `DELETE FROM collection_state WHERE date < date('now', ?)
       OR (date < date('now', '-90 days') AND strftime('%w', date) != '1')`,
  ).bind(`-${retention} days`).run();
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export async function listMyApps(db: D1Database): Promise<AppItem[]> {
  const [apps, stores] = await db.batch([
    db.prepare(
      `SELECT a.store_id AS id, a.name, a.developer, a.icon,
              (SELECT COUNT(DISTINCT t.keyword_id) FROM app_targets t WHERE t.app_id = a.store_id) AS keywords
       FROM apps a
       WHERE a.is_mine = 1
       ORDER BY a.name`,
    ),
    db.prepare(
      `SELECT app_id, storefront AS code, COUNT(*) AS keywords
       FROM app_targets
       GROUP BY app_id, storefront
       ORDER BY storefront`,
    ),
  ]);
  const byApp = new Map<string, AppStorefront[]>();
  for (const row of (stores.results ?? []) as (AppStorefront & { app_id: string })[]) {
    const list = byApp.get(row.app_id) ?? [];
    list.push({ code: row.code, keywords: row.keywords });
    byApp.set(row.app_id, list);
  }
  return ((apps.results ?? []) as Omit<AppItem, "storefronts">[]).map((app) => ({
    ...app,
    storefronts: byApp.get(app.id) ?? [],
  }));
}

export async function listStorefronts(db: D1Database): Promise<Storefront[]> {
  const res = await db
    .prepare("SELECT DISTINCT storefront AS code FROM app_targets ORDER BY code")
    .all<Storefront>();
  return res.results ?? [];
}

export async function appRankings(
  db: D1Database,
  appId: string,
  country?: string,
): Promise<RankRow[]> {
  const res = await db
    .prepare(
      `WITH latest AS (
         SELECT keyword_id, storefront, MAX(date) AS date
         FROM collection_state
         WHERE complete = 1
         GROUP BY keyword_id, storefront
       )
       SELECT k.term,
              l.storefront,
              l.date,
              r.position AS position,
              (SELECT p.position FROM ranks p
                WHERE p.keyword_id = l.keyword_id
                  AND p.storefront = l.storefront
                  AND p.app_id = ?
                  AND p.date = (SELECT MAX(p2.date) FROM collection_state p2
                                WHERE p2.keyword_id = l.keyword_id
                                  AND p2.storefront = l.storefront
                                  AND p2.complete = 1
                                  AND p2.date <= date(l.date, '-7 days'))
              ) AS prev7,
              (SELECT COUNT(*) FROM ranks c
                WHERE c.keyword_id = l.keyword_id
                  AND c.storefront = l.storefront
                  AND c.date = l.date
                  AND c.position < COALESCE(r.position, 100000)
              ) AS above
       FROM latest l
       JOIN keywords k ON k.id = l.keyword_id
       JOIN app_targets t ON t.keyword_id = l.keyword_id AND t.storefront = l.storefront
         AND t.app_id = ?
       LEFT JOIN ranks r ON r.keyword_id = l.keyword_id
         AND r.storefront = l.storefront
         AND r.date = l.date
         AND r.app_id = ?
       WHERE (? IS NULL OR l.storefront = ?)
       ORDER BY k.term, l.storefront`,
    )
    .bind(appId, appId, appId, country ?? null, country ?? null)
    .all<RankRow>();
  return res.results ?? [];
}

export async function keywordBoard(db: D1Database, keyword: string, country: string) {
  const res = await db
    .prepare(
      `WITH latest AS (
         SELECT cs.keyword_id, cs.storefront, MAX(cs.date) AS date
         FROM collection_state cs
         WHERE cs.complete = 1
           AND cs.keyword_id = (SELECT id FROM keywords WHERE term = ?)
           AND cs.storefront = ?
         GROUP BY cs.keyword_id, cs.storefront
       )
       SELECT a.store_id AS id, a.name, a.icon, r.position AS position,
              (SELECT p.position FROM ranks p
                WHERE p.keyword_id = r.keyword_id
                  AND p.storefront = r.storefront
                  AND p.app_id = r.app_id
                  AND p.date = (SELECT MAX(p2.date) FROM collection_state p2
                                WHERE p2.keyword_id = r.keyword_id
                                  AND p2.storefront = r.storefront
                                  AND p2.complete = 1
                                  AND p2.date <= date(r.date, '-7 days'))
              ) AS prev7
       FROM ranks r
       JOIN latest l ON l.keyword_id = r.keyword_id
         AND l.storefront = r.storefront
         AND l.date = r.date
       JOIN apps a ON a.store_id = r.app_id
       ORDER BY r.position ASC
       LIMIT 200`,
    )
    .bind(keyword.trim().toLowerCase(), country.toUpperCase())
    .all<BoardRow>();
  return res.results ?? [];
}

export async function movers(db: D1Database, keyword: string, country: string, days = 7) {
  const term = keyword.trim().toLowerCase();
  const cc = country.toUpperCase();
  const res = await db
    .prepare(
      `WITH latest AS (
         SELECT keyword_id, storefront, MAX(date) AS date FROM collection_state
         WHERE keyword_id = (SELECT id FROM keywords WHERE term = ?)
           AND storefront = ? AND complete = 1
         GROUP BY keyword_id, storefront
       )
       SELECT a.store_id AS id, a.name,
              cur.position AS position, prev.position AS prev,
              (prev.position - cur.position) AS delta
       FROM latest l
       JOIN ranks cur ON cur.keyword_id = l.keyword_id AND cur.storefront = l.storefront
         AND cur.date = l.date
       JOIN apps a ON a.store_id = cur.app_id
       JOIN ranks prev ON prev.keyword_id = l.keyword_id AND prev.storefront = l.storefront
         AND prev.app_id = cur.app_id AND prev.date = (
           SELECT MAX(date) FROM collection_state
           WHERE keyword_id = l.keyword_id AND storefront = l.storefront AND complete = 1
             AND date <= date(l.date, '-' || ? || ' days')
         )
       WHERE prev.position != cur.position
       ORDER BY ABS(prev.position - cur.position) DESC, delta DESC, cur.position
       LIMIT 100`,
    )
    .bind(term, cc, Math.max(1, days))
    .all<MoverRow>();
  return res.results ?? [];
}

export const HISTORY_DAYS = 30;

const clampDays = (days: number) => Math.min(Math.max(1, Math.floor(days)), 180);

/** Groups long rows into one positions array per key, aligned to the sorted set of dates seen. */
function toSeries<R extends { date: string; position: number | null }>(rows: R[], key: (row: R) => string) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  const groups = new Map<string, { first: R; byDate: Map<string, number | null> }>();
  for (const row of rows) {
    const k = key(row);
    const group = groups.get(k) ?? { first: row, byDate: new Map<string, number | null>() };
    group.byDate.set(row.date, row.position);
    groups.set(k, group);
  }
  // A day that was never collected stays null, the same as unranked.
  const align = (byDate: Map<string, number | null>) => dates.map((d) => byDate.get(d) ?? null);
  return { dates, groups: [...groups.values()], align };
}

export async function appHistory(
  db: D1Database,
  appId: string,
  country?: string,
  days = HISTORY_DAYS,
): Promise<AppHistory> {
  const res = await db
    .prepare(
      `SELECT k.term, t.storefront, cs.date, r.position
       FROM app_targets t
       JOIN keywords k ON k.id = t.keyword_id
       JOIN collection_state cs ON cs.keyword_id = t.keyword_id AND cs.storefront = t.storefront
         AND cs.complete = 1
         AND cs.date > date((SELECT MAX(date) FROM collection_state WHERE complete = 1), '-' || ? || ' days')
       LEFT JOIN ranks r ON r.keyword_id = t.keyword_id AND r.storefront = t.storefront
         AND r.date = cs.date AND r.app_id = t.app_id
       WHERE t.app_id = ? AND (? IS NULL OR t.storefront = ?)
       ORDER BY k.term, t.storefront, cs.date`,
    )
    .bind(clampDays(days), appId, country ?? null, country ?? null)
    .all<{ term: string; storefront: string; date: string; position: number | null }>();
  const { dates, groups, align } = toSeries(res.results ?? [], (r) => `${r.term}|${r.storefront}`);
  return {
    dates,
    rows: groups.map(({ first, byDate }) => ({
      term: first.term,
      storefront: first.storefront,
      positions: align(byDate),
    })),
  };
}

/** Daily positions of today's top `top` apps on one board, plus `include` (the viewer's app) wherever it ranks. */
export async function boardHistory(
  db: D1Database,
  keyword: string,
  country: string,
  include = "",
  top = 10,
  days = HISTORY_DAYS,
): Promise<BoardHistory> {
  const res = await db
    .prepare(
      `WITH kw AS (SELECT id FROM keywords WHERE term = ?),
       latest AS (
         SELECT MAX(date) AS date FROM collection_state
         WHERE keyword_id = (SELECT id FROM kw) AND storefront = ? AND complete = 1
       ),
       picked AS (
         SELECT app_id FROM ranks
         WHERE keyword_id = (SELECT id FROM kw) AND storefront = ? AND date = (SELECT date FROM latest)
           AND (position <= ? OR app_id = ?)
       )
       SELECT a.store_id AS id, a.name, NULLIF(a.icon, '') AS icon, cs.date, r.position
       FROM picked p
       JOIN apps a ON a.store_id = p.app_id
       JOIN collection_state cs ON cs.keyword_id = (SELECT id FROM kw) AND cs.storefront = ?
         AND cs.complete = 1 AND cs.date > date((SELECT date FROM latest), '-' || ? || ' days')
       LEFT JOIN ranks r ON r.keyword_id = cs.keyword_id AND r.storefront = cs.storefront
         AND r.date = cs.date AND r.app_id = p.app_id
       ORDER BY cs.date`,
    )
    .bind(keyword.trim().toLowerCase(), country, country, Math.max(1, top), include, country, clampDays(days))
    .all<{ id: string; name: string; icon: string | null; date: string; position: number | null }>();
  const { dates, groups, align } = toSeries(res.results ?? [], (r) => r.id);
  const rows = groups.map(({ first, byDate }) => ({
    id: first.id,
    name: first.name,
    icon: first.icon,
    positions: align(byDate),
  }));
  rows.sort((a, b) => (a.positions.at(-1) ?? Infinity) - (b.positions.at(-1) ?? Infinity));
  return { dates, rows };
}

/** Rival apps ranked by how much of the selected app's tracked search space they hold. */
export async function competitors(db: D1Database, appId: string, country?: string, limit = 20) {
  const res = await db
    .prepare(
      `WITH latest AS (
         SELECT keyword_id, storefront, MAX(date) AS date FROM collection_state
         WHERE complete = 1 GROUP BY keyword_id, storefront
       ),
       mine AS (
         SELECT t.keyword_id, t.storefront, l.date, r.position AS my,
                (SELECT MAX(p.date) FROM collection_state p
                  WHERE p.keyword_id = t.keyword_id AND p.storefront = t.storefront
                    AND p.complete = 1 AND p.date <= date(l.date, '-7 days')) AS prev_date
         FROM app_targets t
         JOIN latest l ON l.keyword_id = t.keyword_id AND l.storefront = t.storefront
         LEFT JOIN ranks r ON r.keyword_id = t.keyword_id AND r.storefront = t.storefront
           AND r.date = l.date AND r.app_id = t.app_id
         WHERE t.app_id = ? AND (? IS NULL OR t.storefront = ?)
       )
       SELECT a.store_id AS id, a.name, NULLIF(a.icon, '') AS icon,
              COUNT(*) AS pairs,
              SUM(c.position <= 10) AS top10,
              SUM(c.position < COALESCE(m.my, 100000)) AS above,
              ROUND(AVG(c.position), 1) AS avg,
              ROUND(AVG(p.position - c.position), 1) AS delta7
       FROM mine m
       JOIN ranks c ON c.keyword_id = m.keyword_id AND c.storefront = m.storefront AND c.date = m.date
       JOIN apps a ON a.store_id = c.app_id AND a.is_mine = 0
       LEFT JOIN ranks p ON p.keyword_id = m.keyword_id AND p.storefront = m.storefront
         AND p.date = m.prev_date AND p.app_id = c.app_id
       GROUP BY a.store_id
       ORDER BY top10 DESC, above DESC, avg
       LIMIT ?`,
    )
    .bind(appId, country ?? null, country ?? null, Math.max(1, limit))
    .all<CompetitorRow>();
  return res.results ?? [];
}

export async function opportunities(
  db: D1Database,
  appId: string,
  country?: string,
  topN = 10,
) {
  const res = await db
    .prepare(
      `WITH latest AS (
         SELECT cs.keyword_id, cs.storefront, MAX(cs.date) AS date
         FROM collection_state cs
         WHERE cs.complete = 1
           AND (? IS NULL OR cs.storefront = ?)
         GROUP BY cs.keyword_id, cs.storefront
       )
       SELECT k.term, l.storefront, r.position AS position,
              (SELECT COUNT(*) FROM ranks c
                JOIN apps competitor ON competitor.store_id = c.app_id AND competitor.is_mine = 0
                WHERE c.keyword_id = l.keyword_id
                  AND c.storefront = l.storefront
                  AND c.date = l.date
                  AND c.position <= 5) AS top5
       FROM latest l
       JOIN keywords k ON k.id = l.keyword_id
       JOIN app_targets t ON t.keyword_id = l.keyword_id AND t.storefront = l.storefront
         AND t.app_id = ?
       LEFT JOIN ranks r ON r.keyword_id = l.keyword_id
         AND r.storefront = l.storefront
         AND r.date = l.date
         AND r.app_id = ?
       WHERE (r.position IS NULL OR r.position > ?) AND top5 > 0
       ORDER BY top5 DESC, k.term
       LIMIT 200`,
    )
    .bind(country ?? null, country ?? null, appId, appId, Math.max(1, topN))
    .all<OppRow>();
  return res.results ?? [];
}

export async function collectionStatus(db: D1Database, date?: string) {
  const row = await db
    .prepare(
      `SELECT date,
              COUNT(*) AS total,
              COALESCE(SUM(complete), 0) AS complete,
              COALESCE(SUM(CASE WHEN complete = 0 THEN 1 ELSE 0 END), 0) AS pending
       FROM collection_state
       WHERE date = COALESCE(?, (SELECT MAX(date) FROM collection_state))
       GROUP BY date`,
    )
    .bind(date ?? null)
    .first<Status>();
  return row ?? { date: date ?? null, total: 0, complete: 0, pending: 0 };
}

export async function reportMarkdown(db: D1Database, appId: string, country?: string) {
  const apps = await listMyApps(db);
  const found = apps.find((a) => a.id === appId);
  const rows = await appRankings(db, appId, country);

  const lines: string[] = [];
  lines.push(`# RankLens report — ${found ? found.name : appId}`);
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString()}`);
  if (country) lines.push(`Storefront: ${country.toUpperCase()}`);
  lines.push("");
  lines.push("| Keyword | Store | Position | Δ7d | Apps above | Collected |");
  lines.push("|---|---|---|---|---|---|");

  for (const r of rows) {
    const delta = r.prev7 == null || r.position == null ? "—" : String(r.prev7 - r.position);
    lines.push(
      `| ${r.term} | ${r.storefront} | ${r.position ?? "—"} | ${delta} | ${r.above ?? "—"} | ${r.date} |`,
    );
  }

  if (rows.length === 0) lines.push("| _no data yet_ | — | — | — | — | — |");
  lines.push("");
  return lines.join("\n");
}
