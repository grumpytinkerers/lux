import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { kvGet, kvSet } from "../src/lib/db.js";
import { loadSettings } from "../src/lib/settings.js";
import { boot, cookieHeader, shutdown, TEST_PASS, TEST_USER } from "./helpers.js";

async function login(app: ReturnType<typeof boot>["app"]) {
  const res = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
  return cookieHeader(res);
}

describe("settings", () => {
  let app: ReturnType<typeof boot>["app"];

  beforeEach(() => {
    app = boot().app;
  });

  afterEach(() => {
    shutdown();
  });

  it("persists source config and masks secrets on GET", async () => {
    const cookie = await login(app);
    const saved = await request(app)
      .put("/api/settings/sources/plex")
      .set("Cookie", cookie)
      .send({
        enabled: true,
        baseUrl: "http://plex:32400",
        pollIntervalSeconds: 45,
        fields: { token: "plex-secret-token" },
      });
    expect(saved.status).toBe(200);
    expect(saved.body.fields[0].has_secret).toBe(true);
    expect(saved.body.fields[0].value).toBe("********");
    expect(JSON.stringify(saved.body)).not.toContain("plex-secret-token");

    const got = await request(app).get("/api/settings").set("Cookie", cookie);
    const plex = got.body.sources.find((s: { id: string }) => s.id === "plex");
    expect(plex.pollIntervalSeconds).toBe(45);
    expect(plex.fields[0].has_secret).toBe(true);
    expect(plex.fields[0].value).toBe("********");
    expect(loadSettings().sources.plex?.secrets.token).toBe("plex-secret-token");
  });

  it("keeps an existing secret when the update field is blank", async () => {
    const cookie = await login(app);
    await request(app)
      .put("/api/settings/sources/sonarr")
      .set("Cookie", cookie)
      .send({ fields: { apiKey: "sonarr-secret" } });

    const blank = await request(app)
      .put("/api/settings/sources/sonarr")
      .set("Cookie", cookie)
      .send({ enabled: false, fields: { apiKey: "" } });
    expect(blank.status).toBe(200);
    expect(blank.body.enabled).toBe(false);
    expect(blank.body.fields[0].has_secret).toBe(true);
    expect(loadSettings().sources.sonarr?.secrets.apiKey).toBe("sonarr-secret");
  });

  it("updates cache TTL", async () => {
    const cookie = await login(app);
    const res = await request(app)
      .put("/api/settings")
      .set("Cookie", cookie)
      .send({ cacheTtlSeconds: 45, influxWindow: "10 minutes" });
    expect(res.status).toBe(200);
    expect(res.body.cacheTtlSeconds).toBe(45);
    expect(res.body.influxWindow).toBe("10 minutes");
  });

  it("defaults logoText to LUX and includes it in GET /api/v1/dashboard", async () => {
    const cookie = await login(app);
    const settings = await request(app).get("/api/settings").set("Cookie", cookie);
    expect(settings.status).toBe(200);
    expect(settings.body.logoText).toBe("LUX");
    expect(loadSettings().logoText).toBe("LUX");

    const dash = await request(app).get("/api/v1/dashboard");
    expect(dash.status).toBe(200);
    expect(dash.body.logoText).toBe("LUX");
  });

  it("trims logoText, caps it at 32 characters, and falls back to LUX when blank", async () => {
    const cookie = await login(app);

    const trimmed = await request(app)
      .put("/api/settings")
      .set("Cookie", cookie)
      .send({ logoText: "  Valhal Network  " });
    expect(trimmed.status).toBe(200);
    expect(trimmed.body.logoText).toBe("Valhal Network");
    expect(loadSettings().logoText).toBe("Valhal Network");

    const capped = await request(app)
      .put("/api/settings")
      .set("Cookie", cookie)
      .send({ logoText: "  ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890  " });
    expect(capped.status).toBe(200);
    expect(capped.body.logoText).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ123456");
    expect(capped.body.logoText).toHaveLength(32);

    const blank = await request(app)
      .put("/api/settings")
      .set("Cookie", cookie)
      .send({ logoText: "   " });
    expect(blank.status).toBe(200);
    expect(blank.body.logoText).toBe("LUX");
    expect(loadSettings().logoText).toBe("LUX");
  });

  it("persists logoText and returns it from GET /api/v1/dashboard", async () => {
    const cookie = await login(app);
    const saved = await request(app)
      .put("/api/settings")
      .set("Cookie", cookie)
      .send({ logoText: "Valhal Network" });
    expect(saved.status).toBe(200);
    expect(saved.body.logoText).toBe("Valhal Network");

    const reloaded = await request(app).get("/api/settings").set("Cookie", cookie);
    expect(reloaded.body.logoText).toBe("Valhal Network");
    expect(loadSettings().logoText).toBe("Valhal Network");

    const dash = await request(app).get("/api/v1/dashboard");
    expect(dash.status).toBe(200);
    expect(dash.body.logoText).toBe("Valhal Network");
  });

  it("loads saved settings that still contain a tautulli source key", async () => {
    const current = JSON.parse(kvGet("settings") || "{}") as { sources?: Record<string, unknown> };
    current.sources = {
      ...(current.sources ?? {}),
      tautulli: {
        enabled: true,
        baseUrl: "http://tautulli:8181",
        pollIntervalSeconds: 30,
        secrets: { apiKey: "legacy-tautulli-key" },
        extras: {},
      },
    };
    kvSet("settings", JSON.stringify(current));
    const loaded = loadSettings();
    expect(loaded.sources.tracearr?.baseUrl).toBe("http://tracearr:3000");
    expect(loaded.sources.tautulli?.baseUrl).toBe("http://tautulli:8181");
    expect(loaded.sources.plex?.baseUrl).toBe("http://plex:32400");
  });
});
