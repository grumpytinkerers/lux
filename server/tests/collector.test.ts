import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { collectSnapshot } from "../src/lib/collect.js";
import { setFetch } from "../src/lib/http.js";
import { assertTimeFilter, influxQueryUrl, influxSql } from "../src/lib/influx.js";
import { updateSource } from "../src/lib/settings.js";
import { boot, shutdown } from "./helpers.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("collector and api shaping", () => {
  beforeEach(() => {
    boot();
  });

  afterEach(() => {
    shutdown();
  });

  it("enforces a time filter on every InfluxDB SQL query", () => {
    expect(() => assertTimeFilter("SELECT * FROM cpu")).toThrow(/time filter/);
    expect(() => assertTimeFilter("SELECT * FROM cpu WHERE host = 'odin'")).toThrow(/time filter/);
    const sql = influxSql("cpu", "15 minutes", "cpu = 'cpu-total'");
    expect(sql).toMatch(/WHERE time > now\(\) - interval '15 minutes'/);
    const url = influxQueryUrl("http://influxdb:8181", "metrics", sql);
    expect(url).toContain("/api/v3/query_sql");
    expect(url).toContain("db=metrics");
    expect(url).toContain("format=json");
    const q = new URL(url).searchParams.get("q") || "";
    expect(q).toContain("WHERE time > now() - interval '15 minutes'");
  });

  it("shapes host, network, media, and container payloads and degrades per source", async () => {
    updateSource("influxdb", { fields: { token: "influx-token" } });
    updateSource("plex", { fields: { token: "plex-token" } });
    updateSource("tautulli", { fields: { apiKey: "tautulli-key" } });

    const seenSql: string[] = [];
    setFetch(async (input) => {
      const url = String(input);
      if (url.includes("/api/v3/query_sql")) {
        const parsed = new URL(url);
        const q = parsed.searchParams.get("q") || "";
        seenSql.push(q);
        expect(q).toMatch(/WHERE time > now\(\) - interval '/);
        if (q.includes("FROM cpu")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu-total", usage_idle: 80 },
          ]);
        }
        if (q.includes("FROM mem")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", used_percent: 41.2, used: 1, total: 2 }]);
        }
        if (q.includes("FROM system")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", load1: 0.4, uptime: 1000 }]);
        }
        if (q.includes("FROM disk")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", path: "/", used_percent: 55 }]);
        }
        if (q.includes("FROM net")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", interface: "eth0", bytes_recv: 10, bytes_sent: 20 }]);
        }
        if (q.includes("FROM mdstat")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", device: "md0" }]);
        }
        if (q.includes("FROM smart")) {
          return jsonResponse([]);
        }
        if (q.includes("FROM router_wan")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", ip: "203.0.113.10" }]);
        }
        if (q.includes("FROM lan_clients")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", mac: "aa:bb", ip: "10.0.0.20" }]);
        }
        if (q.includes("FROM gluetun_publicip")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", public_ip: "198.51.100.9" }]);
        }
        if (q.includes("FROM gluetun_vpn")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", status: "running" }]);
        }
        if (q.includes("FROM adguard_raw") || q.includes("FROM xyops_raw")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", payload: "{}" }]);
        }
        return jsonResponse([]);
      }
      if (url.includes("docker-socket-proxy")) {
        return jsonResponse([{ Id: "abc", Names: ["/plex"], Image: "plex", State: "running", Status: "Up" }]);
      }
      if (url.includes("plex:32400")) {
        return jsonResponse({ MediaContainer: { size: 1 } });
      }
      if (url.includes("tautulli")) {
        return jsonResponse({ response: { data: { stream_count: 1 } } });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    expect(seenSql.length).toBeGreaterThan(8);
    expect(seenSql.every((q) => /WHERE time > now\(\) - interval '/.test(q))).toBe(true);

    const hosts = snap.hosts as { hosts: Array<{ host: string; cpu: { usagePercent: number } }> };
    expect(hosts.hosts[0]?.host).toBe("odin");
    expect(hosts.hosts[0]?.cpu.usagePercent).toBe(20);

    const containers = snap.containers as { containers: Array<{ names: string[] }> };
    expect(containers.containers[0]?.names).toContain("plex");

    const media = snap.media as { plex: unknown; seerr: unknown };
    expect(media.plex).toBeTruthy();

    expect(snap.sources.influxdb?.status).toBe("ok");
    expect(snap.sources.docker?.status).toBe("ok");
    expect(snap.sources.seerr?.status).not.toBe("ok");
    expect((snap.dashboard as { sources: Record<string, unknown> }).sources.influxdb).toBeTruthy();
  });

  it("returns shaped /api/v1 payloads without failing the whole response", async () => {
    const { createApp } = await import("../src/app.js");
    const app = createApp();
    setFetch(async () => jsonResponse({ error: "down" }, 503));

    for (const path of ["/api/v1/dashboard", "/api/v1/network", "/api/v1/media", "/api/v1/containers", "/api/v1/hosts"]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.body.sources).toBeTruthy();
      expect(res.body.sources.influxdb.status).toMatch(/unconfigured|unreachable|error|disabled/);
    }
  });
});
