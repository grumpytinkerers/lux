import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { getDb } from "../src/lib/db.js";
import { boot, cookieHeader, shutdown, TEST_PASS, TEST_USER } from "./helpers.js";

describe("auth", () => {
  let app: ReturnType<typeof boot>["app"];

  beforeEach(() => {
    app = boot().app;
  });

  afterEach(() => {
    shutdown();
  });

  it("seeds the default account only when no user exists, storing a hash", async () => {
    const row = getDb().prepare("SELECT username, password_hash, must_change_password FROM users").get() as {
      username: string;
      password_hash: string;
      must_change_password: number;
    };
    expect(row.username).toBe(TEST_USER);
    expect(row.password_hash.startsWith("scrypt$")).toBe(true);
    expect(row.password_hash.includes(TEST_PASS)).toBe(false);
    expect(row.must_change_password).toBe(1);

    const { initDb, closeDb } = await import("../src/lib/db.js");
    closeDb();
    initDb(process.env.DATA_DIR!);
    const count = getDb().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
    expect(count.n).toBe(1);
  });

  it("logs in and out with an HttpOnly SameSite=Lax cookie", async () => {
    const login = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    expect(login.status).toBe(200);
    const cookie = String(login.headers["set-cookie"]);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await request(app).get("/api/auth/me").set("Cookie", cookieHeader(login));
    expect(me.status).toBe(200);
    expect(me.body.user.mustChangePassword).toBe(true);

    const logout = await request(app).post("/api/auth/logout").set("Cookie", cookieHeader(login));
    expect(logout.status).toBe(200);
    const meAfter = await request(app).get("/api/auth/me").set("Cookie", cookieHeader(login));
    expect(meAfter.status).toBe(401);
  });

  it("protects /settings, /account, /api/settings and source tests", async () => {
    const settingsPage = await request(app).get("/settings");
    expect(settingsPage.status).toBe(302);
    expect(settingsPage.headers.location).toBe("/login");

    const accountPage = await request(app).get("/account");
    expect(accountPage.status).toBe(302);

    const settingsApi = await request(app).get("/api/settings");
    expect(settingsApi.status).toBe(401);

    const sourcesApi = await request(app).get("/api/settings/sources");
    expect(sourcesApi.status).toBe(401);

    const testApi = await request(app).post("/api/sources/plex/test");
    expect(testApi.status).toBe(401);
  });

  it("changes username and password and clears the default-password banner flag", async () => {
    const login = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    const cookie = cookieHeader(login);

    const updated = await request(app)
      .post("/api/auth/account")
      .set("Cookie", cookie)
      .send({
        username: "operator",
        currentPassword: TEST_PASS,
        password: "replacement-secret",
      });
    expect(updated.status).toBe(200);
    expect(updated.body.user.username).toBe("operator");
    expect(updated.body.user.mustChangePassword).toBe(false);

    const oldLogin = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post("/api/auth/login")
      .send({ username: "operator", password: "replacement-secret" });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.user.mustChangePassword).toBe(false);
  });

  it("leaves /api/v1 open until a token is set, then requires Bearer or X-API-Key", async () => {
    const open = await request(app).get("/api/v1/dashboard");
    expect(open.status).toBe(200);

    const login = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    const cookie = cookieHeader(login);
    const generated = await request(app).post("/api/auth/account/token").set("Cookie", cookie).send({});
    expect(generated.status).toBe(200);
    const token = generated.body.token as string;
    expect(token.length).toBeGreaterThan(12);

    const denied = await request(app).get("/api/v1/hosts");
    expect(denied.status).toBe(401);

    const bearer = await request(app).get("/api/v1/hosts").set("Authorization", `Bearer ${token}`);
    expect(bearer.status).toBe(200);

    const header = await request(app).get("/api/v1/network").set("X-API-Key", token);
    expect(header.status).toBe(200);

    const session = await request(app).get("/api/v1/media").set("Cookie", cookie);
    expect(session.status).toBe(200);
  });
});
