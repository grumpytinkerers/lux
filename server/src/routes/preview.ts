import { Router } from "express";
import { requireSessionApi } from "../lib/auth.js";
import { readSlice } from "../lib/cache.js";

export const previewRouter = Router();

previewRouter.use(requireSessionApi);

previewRouter.get("/", async (_req, res) => {
  try {
    res.json(await readSlice("dashboard"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "collect failed" });
  }
});
