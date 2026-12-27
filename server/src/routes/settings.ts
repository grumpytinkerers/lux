import { Router } from "express";
import { requireSessionApi } from "../lib/auth.js";
import { sourceById } from "../lib/catalog.js";
import { testSource } from "../lib/probe.js";
import { publicSettings, updateGlobalSettings, updateSource } from "../lib/settings.js";
import { resetCache } from "../lib/cache.js";

export const settingsRouter = Router();

settingsRouter.use(requireSessionApi);

settingsRouter.get("/", (_req, res) => {
  res.json(publicSettings());
});

settingsRouter.put("/", (req, res) => {
  try {
    updateGlobalSettings({
      cacheTtlSeconds: req.body?.cacheTtlSeconds,
      influxWindow: req.body?.influxWindow,
      logoText: req.body?.logoText,
    });
    resetCache();
    res.json(publicSettings());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "invalid settings" });
  }
});

settingsRouter.get("/sources", (_req, res) => {
  res.json({ sources: publicSettings().sources });
});

settingsRouter.put("/sources/:id", (req, res) => {
  const id = String(req.params.id);
  if (!sourceById(id)) {
    res.status(404).json({ error: "unknown source" });
    return;
  }
  try {
    updateSource(id, req.body ?? {});
    resetCache();
    res.json(publicSettings().sources.find((s) => s.id === id));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "invalid source" });
  }
});

export const sourceTestRouter = Router();
sourceTestRouter.post("/:id/test", requireSessionApi, async (req, res) => {
  const id = String(req.params.id);
  if (!sourceById(id)) {
    res.status(404).json({ error: "unknown source" });
    return;
  }
  const result = await testSource(id);
  res.json(result);
});
