import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { currentUser, requireSession } from "./lib/auth.js";
import { authRouter } from "./routes/auth.js";
import { settingsRouter, sourceTestRouter } from "./routes/settings.js";
import { apiV1Router } from "./routes/api.js";
import { previewRouter } from "./routes/preview.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function publicDir(): string {
  const candidates = [
    process.env.STATIC_DIR,
    path.join(__dirname, "../public"),
    path.join(__dirname, "../../public"),
    path.join(process.cwd(), "public"),
  ].filter(Boolean) as string[];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "index.html"))) return dir;
  }
  return candidates[0] ?? path.join(__dirname, "../public");
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/sources", sourceTestRouter);
  app.use("/api/v1", apiV1Router);
  app.use("/api/preview", previewRouter);

  const staticDir = publicDir();
  app.use(express.static(staticDir, { index: false }));

  app.get("/login", (_req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });

  app.get(["/settings", "/account"], requireSession, (_req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });

  app.get("/", (req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });

  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      res.status(404).json({ error: "not found" });
      return;
    }
    if (currentUser(req) || req.path === "/login") {
      res.sendFile(path.join(staticDir, "index.html"));
      return;
    }
    res.redirect("/login");
  });

  return app;
}
