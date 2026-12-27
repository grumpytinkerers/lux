import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { boot, shutdown } from "./helpers.js";

describe("health", () => {
  let app: ReturnType<typeof boot>["app"];

  beforeEach(() => {
    app = boot().app;
  });

  afterEach(() => {
    shutdown();
  });

  it("exposes GET /healthz", async () => {
    const res = await request(app).get("/healthz");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
