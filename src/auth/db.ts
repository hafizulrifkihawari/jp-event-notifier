import { sha256, randomToken } from "./crypto";

export const LINK_TOKEN_MINUTES = 30;
export const RESET_TOKEN_MINUTES = 15;
export const SESSION_DAYS = 30;
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export interface User {
  id: number;
  username: string;
  password_hash: string;
  telegram_chat_id: number | null;
  verified_at: string | null;
  created_at: string;
  failed_logins: number;
  locked_until: string | null;
  pref_areas: string | null;
  pref_categories: string | null;
  pref_free_only: number;
}

export type TokenPurpose = "link" | "reset";

const minutesFrom = (now: Date, minutes: number) =>
  new Date(now.getTime() + minutes * 60_000).toISOString();

export async function findUserByName(db: D1Database, username: string): Promise<User | null> {
  return db.prepare("SELECT * FROM users WHERE username = ?1").bind(username).first<User>();
}

export async function findUserByChat(db: D1Database, chatId: number): Promise<User | null> {
  return db
    .prepare("SELECT * FROM users WHERE telegram_chat_id = ?1")
    .bind(chatId)
    .first<User>();
}

// An unverified account holds its username only until its link token expires.
export async function createUser(
  db: D1Database,
  username: string,
  passwordHash: string,
  now: Date,
): Promise<number | null> {
  const staleBefore = minutesFrom(now, -LINK_TOKEN_MINUTES);
  await db
    .prepare("DELETE FROM users WHERE username = ?1 AND verified_at IS NULL AND created_at < ?2")
    .bind(username, staleBefore)
    .run();
  const row = await db
    .prepare(
      `INSERT INTO users (username, password_hash, created_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (username) DO NOTHING RETURNING id`,
    )
    .bind(username, passwordHash, now.toISOString())
    .first<{ id: number }>();
  return row?.id ?? null;
}

// Returns the plain token. Earlier tokens for the same purpose stop working.
export async function issueToken(
  db: D1Database,
  userId: number,
  purpose: TokenPurpose,
  minutes: number,
  now: Date,
): Promise<string> {
  const token = randomToken();
  await db.batch([
    db
      .prepare("DELETE FROM auth_tokens WHERE user_id = ?1 AND purpose = ?2")
      .bind(userId, purpose),
    db
      .prepare(
        "INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES (?1, ?2, ?3, ?4)",
      )
      .bind(await sha256(token), userId, purpose, minutesFrom(now, minutes)),
  ]);
  return token;
}

// Reads a token without using it, for example to show the reset form.
export async function peekToken(
  db: D1Database,
  token: string,
  purpose: TokenPurpose,
  now: Date,
): Promise<number | null> {
  const row = await db
    .prepare(
      `SELECT user_id FROM auth_tokens
       WHERE token_hash = ?1 AND purpose = ?2 AND expires_at > ?3`,
    )
    .bind(await sha256(token), purpose, now.toISOString())
    .first<{ user_id: number }>();
  return row?.user_id ?? null;
}

// Deletes the token and returns its user. A second call with the same token fails.
export async function consumeToken(
  db: D1Database,
  token: string,
  purpose: TokenPurpose,
  now: Date,
): Promise<number | null> {
  const row = await db
    .prepare(
      `DELETE FROM auth_tokens
       WHERE token_hash = ?1 AND purpose = ?2 AND expires_at > ?3
       RETURNING user_id`,
    )
    .bind(await sha256(token), purpose, now.toISOString())
    .first<{ user_id: number }>();
  return row?.user_id ?? null;
}

export type LinkResult = "linked" | "chat_in_use" | "already_linked";

// Links the Telegram chat, verifies the account and subscribes the chat.
export async function linkTelegram(
  db: D1Database,
  userId: number,
  chatId: number,
  now: Date,
): Promise<LinkResult> {
  const other = await findUserByChat(db, chatId);
  if (other && other.id !== userId) return "chat_in_use";
  const user = await db.prepare("SELECT * FROM users WHERE id = ?1").bind(userId).first<User>();
  if (user?.telegram_chat_id && user.telegram_chat_id !== chatId) return "already_linked";
  const stamp = now.toISOString();
  await db.batch([
    db
      .prepare(
        `UPDATE users SET telegram_chat_id = ?2, verified_at = COALESCE(verified_at, ?3)
         WHERE id = ?1`,
      )
      .bind(userId, chatId, stamp),
    db
      .prepare("INSERT OR IGNORE INTO telegram_chats (chat_id, created_at) VALUES (?1, ?2)")
      .bind(chatId, stamp),
  ]);
  return "linked";
}

export async function recordLoginFailure(db: D1Database, user: User, now: Date): Promise<void> {
  const failures = user.failed_logins + 1;
  const lock = failures >= MAX_FAILED_LOGINS ? minutesFrom(now, LOCK_MINUTES) : null;
  await db
    .prepare("UPDATE users SET failed_logins = ?2, locked_until = ?3 WHERE id = ?1")
    .bind(user.id, lock ? 0 : failures, lock)
    .run();
}

export async function clearLoginFailures(db: D1Database, userId: number): Promise<void> {
  await db
    .prepare("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?1")
    .bind(userId)
    .run();
}

// A new password also ends every session and clears the lock.
export async function setPassword(
  db: D1Database,
  userId: number,
  passwordHash: string,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `UPDATE users SET password_hash = ?2, failed_logins = 0, locked_until = NULL
         WHERE id = ?1`,
      )
      .bind(userId, passwordHash),
    db.prepare("DELETE FROM sessions WHERE user_id = ?1").bind(userId),
  ]);
}

export async function createSession(db: D1Database, userId: number, now: Date) {
  const token = randomToken(32);
  await db
    .prepare(
      "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)",
    )
    .bind(await sha256(token), userId, now.toISOString(), minutesFrom(now, SESSION_DAYS * 1440))
    .run();
  return token;
}

export async function userForSession(
  db: D1Database,
  token: string,
  now: Date,
): Promise<User | null> {
  return db
    .prepare(
      `SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ?1 AND sessions.expires_at > ?2`,
    )
    .bind(await sha256(token), now.toISOString())
    .first<User>();
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await sha256(token)).run();
}

export interface Prefs {
  areas: string[];
  categories: string[];
  freeOnly: boolean;
}

export async function savePrefs(db: D1Database, userId: number, p: Prefs): Promise<void> {
  await db
    .prepare(
      "UPDATE users SET pref_areas = ?2, pref_categories = ?3, pref_free_only = ?4 WHERE id = ?1",
    )
    .bind(
      userId,
      p.areas.length ? p.areas.join(",") : null,
      p.categories.length ? p.categories.join(",") : null,
      p.freeOnly ? 1 : 0,
    )
    .run();
}

export function prefsOf(u: Pick<User, "pref_areas" | "pref_categories" | "pref_free_only">) {
  return {
    areas: u.pref_areas ? u.pref_areas.split(",") : [],
    categories: u.pref_categories ? u.pref_categories.split(",") : [],
    freeOnly: u.pref_free_only === 1,
  };
}
