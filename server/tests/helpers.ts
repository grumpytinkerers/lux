import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { setSessionSecret } from "../src/lib/auth.js";
import { resetCache, stopPoller } from "../src/lib/cache.js";
import { closeDb, initDb } from "../src/lib/db.js";
import { resetFetch, setFetch } from "../src/lib/http.js";
import { firstBootSecret, firstBootUsername } from "../src/lib/seed.js";

export const TEST_USER = firstBootUsername();
export const TEST_PASS = firstBootSecret();

let dataDir = "";

export function boot() {
  process.env.NODE_ENV = "test";
  process.env.COOKIE_SECURE = "false";
  dataDir = mkdtempSync(join(tmpdir(), "lux-test-"));
  process.env.DATA_DIR = dataDir;
  closeDb();
  initDb(dataDir);
  setSessionSecret("test-session-secret-value");
  resetCache();
  resetFetch();
  setFetch(async () => new Response("{}", { status: 503, headers: { "Content-Type": "application/json" } }));
  return { app: createApp(), dataDir };
}

export function shutdown() {
  stopPoller();
  resetCache();
  resetFetch();
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
}

export function cookieHeader(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
  return list.map((c) => String(c).split(";")[0]).join("; ");
}
