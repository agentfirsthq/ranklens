-- RankLens: apps, keywords, storefronts, top-200 daily snapshots.

CREATE TABLE IF NOT EXISTS apps (
  store_id   TEXT PRIMARY KEY,
  name       TEXT NOT NULL DEFAULT '',
  developer  TEXT NOT NULL DEFAULT '',
  icon       TEXT NOT NULL DEFAULT '',
  first_seen TEXT NOT NULL,
  last_seen  TEXT NOT NULL,
  is_mine    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS keywords (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  term TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS app_keywords (
  app_id     TEXT NOT NULL,
  keyword_id INTEGER NOT NULL,
  PRIMARY KEY (app_id, keyword_id)
);

CREATE TABLE IF NOT EXISTS storefronts (
  code TEXT PRIMARY KEY
);

-- One row per app that appeared in a keyword's top-200 on a given day.
CREATE TABLE IF NOT EXISTS ranks (
  keyword_id INTEGER NOT NULL,
  storefront TEXT NOT NULL,
  date       TEXT NOT NULL,
  app_id     TEXT NOT NULL,
  position   INTEGER NOT NULL,
  PRIMARY KEY (keyword_id, storefront, date, app_id)
);

CREATE INDEX IF NOT EXISTS idx_ranks_app_date
  ON ranks (app_id, date);

CREATE INDEX IF NOT EXISTS idx_ranks_kw_store_date
  ON ranks (keyword_id, storefront, date, position);

-- One row per (keyword, storefront, day) collection job.
CREATE TABLE IF NOT EXISTS collection_state (
  keyword_id INTEGER NOT NULL,
  storefront TEXT NOT NULL,
  date       TEXT NOT NULL,
  complete   INTEGER NOT NULL DEFAULT 0,
  attempts   INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  PRIMARY KEY (keyword_id, storefront, date)
);

CREATE INDEX IF NOT EXISTS idx_state_date_complete
  ON collection_state (date, complete);
