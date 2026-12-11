CREATE TABLE events (
  event_id          INTEGER PRIMARY KEY,
  title_ja          TEXT NOT NULL,
  title_en          TEXT,
  title_en_source   TEXT,              -- 'official' or 'mt'
  start_date        TEXT,              -- YYYY-MM-DD
  end_date          TEXT,              -- YYYY-MM-DD
  date_text_ja      TEXT,
  category_ja       TEXT,
  areas_ja          TEXT,              -- comma-separated
  hours_ja          TEXT,
  hours_en          TEXT,
  closed_ja         TEXT,
  closed_en         TEXT,
  venue_ja          TEXT,
  venue_en          TEXT,
  access_ja         TEXT,
  access_en         TEXT,
  price_ja          TEXT,
  price_en          TEXT,
  is_free           INTEGER,
  official_url      TEXT,
  phone             TEXT,
  source_url_en     TEXT,
  summary_en        TEXT,
  list_hash         TEXT,
  detail_fetched_at TEXT,
  enriched_at       TEXT,
  enrich_attempts   INTEGER NOT NULL DEFAULT 0,
  first_seen        TEXT NOT NULL,
  last_seen         TEXT NOT NULL,
  notified_at       TEXT
);

CREATE INDEX idx_events_dates ON events (start_date, end_date);
CREATE INDEX idx_events_pending ON events (detail_fetched_at, enriched_at);

CREATE TABLE telegram_chats (
  chat_id    INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
