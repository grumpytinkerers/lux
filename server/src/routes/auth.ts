import { Router } from "express";
import { currentUser, createSession, clearSession, publicUser, requireSessionApi } from "../lib/auth.js";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { getPrimaryUser, getUserByUsername, updateUserAccount } from "../lib/db.js";
import { apiTokenConfigured, generateApiToken, setApiToken } from "../lib/settings.js";

export const authRouter = Router();

authRouter.post("/login", (req, res) => {
  const username = String(req.body?.username ?? "");
  const password = String(req.body?.password ?? "");
  const user = getUserByUsername(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  createSession(res, user.id);
  res.json({ ok: true, user: publicUser(user) });
});

authRouter.post("/logout", (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

authRouter.get("/me", (req, res) => {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.json({
    user: publicUser(user),
    apiTokenSet: apiTokenConfigured(),
  });
});

authRouter.post("/account", requireSessionApi, (req, res) => {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const nextUsername = String(req.body?.username ?? user.username).trim();
  const currentPassword = String(req.body?.currentPassword ?? "");
  const nextPassword = req.body?.password === undefined ? "" : String(req.body.password);
  if (!nextUsername) {
    res.status(400).json({ error: "Username required" });
    return;
  }
  if (!verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }
  const taken = getUserByUsername(nextUsername);
  if (taken && taken.id !== user.id) {
    res.status(409).json({ error: "Username already in use" });
    return;
  }
  let hash = user.password_hash;
  let mustChange = user.must_change_password === 1;
  if (nextPassword) {
    if (nextPassword.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }
    hash = hashPassword(nextPassword);
    mustChange = false;
  }
  updateUserAccount(user.id, nextUsername, hash, mustChange);
  const updated = getPrimaryUser();
  res.json({ ok: true, user: updated ? publicUser(updated) : publicUser(user) });
});

authRouter.post("/account/token", requireSessionApi, (req, res) => {
  const clear = Boolean(req.body?.clear);
  if (clear) {
    setApiToken(null);
    res.json({ ok: true, apiTokenSet: false });
    return;
  }
  const provided = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (provided) {
    if (provided.length < 12) {
      res.status(400).json({ error: "Token must be at least 12 characters" });
      return;
    }
    setApiToken(provided);
    res.json({ ok: true, apiTokenSet: true });
    return;
  }
  const token = generateApiToken();
  res.json({ ok: true, apiTokenSet: true, token });
});
