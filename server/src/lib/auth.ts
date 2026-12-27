import type { Request, Response, NextFunction } from "express";
import {
  deleteExpiredSessions,
  deleteSession,
  getSession,
  getUserById,
  insertSession,
  type UserRow,
} from "./db.js";
import { randomToken, signPayload, safeEqual } from "./crypto.js";
import { apiTokenConfigured, apiTokenMatches } from "./settings.js";

export const COOKIE_NAME = "lux_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

let sessionSecret = "unset-session-secret";

export function setSessionSecret(secret: string): void {
  sessionSecret = secret;
}

function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true";
}

function encodeSession(id: string): string {
  return `${id}.${signPayload(sessionSecret, id)}`;
}

function decodeSession(raw: string | undefined): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = signPayload(sessionSecret, id);
  if (!safeEqual(sig, expected)) return null;
  return id;
}

export function createSession(res: Response, userId: number): void {
  const id = randomToken(24);
  const expires = Date.now() + SESSION_MS;
  insertSession(id, userId, expires);
  res.cookie(COOKIE_NAME, encodeSession(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: SESSION_MS,
  });
}

export function clearSession(req: Request, res: Response): void {
  const id = decodeSession(req.cookies?.[COOKIE_NAME]);
  if (id) deleteSession(id);
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

export function currentUser(req: Request): UserRow | null {
  deleteExpiredSessions(Date.now());
  const id = decodeSession(req.cookies?.[COOKIE_NAME]);
  if (!id) return null;
  const session = getSession(id);
  if (!session || session.expires_at < Date.now()) {
    if (session) deleteSession(id);
    return null;
  }
  return getUserById(session.user_id) ?? null;
}

export function requireSession(req: Request, res: Response, next: NextFunction): void {
  const user = currentUser(req);
  if (!user) {
    if (req.path.startsWith("/api/") || req.originalUrl.startsWith("/api/")) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.redirect("/login");
    return;
  }
  (req as Request & { user: UserRow }).user = user;
  next();
}

export function requireSessionApi(req: Request, res: Response, next: NextFunction): void {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  (req as Request & { user: UserRow }).user = user;
  next();
}

function extractApiToken(req: Request): string | null {
  const header = req.header("authorization");
  if (header && header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const key = req.header("x-api-key");
  if (key && key.trim()) return key.trim();
  return null;
}

export function requireDashboardAccess(req: Request, res: Response, next: NextFunction): void {
  if (!apiTokenConfigured()) {
    next();
    return;
  }
  if (currentUser(req)) {
    next();
    return;
  }
  const token = extractApiToken(req);
  if (token && apiTokenMatches(token)) {
    next();
    return;
  }
  res.status(401).json({ error: "Unauthorized" });
}

export function publicUser(user: UserRow): {
  username: string;
  mustChangePassword: boolean;
} {
  return {
    username: user.username,
    mustChangePassword: user.must_change_password === 1,
  };
}
