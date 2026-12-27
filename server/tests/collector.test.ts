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
    updateSource("adguard", { fields: { username: "admin", password: "adguard-pass" } });
    updateSource("tracearr", { fields: { token: "tracearr-token" } });
    updateSource("sleipnir", { fields: { apiKey: "sleipnir-key" } });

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
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "valhal", device: "md0", activity_state: "clean", level: "raid5", active: 5 }]);
        }
        if (q.includes("FROM smart")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "valhal", device: "sda", temp_c: 36, health_ok: true }]);
        }
        if (q.includes("FROM router_wan")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", ip: "203.0.113.10", bytes_recv: 2000, bytes_sent: 1000 },
            { time: "2026-12-27T10:59:00Z", ip: "203.0.113.10", bytes_recv: 1000, bytes_sent: 500 },
          ]);
        }
        if (q.includes("FROM lan_clients")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", hostname: "appletv", mac: "aa:bb", ip: "10.0.0.20", bytes_recv: 50, bytes_sent: 25 }]);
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
      if (url.includes("docker-socket-proxy") && url.includes("/stats")) {
        return jsonResponse({
          cpu_stats: { cpu_usage: { total_usage: 200 }, system_cpu_usage: 2000, online_cpus: 2 },
          precpu_stats: { cpu_usage: { total_usage: 100 }, system_cpu_usage: 1000 },
          memory_stats: { usage: 2000, limit: 8000, stats: { cache: 0 } },
        });
      }
      if (url.includes("docker-socket-proxy")) {
        return jsonResponse([{ Id: "abc", Names: ["/plex"], Image: "plex", State: "running", Status: "Up 2 hours", Created: 1700000000 }]);
      }
      if (url.includes("plex:32400")) {
        return jsonResponse({ MediaContainer: { size: 1 } });
      }
      if (url.includes("tautulli")) {
        return jsonResponse({ response: { data: { stream_count: 1 } } });
      }
      if (url.includes("sleipnir") && url.includes("/results/latest")) {
        return jsonResponse({ data: { id: 9, download: 125000000, upload: 25000000, ping: 8.2, status: "completed", created_at: "2026-12-27 11:00:00" } });
      }
      if (url.includes("sleipnir") && url.includes("/results")) {
        return jsonResponse({
          data: [
            { id: 9, download: 125000000, upload: 25000000, ping: 8.2, status: "completed", created_at: "2026-12-27 11:00:00" },
            { id: 8, download: 120000000, upload: 24000000, ping: 8.8, status: "completed", created_at: "2026-12-27 10:00:00" },
          ],
        });
      }
      if (url.includes("/control/stats")) {
        return jsonResponse({
          num_dns_queries: 1000,
          num_blocked_filtering: 200,
          top_blocked_domains: [{ "ads.example": 40 }],
        });
      }
      if (url.includes("/api/v1/public/streams") || url.includes("/api/v2/public/streams")) {
        return jsonResponse({
          data: [
            {
              id: "s1",
              username: "David",
              mediaTitle: "Arrival",
              player: "Apple TV",
              state: "playing",
              bitrate: 18000,
              geoLat: 51.5,
              geoLon: -0.12,
              geoCity: "London",
            },
          ],
          summary: { total: 1, totalBitrate: "18.0 Mbps" },
        });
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

    const dash = snap.dashboard as {
      wan: { ip: string; rxHistory: unknown[] };
      speedtest: { downloadMbps: number; sparkline: unknown[] };
      adguard: { blockPercent: number; topBlockedDomain: string };
      storage: { device: string; raidState: string; temps: Array<{ celsius: number }> };
      containers: { items: Array<{ cpuPercent: number | null; name: string }> };
      lanClients: Array<{ hostname: string }>;
      streams: { active: Array<{ title: string; lat: number }> };
    };
    expect(dash.wan.ip).toBe("203.0.113.10");
    expect(dash.wan.rxHistory.length).toBeGreaterThan(0);
    expect(dash.speedtest.downloadMbps).toBe(1000);
    expect(dash.speedtest.sparkline.length).toBeGreaterThan(0);
    expect(dash.adguard.blockPercent).toBe(20);
    expect(dash.adguard.topBlockedDomain).toBe("ads.example");
    expect(dash.storage.device).toBe("md0");
    expect(dash.storage.raidState).toBe("clean");
    expect(dash.storage.temps[0]?.celsius).toBe(36);
    expect(dash.containers.items[0]?.name).toBe("plex");
    expect(dash.containers.items[0]?.cpuPercent).toBe(20);
    expect(dash.lanClients[0]?.hostname).toBe("appletv");
    expect(dash.streams.active[0]?.title).toBe("Arrival");
    expect(dash.streams.active[0]?.lat).toBe(51.5);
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

    const dash = await request(app).get("/api/v1/dashboard");
    expect(dash.body.speedtest).toBeTruthy();
    expect(Array.isArray(dash.body.speedtest.sparkline)).toBe(true);
    expect(Array.isArray(dash.body.adguard.topBlocked)).toBe(true);
    expect(Array.isArray(dash.body.streams.active)).toBe(true);
    expect(Array.isArray(dash.body.containers.items)).toBe(true);
    expect(Array.isArray(dash.body.lanClients)).toBe(true);
    expect(dash.body.storage.device).toBe("md0");
    expect(dash.body.vpn).toBeTruthy();
  });
});
