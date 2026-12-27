import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { boot, cookieHeader, shutdown, TEST_PASS, TEST_USER } from "./helpers.js";

describe("dashboard preview api", () => {
  let app: ReturnType<typeof boot>["app"];

  beforeEach(() => {
    app = boot().app;
  });

  afterEach(() => {
    shutdown();
  });

  it("rejects unauthenticated GET /api/preview with 401", async () => {
    const res = await request(app).get("/api/preview");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Unauthorized");
  });

  it("returns live dashboard JSON for a logged-in admin even when a tvOS API token is enabled", async () => {
    const login = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    expect(login.status).toBe(200);
    const cookie = cookieHeader(login);

    const generated = await request(app).post("/api/auth/account/token").set("Cookie", cookie).send({});
    expect(generated.status).toBe(200);
    const token = generated.body.token as string;
    expect(token.length).toBeGreaterThan(12);

    const deniedV1 = await request(app).get("/api/v1/dashboard");
    expect(deniedV1.status).toBe(401);

    const bearerDeniedPreview = await request(app).get("/api/preview").set("Authorization", `Bearer ${token}`);
    expect(bearerDeniedPreview.status).toBe(401);

    const preview = await request(app).get("/api/preview").set("Cookie", cookie);
    expect(preview.status).toBe(200);
    expect(preview.body.generatedAt).toBeTruthy();
    expect(preview.body.logoText).toBeTruthy();
    expect(Array.isArray(preview.body.hosts)).toBe(true);
    expect(preview.body.wan).toBeTypeOf("object");
    expect(preview.body.containers).toBeTypeOf("object");

    const dashboard = await request(app).get("/api/v1/dashboard").set("Authorization", `Bearer ${token}`);
    expect(dashboard.status).toBe(200);
    expect(preview.body.generatedAt).toBe(dashboard.body.generatedAt);
    expect(preview.body.logoText).toBe(dashboard.body.logoText);
    expect(preview.body.hosts).toEqual(dashboard.body.hosts);
  });
});
