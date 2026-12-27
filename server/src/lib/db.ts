import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { hashPassword } from "./crypto.js";
import { firstBootSecret, firstBootUsername } from "./seed.js";
import { randomToken } from "./crypto.js";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

export type UserRow = {
  id: number;
  username: string;
  password_hash: string;
  must_change_password: number;
};

let db: DatabaseSync | null = null;
let dataDir = "/data";

export function getDataDir(): string {
  return dataDir;
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error("database not initialized");
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function initDb(dir: string): void {
  dataDir = dir;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "lux.db");
  db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  seedUserIfEmpty();
}

export function seedUserIfEmpty(): void {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
  if (row.n > 0) return;
  getDb()
    .prepare("INSERT INTO users (username, password_hash, must_change_password) VALUES (?, ?, 1)")
    .run(firstBootUsername(), hashPassword(firstBootSecret()));
}

export function getUserByUsername(username: string): UserRow | undefined {
  return getDb().prepare("SELECT * FROM users WHERE username = ?").get(username) as UserRow | undefined;
}

export function getUserById(id: number): UserRow | undefined {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

export function getPrimaryUser(): UserRow | undefined {
  return getDb().prepare("SELECT * FROM users ORDER BY id ASC LIMIT 1").get() as UserRow | undefined;
}

export function updateUserAccount(id: number, username: string, passwordHash: string, mustChange: boolean): void {
  getDb()
    .prepare("UPDATE users SET username = ?, password_hash = ?, must_change_password = ? WHERE id = ?")
    .run(username, passwordHash, mustChange ? 1 : 0, id);
}

export function insertSession(id: string, userId: number, expiresAt: number): void {
  getDb().prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(id, userId, expiresAt);
}

export function getSession(id: string): { id: string; user_id: number; expires_at: number } | undefined {
  return getDb().prepare("SELECT * FROM sessions WHERE id = ?").get(id) as
    | { id: string; user_id: number; expires_at: number }
    | undefined;
}

export function deleteSession(id: string): void {
  getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
}

export function deleteExpiredSessions(now: number): void {
  getDb().prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
}

export function kvGet(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM kv WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function kvSet(key: string, value: string): void {
  getDb()
    .prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value);
}

export function loadOrCreateSessionSecret(dir: string): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 8) {
    return process.env.SESSION_SECRET;
  }
  const path = join(dir, "session.secret");
  if (existsSync(path)) {
    const existing = readFileSync(path, "utf8").trim();
    if (existing.length >= 8) return existing;
  }
  mkdirSync(dir, { recursive: true });
  const secret = randomToken(32);
  writeFileSync(path, secret, { mode: 0o600 });
  return secret;
}

export function dbFilePath(): string {
  return join(dataDir, "lux.db");
}

export function ensureParent(path: string): void {
  mkdirSync(dirname(path), { recursive: true });
}
