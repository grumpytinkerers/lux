import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectSnapshot } from "../src/lib/collect.js";
import {
  ensureValhalHost,
  shapeAdguard,
  shapeLanClients,
  shapeStorage,
  shapeXyops,
} from "../src/lib/dashboard.js";
import { setFetch } from "../src/lib/http.js";
import { canonicalizeMeasurementRows, influxSql, measurementWindow } from "../src/lib/influx.js";
import { updateSource } from "../src/lib/settings.js";
import { boot, shutdown } from "./helpers.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("live payload shaping", () => {
  beforeEach(() => {
    boot();
  });

  afterEach(() => {
    shutdown();
  });

  it("synthesizes a valhal host from WAN, uptime, and LAN clients", () => {
    const hosts = ensureValhalHost(
      [
        { host: "odin", online: true, uptimeSeconds: 1000 },
        { host: "heimdall", online: true, uptimeSeconds: 2000 },
        { host: "loki", online: true, uptimeSeconds: 3000 },
      ],
      {
        wan: {
          ip: "203.0.113.10",
          rxBps: 125000,
          txBps: 25000,
          rxHistory: [{ time: "2026-12-27T11:00:10Z", value: 1 }],
          txHistory: [{ time: "2026-12-27T11:00:10Z", value: 0.2 }],
        },
        lanClientCount: 4,
        uptimeSeconds: 3600,
      },
    );
    expect(hosts.map((host) => host.host)).toEqual(["odin", "heimdall", "loki", "valhal"]);
    const valhal = hosts.find((host) => host.host === "valhal");
    expect(valhal?.online).toBe(true);
    expect(valhal?.uptimeSeconds).toBe(3600);
    expect((valhal?.network as { rxBps: number }).rxBps).toBe(125000);
    expect((valhal?.network as { txBps: number }).txBps).toBe(25000);
    expect(valhal?.lanClientCount).toBe(4);
    expect((valhal?.rxHistory as unknown[]).length).toBe(1);
  });

  it("keeps valhal online when only router WAN is present", () => {
    const hosts = ensureValhalHost([{ host: "odin", online: true }], {
      wan: { ip: "203.0.113.10", rxBps: null, rxHistory: [] },
      lanClientCount: 0,
      uptimeSeconds: null,
    });
    expect(hosts.find((host) => host.host === "valhal")?.online).toBe(true);
  });

  it("passes AdGuard timeUnits, topClients, and topUpstreams", () => {
    const shaped = shapeAdguard(
      {
        num_dns_queries: 1000,
        num_blocked_filtering: 200,
        time_units: "days",
        dns_queries: Array.from({ length: 30 }, (_, index) => 10 + index),
        blocked_filtering: Array.from({ length: 30 }, () => 2),
        top_clients: [{ "10.0.0.21": 80 }, { "appletv-lounge": 40 }],
        top_upstreams: [{ "1.1.1.1": 700 }, { "8.8.8.8": 120 }],
      },
      null,
    );
    expect(shaped.timeUnits).toBe("days");
    expect(shaped.hourlyQueries).toHaveLength(30);
    expect(shaped.topClients).toEqual([
      { name: "10.0.0.21", count: 80 },
      { name: "appletv-lounge", count: 40 },
    ]);
    expect(shaped.topUpstreams[0]).toEqual({ name: "1.1.1.1", count: 700 });
  });

  it("defaults AdGuard timeUnits to hours for a 24-bucket series", () => {
    const shaped = shapeAdguard(
      {
        num_dns_queries: 10,
        dns_queries: Array.from({ length: 24 }, () => 1),
        time_units: "hours",
      },
      null,
    );
    expect(shaped.timeUnits).toBe("hours");
  });

  it("parses mdstat, smart, and lan_clients rows with alias column names", () => {
    const mdstat = canonicalizeMeasurementRows("mdstat", [
      { TIME: "2026-12-27T11:00:00Z", RAID_STATE: "clean", LEVEL: "raid5", ACTIVE_DISKS: 5, FAILED_DISKS: 0, DISK: "md0" },
    ]);
    const smart = canonicalizeMeasurementRows("smart", [
      { TEMPERATURE: 36, PASSED: true, NAME: "sda" },
    ]);
    const lan = canonicalizeMeasurementRows("lan_clients", [
      { NAME: "appletv", IP: "10.0.0.20", MAC: "aa:bb", RX_BYTES: 50, TX_BYTES: 25, time: "2026-12-27T11:00:00Z" },
    ]);
    expect(mdstat[0]?.activity_state).toBe("clean");
    expect(mdstat[0]?.active).toBe(5);
    expect(mdstat[0]?.device).toBe("md0");
    expect(smart[0]?.temp_c).toBe(36);
    expect(smart[0]?.device).toBe("sda");
    expect(lan[0]?.hostname).toBe("appletv");
    expect(lan[0]?.bytes_recv).toBe(50);

    const storage = shapeStorage([
      {
        host: "valhal",
        raid: mdstat,
        smart,
        disks: [{ path: "/mnt/md0", device: "md0", used: 10, total: 20, usedPercent: 50 }],
      },
    ]);
    expect(storage.raidState).toBe("clean");
    expect(storage.activeDisks).toBe(5);
    expect(storage.smart[0]?.tempC).toBe(36);
    expect(storage.temps[0]?.celsius).toBe(36);

    const clients = shapeLanClients(lan);
    expect(clients[0]?.hostname).toBe("appletv");
    expect(clients[0]?.rxBytes).toBe(50);
    expect(clients[0]?.txBytes).toBe(25);
  });

  it("uses a 1 hour defensive window for mdstat, smart, and lan_clients", () => {
    expect(measurementWindow("mdstat", "15 minutes")).toBe("1 hour");
    expect(measurementWindow("smart", "15 minutes")).toBe("1 hour");
    expect(measurementWindow("lan_clients", "15 minutes")).toBe("1 hour");
    expect(measurementWindow("cpu", "15 minutes")).toBe("15 minutes");
    expect(influxSql("mdstat", measurementWindow("mdstat", "15 minutes"), "", 100)).toContain(
      "WHERE time > now() - interval '1 hour'",
    );
  });

  it("shapes xyOps alerts from get_active_alerts rows and Influx fallback", () => {
    const live = shapeXyops(
      { rows: [{ id: "a1", title: "Disk temp", hostname: "valhal", active: true }] },
      { rows: [{ id: "a1", title: "Disk temp", hostname: "valhal", active: true }] },
      { rows: [{ id: "valhal", hostname: "valhal", ip: "10.0.0.5" }] },
      null,
    );
    expect(live.activeCount).toBe(1);
    expect(live.alerts[0]?.host).toBe("valhal");
    expect(live.servers[0]?.hostname).toBe("valhal");

    const fallback = shapeXyops(null, null, null, {
      payload: JSON.stringify({ alerts: [{ id: "b1", title: "Backup", hostname: "odin", active: true }] }),
    });
    expect(fallback.activeCount).toBe(1);
    expect(fallback.alerts[0]?.title).toBe("Backup");
  });

  it("collects live valhal, AdGuard units, alias Influx rows, and xyOps v1 endpoints", async () => {
    updateSource("influxdb", { fields: { token: "influx-token" } });
    updateSource("adguard", { fields: { username: "admin", password: "adguard-pass" } });
    updateSource("xyops", { fields: { apiKey: "xyops-key" }, baseUrl: "https://ops.valhal.uk" });

    const seen: string[] = [];
    const seenSql: string[] = [];
    setFetch(async (input, init) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/api/v3/query_sql")) {
        const q = new URL(url).searchParams.get("q") || "";
        seenSql.push(q);
        if (q.includes("FROM mdstat")) {
          expect(q).toContain("interval '1 hour'");
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", RAID_STATE: "clean", ACTIVE_DISKS: 5, DISK: "md0", LEVEL: "raid5" },
          ]);
        }
        if (q.includes("FROM smart_device")) return jsonResponse([]);
        if (q.includes("FROM smart")) {
          expect(q).toContain("interval '1 hour'");
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", NAME: "sda", TEMPERATURE: 34, PASSED: true }]);
        }
        if (q.includes("FROM lan_clients")) {
          expect(q).toContain("interval '1 hour'");
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", NAME: "appletv", IP: "10.0.0.20", MAC: "aa:bb", RX_BYTES: 80, TX_BYTES: 20 },
          ]);
        }
        if (q.includes("FROM cpu")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", host: "odin", cpu: "cpu-total", usage_idle: 80 }]);
        }
        if (q.includes("FROM router_wan")) {
          return jsonResponse([
            { time: "2026-12-27T11:00:00Z", ip: "203.0.113.10", bytes_recv: 2000, bytes_sent: 1000 },
            { time: "2026-12-27T10:59:00Z", ip: "203.0.113.10", bytes_recv: 1000, bytes_sent: 500 },
          ]);
        }
        if (q.includes("FROM xyops_raw")) {
          return jsonResponse([{ time: "2026-12-27T11:00:00Z", payload: "{}" }]);
        }
        return jsonResponse([]);
      }
      if (url.includes("/control/stats")) {
        return jsonResponse({
          num_dns_queries: 1000,
          num_blocked_filtering: 200,
          time_units: "days",
          dns_queries: Array.from({ length: 30 }, (_, index) => index + 1),
          blocked_filtering: Array.from({ length: 30 }, () => 1),
          top_clients: [{ "10.0.0.21": 12 }],
          top_upstreams: [{ "1.1.1.1": 90 }],
        });
      }
      if (url.includes("/api/app/get_active_alerts/v1")) {
        const headers = new Headers(init?.headers);
        expect(headers.get("X-API-Key")).toBe("xyops-key");
        return jsonResponse({ rows: [{ id: "al1", title: "Disk temp", hostname: "valhal", active: true }] });
      }
      if (url.includes("/api/app/get_servers/v1")) {
        return jsonResponse({ rows: [{ id: "valhal", hostname: "valhal", ip: "10.0.0.5" }] });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const dash = snap.dashboard as {
      hosts: Array<{ host: string; online: boolean; network?: { rxBps: number | null } }>;
      adguard: { timeUnits: string; topClients: Array<{ name: string }>; topUpstreams: Array<{ name: string }> };
      storage: { raidState: string; activeDisks: number; smart: Array<{ tempC: number }> };
      lanClients: Array<{ hostname: string; rxBytes: number }>;
      xyops: { activeCount: number; servers: Array<{ hostname: string }> };
    };
    expect(seen.some((url) => url.includes("/api/app/get_active_alerts/v1"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/app/get_servers/v1"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/app/ping"))).toBe(false);
    expect(seenSql.some((q) => q.includes("FROM mdstat") && q.includes("interval '1 hour'"))).toBe(true);
    expect(dash.hosts.map((host) => host.host)).toContain("valhal");
    expect(dash.hosts.find((host) => host.host === "valhal")?.online).toBe(true);
    expect(dash.adguard.timeUnits).toBe("days");
    expect(dash.adguard.topClients[0]?.name).toBe("10.0.0.21");
    expect(dash.adguard.topUpstreams[0]?.name).toBe("1.1.1.1");
    expect(dash.storage.raidState).toBe("clean");
    expect(dash.storage.activeDisks).toBe(5);
    expect(dash.storage.smart[0]?.tempC).toBe(34);
    expect(dash.lanClients[0]?.hostname).toBe("appletv");
    expect(dash.lanClients[0]?.rxBytes).toBe(80);
    expect(dash.xyops.activeCount).toBe(1);
    expect(dash.xyops.servers[0]?.hostname).toBe("valhal");
  });

  it("falls back to xyops_raw when xyOps HTTP is unreachable", async () => {
    updateSource("influxdb", { fields: { token: "influx-token" } });
    updateSource("xyops", { fields: { apiKey: "xyops-key" }, baseUrl: "https://ops.valhal.uk" });
    setFetch(async (input) => {
      const url = String(input);
      if (url.includes("/api/v3/query_sql")) {
        const q = new URL(url).searchParams.get("q") || "";
        if (q.includes("FROM xyops_raw")) {
          return jsonResponse([
            {
              time: "2026-12-27T11:00:00Z",
              payload: JSON.stringify({ alerts: [{ id: "raw1", title: "Influx alert", hostname: "odin", active: true }] }),
            },
          ]);
        }
        return jsonResponse([]);
      }
      if (url.includes("ops.valhal.uk")) return jsonResponse({ error: "missing" }, 404);
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const dash = snap.dashboard as { xyops: { activeCount: number; alerts: Array<{ title: string }> } };
    expect(snap.sources.xyops?.status).not.toBe("ok");
    expect(dash.xyops.activeCount).toBe(1);
    expect(dash.xyops.alerts[0]?.title).toBe("Influx alert");
  });
});
