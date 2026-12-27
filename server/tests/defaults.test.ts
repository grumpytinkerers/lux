import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { DEFAULT_URLS, SOURCE_CATALOG } from "../src/lib/catalog.js";
import { boot, cookieHeader, shutdown, TEST_PASS, TEST_USER } from "./helpers.js";

const EXPECTED: Record<string, string> = {
  influxdb: "http://influxdb:8181",
  docker: "http://docker-socket-proxy:2375",
  seerr: "http://seerr:5055",
  sonarr: "http://sonarr:8989",
  radarr: "http://radarr:7878",
  sabnzbd: "http://sabnzbd:8080",
  tdarr: "http://tdarr:8265",
  plex: "http://plex:32400",
  tautulli: "http://tautulli:8181",
  tracearr: "http://tracearr:3000",
  immich: "http://immich_server:2283",
  maintainerr: "http://maintainerr:6246",
  gluetun: "http://gluetun:8000",
  glance: "http://glance:8080",
  adguard: "http://adguard:80",
  xyops: "http://xyops:5522",
  sleipnir: "https://speed.valhal.uk",
  homeassistant: "http://homeassistant:8123",
};

describe("default source URLs", () => {
  let app: ReturnType<typeof boot>["app"];

  beforeEach(() => {
    app = boot().app;
  });

  afterEach(() => {
    shutdown();
  });

  it("pre-populates all 18 default URLs", async () => {
    expect(SOURCE_CATALOG).toHaveLength(18);
    expect(DEFAULT_URLS).toEqual(EXPECTED);

    const login = await request(app).post("/api/auth/login").send({ username: TEST_USER, password: TEST_PASS });
    const res = await request(app).get("/api/settings").set("Cookie", cookieHeader(login));
    expect(res.status).toBe(200);
    expect(res.body.logoText).toBe("LUX");
    expect(res.body.sources).toHaveLength(18);
    for (const source of res.body.sources) {
      expect(source.baseUrl).toBe(EXPECTED[source.id]);
      expect(source.enabled).toBe(true);
      expect(source.pollIntervalSeconds).toBeGreaterThanOrEqual(5);
    }
    const influx = res.body.sources.find((s: { id: string }) => s.id === "influxdb");
    expect(influx.db).toBe("metrics");
  });
});
