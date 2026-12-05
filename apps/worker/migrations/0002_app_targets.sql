-- Each app tracks each keyword in its own set of storefronts.
CREATE TABLE IF NOT EXISTS app_targets (
  app_id     TEXT NOT NULL,
  keyword_id INTEGER NOT NULL,
  storefront TEXT NOT NULL,
  PRIMARY KEY (app_id, keyword_id, storefront)
);

CREATE INDEX IF NOT EXISTS idx_targets_kw_store
  ON app_targets (keyword_id, storefront);

INSERT OR IGNORE INTO app_targets (app_id, keyword_id, storefront)
SELECT ak.app_id, ak.keyword_id, s.code
FROM app_keywords ak CROSS JOIN storefronts s;

DROP TABLE app_keywords;
DROP TABLE storefronts;
