import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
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
});
