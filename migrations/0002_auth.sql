CREATE TABLE users (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  username         TEXT NOT NULL UNIQUE,
  password_hash    TEXT NOT NULL,
  telegram_chat_id INTEGER UNIQUE,
  verified_at      TEXT,              -- set when the Telegram account is linked
  created_at       TEXT NOT NULL,
  failed_logins    INTEGER NOT NULL DEFAULT 0,
  locked_until     TEXT,
  pref_areas       TEXT,              -- comma-separated Japanese area names; NULL = all
  pref_categories  TEXT,              -- comma-separated Japanese category names; NULL = all
  pref_free_only   INTEGER NOT NULL DEFAULT 0
);

-- Single-use tokens. Only the SHA-256 hash of a token is stored.
CREATE TABLE auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL,           -- 'link' or 'reset'
  expires_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX idx_auth_tokens_user ON auth_tokens (user_id);
CREATE INDEX idx_sessions_user ON sessions (user_id);
