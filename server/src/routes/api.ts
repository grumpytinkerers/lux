import { Router } from "express";
import { requireDashboardAccess } from "../lib/auth.js";
import { readSlice, refreshSnapshot } from "../lib/cache.js";

export const apiV1Router = Router();

apiV1Router.use(requireDashboardAccess);

apiV1Router.get("/dashboard", async (_req, res) => {
  try {
    res.json(await readSlice("dashboard"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});

apiV1Router.get("/network", async (_req, res) => {
  try {
    res.json(await readSlice("network"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});

apiV1Router.get("/media", async (_req, res) => {
  try {
    res.json(await readSlice("media"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});

apiV1Router.get("/containers", async (_req, res) => {
  try {
    res.json(await readSlice("containers"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});

apiV1Router.get("/hosts", async (_req, res) => {
  try {
    res.json(await readSlice("hosts"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});

apiV1Router.get("/snapshot", async (_req, res) => {
  try {
    res.json(await refreshSnapshot(false));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});
