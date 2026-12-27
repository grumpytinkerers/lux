import { SOURCE_CATALOG } from "./catalog.js";
import { httpRequest, joinUrl } from "./http.js";
import {
  HOST_MEASUREMENTS,
  NETWORK_MEASUREMENTS,
  queryInflux,
} from "./influx.js";
import { sourceHeaders } from "./probe.js";
import { loadSettings, sourceConfigured } from "./settings.js";

export type SourceStatus = {
  id: string;
  name: string;
  enabled: boolean;
  status: "ok" | "unconfigured" | "unreachable" | "error" | "disabled";
  message?: string;
  collectedAt?: string;
};

export type Snapshot = {
  generatedAt: string;
  cacheTtlSeconds: number;
  sources: Record<string, SourceStatus>;
  hosts: unknown;
  network: unknown;
  media: unknown;
  containers: unknown;
  dashboard: unknown;
};

function latestBy<T extends Record<string, unknown>>(rows: T[], keyFn: (row: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = keyFn(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function safeJson(id: string, path: string): Promise<{ ok: boolean; status: SourceStatus["status"]; data: unknown; message?: string }> {
  const stored = loadSettings().sources[id];
  const def = SOURCE_CATALOG.find((s) => s.id === id)!;
  if (!stored?.enabled) return { ok: false, status: "disabled", data: null, message: "disabled" };
  if (!sourceConfigured(id) && def.fields.some((f) => f.kind === "secret" && !f.label.includes("optional"))) {
    return { ok: false, status: "unconfigured", data: null, message: "credentials missing" };
  }
  try {
    const res = await httpRequest(joinUrl(stored.baseUrl, path), {
      headers: sourceHeaders(id, stored),
      timeoutMs: 6000,
    });
    if (!res.ok) {
      return { ok: false, status: res.status === 401 || res.status === 403 ? "error" : "unreachable", data: null, message: `http ${res.status}` };
    }
    return { ok: true, status: "ok", data: res.json ?? res.text };
  } catch (err) {
    return { ok: false, status: "unreachable", data: null, message: err instanceof Error ? err.message : "unreachable" };
  }
}

async function collectInflux(): Promise<{ status: SourceStatus; measurements: Record<string, Record<string, unknown>[]> }> {
  const stored = loadSettings().sources.influxdb!;
  const base: SourceStatus = {
    id: "influxdb",
    name: "InfluxDB 3 Core",
    enabled: stored.enabled,
    status: "unconfigured",
  };
  if (!stored.enabled) return { status: { ...base, status: "disabled" }, measurements: {} };
  if (!stored.secrets.token) return { status: { ...base, status: "unconfigured", message: "token missing" }, measurements: {} };

  const names = [...HOST_MEASUREMENTS, ...NETWORK_MEASUREMENTS, "xyops_raw"];
  const measurements: Record<string, Record<string, unknown>[]> = {};
  let anyOk = false;
  let lastError = "";
  for (const name of names) {
    try {
      measurements[name] = await queryInflux(name);
      anyOk = true;
    } catch (err) {
      measurements[name] = [];
      lastError = err instanceof Error ? err.message : "query failed";
    }
  }
  if (!anyOk) {
    return {
      status: { ...base, status: lastError.includes("unconfigured") ? "unconfigured" : "unreachable", message: lastError },
      measurements,
    };
  }
  return { status: { ...base, status: "ok", collectedAt: new Date().toISOString() }, measurements };
}

function shapeHosts(measurements: Record<string, Record<string, unknown>[]>) {
  const cpu = latestBy(measurements.cpu ?? [], (r) => `${r.host ?? ""}:${r.cpu ?? "cpu-total"}`).filter(
    (r) => !r.cpu || r.cpu === "cpu-total",
  );
  const mem = latestBy(measurements.mem ?? [], (r) => String(r.host ?? "unknown"));
  const system = latestBy(measurements.system ?? [], (r) => String(r.host ?? "unknown"));
  const disk = latestBy(measurements.disk ?? [], (r) => `${r.host ?? ""}:${r.path ?? r.device ?? ""}`);
  const net = latestBy(measurements.net ?? [], (r) => `${r.host ?? ""}:${r.interface ?? ""}`);
  const mdstat = latestBy(measurements.mdstat ?? [], (r) => `${r.host ?? ""}:${r.device ?? r.name ?? "md"}`);
  const smart = latestBy(measurements.smart ?? [], (r) => `${r.host ?? ""}:${r.device ?? r.serial ?? ""}`);

  const hosts = new Map<string, Record<string, unknown>>();
  const touch = (host: string) => {
    if (!hosts.has(host)) hosts.set(host, { host, cpu: null, mem: null, system: null, disks: [], net: [], raid: [], smart: [] });
    return hosts.get(host)!;
  };

  for (const row of cpu) {
    const host = String(row.host ?? "unknown");
    const idle = num(row.usage_idle);
    touch(host).cpu = {
      usagePercent: idle === null ? null : Math.round((100 - idle) * 10) / 10,
      time: row.time ?? null,
    };
  }
  for (const row of mem) {
    const host = String(row.host ?? "unknown");
    touch(host).mem = {
      usedPercent: num(row.used_percent),
      used: num(row.used),
      total: num(row.total),
      available: num(row.available),
      time: row.time ?? null,
    };
  }
  for (const row of system) {
    const host = String(row.host ?? "unknown");
    touch(host).system = {
      load1: num(row.load1),
      load5: num(row.load5),
      load15: num(row.load15),
      uptime: num(row.uptime),
      nCpus: num(row.n_cpus),
      time: row.time ?? null,
    };
  }
  for (const row of disk) {
    const host = String(row.host ?? "unknown");
    (touch(host).disks as unknown[]).push({
      path: row.path ?? null,
      device: row.device ?? null,
      usedPercent: num(row.used_percent),
      used: num(row.used),
      total: num(row.total),
      free: num(row.free),
      time: row.time ?? null,
    });
  }
  for (const row of net) {
    const host = String(row.host ?? "unknown");
    (touch(host).net as unknown[]).push({
      interface: row.interface ?? null,
      bytesRecv: num(row.bytes_recv),
      bytesSent: num(row.bytes_sent),
      time: row.time ?? null,
    });
  }
  for (const row of mdstat) {
    const host = String(row.host ?? "unknown");
    (touch(host).raid as unknown[]).push(row);
  }
  for (const row of smart) {
    const host = String(row.host ?? "unknown");
    (touch(host).smart as unknown[]).push(row);
  }

  return { hosts: [...hosts.values()] };
}

function shapeNetwork(measurements: Record<string, Record<string, unknown>[]>, live: Record<string, unknown>) {
  const wan = (measurements.router_wan ?? [])[0] ?? null;
  const clients = latestBy(measurements.lan_clients ?? [], (r) => String(r.mac ?? r.ip ?? r.hostname ?? JSON.stringify(r)));
  const vpnIp = (measurements.gluetun_publicip ?? [])[0] ?? null;
  const vpn = (measurements.gluetun_vpn ?? [])[0] ?? null;
  const adguardRaw = (measurements.adguard_raw ?? [])[0] ?? null;
  return {
    wan,
    lanClients: clients,
    vpn: {
      publicIp: vpnIp,
      status: vpn,
      live: live.gluetun ?? null,
    },
    adguard: {
      raw: adguardRaw,
      live: live.adguard ?? null,
    },
  };
}

async function collectLiveSources(): Promise<{
  statuses: Record<string, SourceStatus>;
  live: Record<string, unknown>;
}> {
  const statuses: Record<string, SourceStatus> = {};
  const live: Record<string, unknown> = {};

  const jobs: Array<[string, string, string]> = [
    ["docker", "Docker Socket Proxy", "/containers/json?all=1"],
    ["seerr", "Seerr", "/api/v1/request/count"],
    ["sonarr", "Sonarr", "/api/v3/queue?pageSize=20"],
    ["radarr", "Radarr", "/api/v3/queue?pageSize=20"],
    ["sabnzbd", "SABnzbd", sabnzbdPath()],
    ["tdarr", "Tdarr", "/api/v2/status"],
    ["plex", "Plex", plexSessionsPath()],
    ["tautulli", "Tautulli", tautulliPath()],
    ["tracearr", "Tracearr", "/api/v1/public/streams"],
    ["immich", "Immich", "/api/server/statistics"],
    ["maintainerr", "Maintainerr", "/api/health"],
    ["gluetun", "Gluetun", "/v1/publicip/ip"],
    ["glance", "Glance", "/"],
    ["adguard", "AdGuard Home", "/control/stats"],
    ["xyops", "xyOps", "/api/app/ping"],
    ["sleipnir", "Sleipnir", "/healthz"],
    ["homeassistant", "Home Assistant", "/api/"],
  ];

  await Promise.all(
    jobs.map(async ([id, name, path]) => {
      const stored = loadSettings().sources[id]!;
      const result = await safeJson(id, path);
      statuses[id] = {
        id,
        name,
        enabled: stored.enabled,
        status: result.status,
        message: result.message,
        collectedAt: result.ok ? new Date().toISOString() : undefined,
      };
      live[id] = result.data;
    }),
  );

  return { statuses, live };
}

function sabnzbdPath(): string {
  const key = loadSettings().sources.sabnzbd?.secrets.apiKey;
  const q = key ? `&apikey=${encodeURIComponent(key)}` : "";
  return `/api?mode=queue&output=json${q}`;
}

function plexSessionsPath(): string {
  const token = loadSettings().sources.plex?.secrets.token;
  const q = token ? `?X-Plex-Token=${encodeURIComponent(token)}` : "";
  return `/status/sessions${q}`;
}

function tautulliPath(): string {
  const key = loadSettings().sources.tautulli?.secrets.apiKey ?? "";
  return `/api/v2?apikey=${encodeURIComponent(key)}&cmd=get_activity`;
}

function shapeContainers(live: unknown) {
  if (!Array.isArray(live)) return { containers: [] };
  return {
    containers: live.map((item) => {
      const row = item as Record<string, unknown>;
      const names = Array.isArray(row.Names) ? (row.Names as string[]).map((n) => n.replace(/^\//, "")) : [];
      return {
        id: row.Id ?? null,
        names,
        image: row.Image ?? null,
        state: row.State ?? null,
        status: row.Status ?? null,
      };
    }),
  };
}

function shapeMedia(live: Record<string, unknown>) {
  return {
    plex: live.plex ?? null,
    tautulli: live.tautulli ?? null,
    tracearr: live.tracearr ?? null,
    seerr: live.seerr ?? null,
    sonarr: live.sonarr ?? null,
    radarr: live.radarr ?? null,
    sabnzbd: live.sabnzbd ?? null,
    tdarr: live.tdarr ?? null,
    immich: live.immich ?? null,
    maintainerr: live.maintainerr ?? null,
  };
}

export async function collectSnapshot(): Promise<Snapshot> {
  const settings = loadSettings();
  const influx = await collectInflux();
  const livePack = await collectLiveSources();
  const sources: Record<string, SourceStatus> = {
    influxdb: influx.status,
    ...livePack.statuses,
  };

  const hosts = shapeHosts(influx.measurements);
  const network = shapeNetwork(influx.measurements, livePack.live);
  const media = shapeMedia(livePack.live);
  const containers = shapeContainers(livePack.live.docker);
  const xyops = {
    raw: (influx.measurements.xyops_raw ?? [])[0] ?? null,
    live: livePack.live.xyops ?? null,
  };

  const dashboard = {
    hosts: hosts.hosts.map((h) => ({
      host: h.host,
      cpu: h.cpu,
      mem: h.mem,
      system: h.system,
    })),
    wan: network.wan,
    vpn: network.vpn,
    streams: {
      tautulli: media.tautulli,
      plex: media.plex,
      tracearr: media.tracearr,
    },
    containers: {
      total: containers.containers.length,
      running: containers.containers.filter((c) => c.state === "running").length,
    },
    xyops,
    homeassistant: livePack.live.homeassistant ?? null,
    glance: livePack.statuses.glance?.status ?? "unconfigured",
    sleipnir: livePack.statuses.sleipnir?.status ?? "unconfigured",
  };

  return {
    generatedAt: new Date().toISOString(),
    cacheTtlSeconds: settings.cacheTtlSeconds,
    sources,
    hosts: { sources, ...hosts },
    network: { sources, ...network },
    media: { sources, ...media },
    containers: { sources, ...containers },
    dashboard: { sources, ...dashboard },
  };
}
