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
        if (q.includes("FROM docker_container_cpu")) return jsonResponse([]);
        if (q.includes("FROM docker_container_mem")) return jsonResponse([]);
        if (q.includes("FROM docker_container_net")) return jsonResponse([]);
        if (q.includes("FROM docker_container_blkio")) return jsonResponse([]);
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
        if (q.includes("FROM diskio")) return jsonResponse([]);
        if (q.includes("FROM disk")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", path: "/", used_percent: 55 }]);
        }
        if (q.includes("FROM netstat")) return jsonResponse([]);
        if (q.includes("FROM sensors")) return jsonResponse([]);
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
      if (url.includes("/api/v1/public/users")) {
        return jsonResponse({ data: [{ username: "David", sessionCount: 42 }] });
      }
      if (url.includes("/api/v1/results/latest")) {
        return jsonResponse({ data: { id: 9, download: 125000000, upload: 25000000, ping: 8.2, status: "completed", created_at: "2026-12-27 11:00:00" } });
      }
      if (url.includes("/api/v1/results")) {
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
      wan: { ip: string; rxHistory: Array<{ value: number }>; rxBps: number };
      speedtest: { downloadMbps: number; sparkline: unknown[] };
      adguard: { blockPercent: number; topBlockedDomain: string };
      storage: { device: string; raidState: string; temps: Array<{ celsius: number }> };
      containers: { items: Array<{ cpuPercent: number | null; name: string }> };
      lanClients: Array<{ hostname: string }>;
      streams: { active: Array<{ title: string; lat: number }> };
    };
    expect(dash.wan.ip).toBe("203.0.113.10");
    expect(dash.wan.rxHistory.length).toBeGreaterThan(0);
    expect(dash.wan.rxHistory[0]?.value).toBeGreaterThanOrEqual(0);
    expect(dash.wan.rxBps).toBeGreaterThan(0);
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

  it("shapes expanded host, container, lan, adguard, and media collector fields", async () => {
    updateSource("influxdb", { fields: { token: "influx-token" } });
    updateSource("seerr", { fields: { apiKey: "seerr-key" } });
    updateSource("tracearr", { fields: { token: "tracearr-token" } });
    updateSource("adguard", { fields: { username: "admin", password: "adguard-pass" } });
    updateSource("sleipnir", { fields: { apiKey: "sleipnir-key" } });
    updateSource("tdarr", { fields: { apiKey: "tdarr-key" } });

    setFetch(async (input) => {
      const url = String(input);
      if (url.includes("/api/v3/query_sql")) {
        const q = new URL(url).searchParams.get("q") || "";
        expect(q).toMatch(/WHERE time > now\(\) - interval '/);
        if (q.includes("FROM docker_container_cpu")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", container_name: "plex", usage_percent: 11.5 }]);
        }
        if (q.includes("FROM docker_container_mem")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", container_name: "plex", usage: 2000, limit: 8000, usage_percent: 25 }]);
        }
        if (q.includes("FROM docker_container_net")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:10Z", host: "odin", container_name: "plex", rx_bytes: 9000, tx_bytes: 3000 },
            { time: "2026-12-27T11:00:00Z", host: "odin", container_name: "plex", rx_bytes: 4000, tx_bytes: 1000 },
          ]);
        }
        if (q.includes("FROM docker_container_blkio")) {
          return jsonResponse([
            {
              time: "2026-12-27T11:00:10Z",
              host: "odin",
              container_name: "plex",
              io_service_bytes_recursive_read: 4000,
              io_service_bytes_recursive_write: 1500,
            },
            {
              time: "2026-12-27T11:00:00Z",
              host: "odin",
              container_name: "plex",
              io_service_bytes_recursive_read: 2000,
              io_service_bytes_recursive_write: 500,
            },
          ]);
        }
        if (q.includes("FROM cpu")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu-total", usage_idle: 70, usage_system: 8, usage_user: 18, usage_iowait: 3, usage_steal: 1 },
            { time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu0", usage_idle: 60, usage_system: 10, usage_user: 25, usage_iowait: 5 },
            { time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu1", usage_idle: 80, usage_system: 6, usage_user: 12, usage_iowait: 2 },
            { time: "2026-12-27T11:00:00Z", host: "heimdall", cpu: "cpu-total", usage_idle: 90, usage_system: 4, usage_user: 5, usage_iowait: 1, usage_steal: 0 },
          ]);
        }
        if (q.includes("FROM mem")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", host: "odin", used_percent: 41.2, used: 412, total: 1000, free: 400, cached: 188, available: 588 },
          ]);
        }
        if (q.includes("FROM system")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", load1: 0.4, load5: 0.5, load15: 0.6, uptime: 1000, n_cpus: 2 }]);
        }
        if (q.includes("FROM diskio")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:10Z", host: "odin", name: "sda", read_bytes: 2000, write_bytes: 1000 },
            { time: "2026-12-27T11:00:00Z", host: "odin", name: "sda", read_bytes: 1000, write_bytes: 400 },
          ]);
        }
        if (q.includes("FROM netstat")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", tcp_retrans_segs: 5, tcp_out_segs: 1000, tcp_active_opens: 12, tcp_passive_opens: 8, tcp_attempt_fails: 1 }]);
        }
        if (q.includes("FROM sensors")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", temp_input: 47.5 }]);
        }
        if (q.includes("FROM net")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:10Z", host: "odin", interface: "eth0", bytes_recv: 2500, bytes_sent: 1500 },
            { time: "2026-12-27T11:00:00Z", host: "odin", interface: "eth0", bytes_recv: 1500, bytes_sent: 900 },
          ]);
        }
        if (q.includes("FROM lan_clients")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:10Z", hostname: "appletv", device: "appletv", mac: "aa:bb", ip: "10.0.0.20", group: "lan", band: "5ghz", bytes_recv: 250, bytes_sent: 80 },
            { time: "2026-12-27T11:00:00Z", hostname: "appletv", device: "appletv", mac: "aa:bb", ip: "10.0.0.20", group: "lan", band: "5ghz", bytes_recv: 150, bytes_sent: 40 },
          ]);
        }
        if (q.includes("FROM mdstat") || q.includes("FROM smart") || q.includes("FROM disk") || q.includes("FROM router_wan") || q.includes("FROM gluetun") || q.includes("FROM adguard_raw") || q.includes("FROM xyops_raw")) {
          return jsonResponse([]);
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
        return jsonResponse([{ Id: "abc", Names: ["/plex"], Image: "plex", State: "running", Status: "Up 2 hours (healthy)", Created: 1700000000 }]);
      }
      if (url.includes("/control/stats")) {
        return jsonResponse({
          num_dns_queries: 1000,
          num_blocked_filtering: 200,
          avg_processing_time: 0.012,
          dns_queries: [10, 20, 30],
          blocked_filtering: [1, 2, 3],
          top_blocked_domains: [{ "ads.example": 40 }],
          top_queried_domains: [{ "plex.tv": 12 }],
        });
      }
      if (url.includes("/api/v1/results/latest")) {
        return jsonResponse({
          data: {
            id: 9,
            download_bits: 934000000,
            upload_bits: 112000000,
            ping: 8.2,
            udp_rtt_ms: 7.4,
            udp_jitter_ms: 1.1,
            udp_loss_pct: 0.2,
            status: "completed",
            created_at: "2026-12-27 11:00:00",
            data: { server: "Cloudflare" },
          },
        });
      }
      if (url.includes("/api/v1/results")) {
        return jsonResponse({
          data: [
            {
              id: 9,
              download_bits: 934000000,
              upload_bits: 112000000,
              ping: 8.2,
              udp_rtt_ms: 7.4,
              udp_jitter_ms: 1.1,
              udp_loss_pct: 0.2,
              status: "completed",
              created_at: "2026-12-27 11:00:00",
              data: { server: "Cloudflare" },
            },
          ],
        });
      }
      if (url.includes("/api/v1/request/count")) {
        return jsonResponse({ pending: 1, approved: 2, processing: 0, available: 4, total: 7 });
      }
      if (url.includes("/api/v1/request")) {
        return jsonResponse({
          results: [
            {
              id: 3,
              type: "movie",
              status: 1,
              createdAt: "2026-12-27T10:00:00Z",
              media: { title: "Heat 2", mediaType: "movie" },
              requestedBy: { displayName: "David" },
            },
          ],
        });
      }
      if (url.includes("/api/v1/public/users") || url.includes("/api/v2/public/users")) {
        return jsonResponse({ data: [{ id: "u1", username: "David", sessionCount: 42, plays: 42 }] });
      }
      if (url.includes("/api/v1/public/history") || url.includes("/api/v2/public/history")) {
        return jsonResponse({ data: [{ mediaType: "movie", mediaTitle: "Arrival", startedAt: "2026-12-27T10:00:00Z", user: { username: "David" }, durationMs: 9000_000 }] });
      }
      if (url.includes("/api/v2/get-nodes")) {
        return jsonResponse([{ workers: [{ fps: 48 }, { fps: 36 }] }]);
      }
      if (url.includes("/api/v2/status")) {
        return jsonResponse({ queue: 4, transcodes: 2 });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const dash = snap.dashboard as {
      hosts: Array<{
        host: string;
        cpuPercent: number;
        tempC: number;
        coreCount: number;
        cpu: { sysPct: number; cores: Array<{ id: string; totalPct: number }> };
        mem: { freeBytes: number; cachedBytes: number; usedPct: number };
        network: { rxBps: number; retransPct: number; tcpActive: number; rxHistory: Array<{ value: number }> };
        diskIo: { readBps: number; writeTotalBytes: number };
        rxHistory: Array<{ value: number }>;
      }>;
      containers: { items: Array<{ name: string; cpuPct: number; memUsedBytes: number; netRxBytes: number; blockWriteBytes: number; netRxBps: number; blockWriteBps: number; health: string }> };
      lanClients: Array<{ hostname: string; group: string; band: string; rxBps: number }>;
      adguard: { blockRatePct: number; hourlyQueries: number[]; topQueriedDomains: Array<{ name: string }> };
      speedtest: { downloadMbps: number; jitterMs: number; lossPct: number; server: string };
      streams: { users: Array<{ name: string; plays: number }> };
      media: { seerr: { requests: Array<{ title: string; requestedBy: string }> }; tdarr: { fps: number; workers: number } };
    };

    const odin = dash.hosts.find((host) => host.host === "odin");
    expect(odin?.cpuPercent).toBe(30);
    expect(odin?.cpu.sysPct).toBe(8);
    expect(odin?.cpu.cores).toHaveLength(2);
    expect(odin?.cpu.cores[0]?.totalPct).toBe(40);
    expect(odin?.coreCount).toBe(2);
    expect(odin?.tempC).toBe(48);
    expect(odin?.mem.freeBytes).toBe(400);
    expect(odin?.mem.cachedBytes).toBe(188);
    expect(odin?.network.rxBps).toBe(100);
    expect(odin?.network.retransPct).toBe(0.5);
    expect(odin?.network.tcpActive).toBe(12);
    expect(odin?.network.rxHistory[0]?.value).toBe(100);
    expect(odin?.rxHistory[0]?.value).toBe(100);
    expect(odin?.diskIo.readBps).toBe(100);
    expect(odin?.diskIo.writeTotalBytes).toBe(1000);
    expect(dash.containers.items[0]?.name).toBe("plex");
    expect(dash.containers.items[0]?.cpuPct).toBe(11.5);
    expect(dash.containers.items[0]?.memUsedBytes).toBe(2000);
    expect(dash.containers.items[0]?.netRxBytes).toBe(9000);
    expect(dash.containers.items[0]?.blockWriteBytes).toBe(1500);
    expect(dash.containers.items[0]?.netRxBps).toBe(500);
    expect(dash.containers.items[0]?.blockWriteBps).toBe(100);
    expect(dash.lanClients[0]?.hostname).toBe("appletv");
    expect(dash.lanClients[0]?.group).toBe("lan");
    expect(dash.lanClients[0]?.band).toBe("5ghz");
    expect(dash.lanClients[0]?.rxBps).toBe(10);
    expect(dash.adguard.blockRatePct).toBe(20);
    expect(dash.adguard.hourlyQueries).toEqual([10, 20, 30]);
    expect(dash.adguard.topQueriedDomains[0]?.name).toBe("plex.tv");
    expect(dash.speedtest.downloadMbps).toBe(934);
    expect(dash.speedtest.jitterMs).toBe(1.1);
    expect(dash.speedtest.lossPct).toBe(0.2);
    expect(dash.speedtest.server).toBe("Cloudflare");
    expect(dash.streams.users[0]?.name).toBe("David");
    expect(dash.media.seerr.requests[0]?.title).toBe("Heat 2");
    expect(dash.media.seerr.requests[0]?.requestedBy).toBe("David");
    expect(dash.media.tdarr.fps).toBe(42);
    expect(dash.media.tdarr.workers).toBe(2);
  });

  it("falls back to Sleipnir no-auth chart and latest endpoints when no token is configured", async () => {
    const seen: string[] = [];
    setFetch(async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/api/speedtest/latest")) {
        return jsonResponse({
          data: {
            id: 5448,
            download: 890.78,
            upload: 98.85,
            ping: 39.39,
            created_at: "2026-12-27T12:33:28.000000+00:00",
            server_name: "Cloudflare",
          },
        });
      }
      if (url.includes("/chart.json")) {
        return jsonResponse({
          points: [
            { t: "2026-12-27 12:18:00", ts: 1798373880, down: 871.4, up: 98.5, ping: 42.8, udp: 8.8, failed: false },
            { t: "2026-12-27 12:33:28", ts: 1798374808, down: 890.78, up: 98.85, ping: 39.39, udp: 8.78, failed: false },
          ],
        });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    expect(seen.some((url) => url.includes("/api/speedtest/latest"))).toBe(true);
    expect(seen.some((url) => url.includes("/chart.json?range=24h"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v1/results"))).toBe(false);
    const dash = snap.dashboard as {
      speedtest: { downloadMbps: number; uploadMbps: number; pingMs: number; history: Array<{ downloadMbps: number; pingMs: number }>; server: string };
    };
    expect(dash.speedtest.downloadMbps).toBe(890.8);
    expect(dash.speedtest.uploadMbps).toBe(98.9);
    expect(dash.speedtest.pingMs).toBe(39.4);
    expect(dash.speedtest.history).toHaveLength(2);
    expect(dash.speedtest.history[0]?.downloadMbps).toBe(871.4);
    expect(dash.speedtest.history[1]?.pingMs).toBe(8.8);
    expect(snap.sources.sleipnir?.status).toBe("ok");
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

  it("rounds and sanitizes numeric dashboard outputs", async () => {
    const { hasExcessPrecision, sanitizeNumbers } = await import("../src/lib/round.js");
    const dirty = {
      cpuPercent: 60.1565631760309,
      memPercent: 41.24999,
      pingMs: 39.3944,
      downloadMbps: 890.784,
      tempC: 47.5,
      load1: 1.23456,
      usedTb: 28.444,
      nested: { jitterMs: 1.166, lossPct: 0.249, celsius: 36.6 },
    };
    const clean = sanitizeNumbers(dirty);
    expect(clean.cpuPercent).toBe(60.2);
    expect(clean.memPercent).toBe(41.2);
    expect(clean.pingMs).toBe(39.4);
    expect(clean.downloadMbps).toBe(890.8);
    expect(clean.tempC).toBe(48);
    expect(clean.load1).toBe(1.23);
    expect(clean.usedTb).toBe(28.4);
    expect(clean.nested.jitterMs).toBe(1.2);
    expect(clean.nested.lossPct).toBe(0.2);
    expect(clean.nested.celsius).toBe(37);
    expect(hasExcessPrecision(dirty)).toBe(true);
    expect(hasExcessPrecision(clean)).toBe(false);

    updateSource("influxdb", { fields: { token: "influx-token" } });
    setFetch(async (input) => {
      const url = String(input);
      if (url.includes("/api/v3/query_sql")) {
        const q = new URL(url).searchParams.get("q") || "";
        if (q.includes("FROM cpu")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu-total", usage_idle: 39.8434368239691 },
          ]);
        }
        if (q.includes("FROM mem")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", used_percent: 60.1565631760309, used: 1, total: 2 }]);
        }
        if (q.includes("FROM system")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", load1: 1.23456, load5: 1.11111, load15: 0.98765, uptime: 1000 }]);
        }
        if (q.includes("FROM sensors")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", temp_input: 47.5 }]);
        }
        return jsonResponse([]);
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const dash = snap.dashboard as {
      hosts: Array<{ cpuPercent: number; memPercent: number; load1: number; tempC: number }>;
    };
    expect(dash.hosts[0]?.cpuPercent).toBe(60.2);
    expect(dash.hosts[0]?.memPercent).toBe(60.2);
    expect(dash.hosts[0]?.load1).toBe(1.23);
    expect(dash.hosts[0]?.tempC).toBe(48);
    expect(hasExcessPrecision(snap.dashboard)).toBe(false);
  });
});
