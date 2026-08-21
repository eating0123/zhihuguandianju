CREATE TABLE IF NOT EXISTS zhihu_api_cache (
  cache_key TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  response_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_zhihu_api_cache_expires_at
  ON zhihu_api_cache(expires_at);

CREATE TABLE IF NOT EXISTS topic_packs (
  id TEXT PRIMARY KEY,
  question_title TEXT NOT NULL,
  question_url TEXT NOT NULL,
  query TEXT NOT NULL,
  pack_json TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
