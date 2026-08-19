CREATE TABLE IF NOT EXISTS tandao_rooms (
  room_code TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_tandao_rooms_updated_at
  ON tandao_rooms(updated_at);
