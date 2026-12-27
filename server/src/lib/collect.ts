import { SOURCE_CATALOG } from "./catalog.js";
import {
  asArray,
  asRecord,
  joinContainerTelemetry,
  shapeAdguard,
  shapeAlerts,
  shapeContainersDetailed,
  shapeHostTelemetry,
  shapeLanClients,
  shapeMediaPipeline,
  shapePlexLibrary,
  shapeSpeedtest,
  shapeStorage,
  shapeStreams,
  shapeVpn,
  shapeWan,
  shapeXyops,
  ensureValhalHost,
  str,
  valhalUptime,
} from "./dashboard.js";
import { httpRequest, joinUrl } from "./http.js";
import {
  CONTAINER_MEASUREMENTS,
  HOST_MEASUREMENTS,
  MEASUREMENT_LIMITS,
  NETWORK_MEASUREMENTS,
  canonicalizeMeasurementRows,
  measurementWindow,
  queryInflux,
} from "./influx.js";
import { sourceHeaders } from "./probe.js";
import { round1, round2, sanitizeNumbers } from "./round.js";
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

function sleipnirHasToken(): boolean {
  return Boolean(loadSettings().sources.sleipnir?.secrets.apiKey);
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

async function extraJson(id: string, path: string): Promise<unknown> {
  const result = await safeJson(id, path);
  return result.ok ? result.data : null;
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

  const names = [...HOST_MEASUREMENTS, ...NETWORK_MEASUREMENTS, ...CONTAINER_MEASUREMENTS, "xyops_raw"];
  const measurements: Record<string, Record<string, unknown>[]> = {};
  let anyOk = false;
  let lastError = "";
  await Promise.all(
    names.map(async (name) => {
      try {
        const window = measurementWindow(name, loadSettings().influxWindow);
        const rows = await queryInflux(name, "", MEASUREMENT_LIMITS[name] ?? 200, window);
        measurements[name] = canonicalizeMeasurementRows(name, rows);
        anyOk = true;
      } catch (err) {
        measurements[name] = [];
        lastError = err instanceof Error ? err.message : "query failed";
      }
    }),
  );
  if (!(measurements.smart ?? []).length) {
    try {
      const rows = await queryInflux("smart_device", "", MEASUREMENT_LIMITS.smart_device ?? 200, "1 hour");
      measurements.smart = canonicalizeMeasurementRows("smart", rows);
      if (rows.length) anyOk = true;
    } catch {
      measurements.smart = measurements.smart ?? [];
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
  const telemetry = shapeHostTelemetry(measurements);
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
    const rich = telemetry.find((item) => item.host === host);
    touch(host).cpu = {
      usagePercent: idle === null ? rich?.cpuPercent ?? null : Math.round((100 - idle) * 10) / 10,
      sysPct: rich?.cpu.sysPct ?? null,
      userPct: rich?.cpu.userPct ?? null,
      iowaitPct: rich?.cpu.iowaitPct ?? null,
      stealPct: rich?.cpu.stealPct ?? null,
      idlePct: rich?.cpu.idlePct ?? null,
      cores: rich?.cpu.cores ?? [],
      coreCount: rich?.coreCount ?? null,
      time: row.time ?? null,
    };
  }
  for (const row of mem) {
    const host = String(row.host ?? "unknown");
    const rich = telemetry.find((item) => item.host === host);
    touch(host).mem = {
      usedPercent: round1(num(row.used_percent) ?? rich?.memPercent ?? null),
      used: num(row.used),
      total: num(row.total),
      available: num(row.available),
      freeBytes: rich?.mem.freeBytes ?? num(row.free),
      usedBytes: rich?.mem.usedBytes ?? num(row.used),
      cachedBytes: rich?.mem.cachedBytes ?? num(row.cached),
      totalBytes: rich?.mem.totalBytes ?? num(row.total),
      usedPct: round1(rich?.mem.usedPct ?? num(row.used_percent)),
      time: row.time ?? null,
    };
  }
  for (const row of system) {
    const host = String(row.host ?? "unknown");
    touch(host).system = {
      load1: round2(num(row.load1)),
      load5: round2(num(row.load5)),
      load15: round2(num(row.load15)),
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
      usedPercent: round1(num(row.used_percent)),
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

  for (const item of telemetry) {
    const host = touch(item.host);
    host.network = item.network;
    host.diskIo = item.diskIo;
    host.tempC = item.tempC;
    host.coreCount = item.coreCount;
    host.diskPercent = item.diskPercent;
    host.diskUsedBytes = item.diskUsedBytes;
    host.diskTotalBytes = item.diskTotalBytes;
    host.rxHistory = item.rxHistory;
    host.txHistory = item.txHistory;
    if (!host.cpu) host.cpu = item.cpu;
    if (!host.mem) host.mem = item.mem;
    if (!host.system) host.system = item.system;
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
  const sleipnirPath = sleipnirHasToken() ? "/api/v1/results/latest" : "/api/speedtest/latest";

  const jobs: Array<[string, string, string]> = [
    ["docker", "Docker Socket Proxy", "/containers/json?all=1"],
    ["seerr", "Seerr", "/api/v1/request/count"],
    ["sonarr", "Sonarr", "/api/v3/queue?pageSize=20"],
    ["radarr", "Radarr", "/api/v3/queue?pageSize=20"],
    ["sabnzbd", "SABnzbd", sabnzbdPath()],
    ["tdarr", "Tdarr", "/api/v2/status"],
    ["plex", "Plex", plexSessionsPath()],
    ["tracearr", "Tracearr", "/api/v1/public/streams"],
    ["immich", "Immich", "/api/server/statistics"],
    ["maintainerr", "Maintainerr", "/api/health"],
    ["gluetun", "Gluetun", "/v1/publicip/ip"],
    ["glance", "Glance", "/"],
    ["adguard", "AdGuard Home", "/control/stats"],
    ["xyops", "xyOps", "/api/app/get_active_alerts/v1"],
    ["sleipnir", "Sleipnir", sleipnirPath],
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

  if (statuses.sleipnir?.status !== "ok") {
    const fallbackPath = sleipnirHasToken() ? "/healthz" : "/chart.json?range=24h";
    const health = await safeJson("sleipnir", fallbackPath);
    if (health.ok) {
      statuses.sleipnir = {
        ...statuses.sleipnir!,
        status: "ok",
        message: undefined,
        collectedAt: new Date().toISOString(),
      };
      if (!live.sleipnir) live.sleipnir = health.data;
    } else if (statuses.sleipnir?.message === "http 404") {
      statuses.sleipnir = {
        ...statuses.sleipnir,
        status: "ok",
        message: "no results yet",
        collectedAt: new Date().toISOString(),
      };
    }
  }

  return { statuses, live };
}

async function collectDockerStats(live: unknown): Promise<Record<string, unknown>> {
  if (!Array.isArray(live)) return {};
  const statsById: Record<string, unknown> = {};
  const running = live
    .map((item) => item as Record<string, unknown>)
    .filter((row) => row.State === "running" && typeof row.Id === "string")
    .slice(0, 40);
  await Promise.all(
    running.map(async (row) => {
      const id = String(row.Id);
      const data = await extraJson("docker", `/containers/${encodeURIComponent(id)}/stats?stream=false`);
      if (data) statsById[id] = data;
    }),
  );
  return statsById;
}

function sabnzbdPath(mode = "queue", extra = ""): string {
  const key = loadSettings().sources.sabnzbd?.secrets.apiKey;
  const q = key ? `&apikey=${encodeURIComponent(key)}` : "";
  return `/api?mode=${encodeURIComponent(mode)}&output=json${extra}${q}`;
}

function sabnzbdHistoryPath(): string {
  return sabnzbdPath("history", "&limit=5");
}

function plexTokenPath(path: string, extra: Record<string, string> = {}): string {
  const token = loadSettings().sources.plex?.secrets.token;
  const params = new URLSearchParams(extra);
  if (token) params.set("X-Plex-Token", token);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

function plexSessionsPath(): string {
  return plexTokenPath("/status/sessions");
}

function calendarWindow(): { start: string; end: string } {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

function plexLibraryDirs(sections: unknown): Record<string, unknown>[] {
  return asArray(asRecord(asRecord(sections)?.MediaContainer)?.Directory ?? asRecord(sections)?.Directory).map(
    (item) => asRecord(item) ?? {},
  );
}

function plexContainerTotal(data: unknown): number | null {
  if (!data) return null;
  const container = asRecord(asRecord(data)?.MediaContainer) ?? asRecord(data);
  const total = Number(container?.totalSize ?? container?.size);
  return Number.isFinite(total) ? total : null;
}

function applyPlexSectionCounts(sections: unknown, itemCounts: Record<string, number>): unknown {
  const wrap = asRecord(sections);
  if (!wrap) return sections;
  const nested = asRecord(wrap.MediaContainer);
  const container = nested ?? wrap;
  const dirs = asArray(container.Directory).map((item) => {
    const dir = { ...(asRecord(item) ?? {}) };
    const key = str(dir.key ?? dir.uuid);
    if (key && Number.isFinite(itemCounts[key])) dir.count = itemCounts[key];
    return dir;
  });
  if (nested) return { ...wrap, MediaContainer: { ...nested, Directory: dirs } };
  return { ...wrap, Directory: dirs };
}

async function collectPlexLibrary() {
  const stored = loadSettings().sources.plex;
  if (!stored?.enabled || !sourceConfigured("plex")) {
    return { ...shapePlexLibrary(null), sections: 0 };
  }
  const [sections, recentlyAdded] = await Promise.all([
    extraJson("plex", plexTokenPath("/library/sections")),
    extraJson(
      "plex",
      plexTokenPath("/library/recentlyAdded", { "X-Plex-Container-Start": "0", "X-Plex-Container-Size": "6" }),
    ),
  ]);
  const dirs = plexLibraryDirs(sections);
  const episodeCounts: Record<string, number> = {};
  const itemCounts: Record<string, number> = {};
  const countedTypes = new Set(["movie", "show", "artist"]);
  await Promise.all([
    ...dirs
      .filter((dir) => countedTypes.has(str(dir.type).toLowerCase()))
      .map(async (dir) => {
        const key = str(dir.key ?? dir.uuid);
        if (!key) return;
        const data = await extraJson(
          "plex",
          plexTokenPath(`/library/sections/${encodeURIComponent(key)}/all`, {
            "X-Plex-Container-Start": "0",
            "X-Plex-Container-Size": "0",
          }),
        );
        const total = plexContainerTotal(data);
        if (total !== null) itemCounts[key] = total;
      }),
    ...dirs
      .filter((dir) => str(dir.type).toLowerCase() === "show")
      .slice(0, 8)
      .map(async (dir) => {
        const key = str(dir.key ?? dir.uuid);
        if (!key) return;
        const data = await extraJson(
          "plex",
          plexTokenPath(`/library/sections/${encodeURIComponent(key)}/all`, {
            type: "4",
            "X-Plex-Container-Start": "0",
            "X-Plex-Container-Size": "0",
          }),
        );
        const total = plexContainerTotal(data);
        if (total !== null) episodeCounts[key] = total;
      }),
  ]);
  const shaped = shapePlexLibrary(applyPlexSectionCounts(sections, itemCounts), { episodeCounts, recentlyAdded });
  return { ...shaped, sections: dirs.length };
}

function shapeContainers(live: unknown, statsById: Record<string, unknown>, measurements: Record<string, Record<string, unknown>[]>) {
  const detailed = joinContainerTelemetry(shapeContainersDetailed(live, statsById), measurements);
  return {
    containers: detailed.items.map((item) => ({
      id: item.id,
      name: item.name,
      names: item.names,
      image: item.image,
      host: item.host,
      state: item.state,
      status: item.status,
      health: item.health,
      healthy: item.healthy,
      cpuPercent: item.cpuPercent,
      cpuPct: item.cpuPct,
      memBytes: item.memBytes,
      memUsedBytes: item.memUsedBytes,
      memLimitBytes: item.memLimitBytes,
      memPercent: item.memPercent,
      memPct: item.memPct,
      netRxBytes: item.netRxBytes,
      netTxBytes: item.netTxBytes,
      blockReadBytes: item.blockReadBytes,
      blockWriteBytes: item.blockWriteBytes,
      netRxBps: item.netRxBps,
      netTxBps: item.netTxBps,
      blockReadBps: item.blockReadBps,
      blockWriteBps: item.blockWriteBps,
      uptimeSeconds: item.uptimeSeconds,
      uptime: item.uptime,
    })),
  };
}

function daysAgoDate(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - (days - 1));
  return date.toISOString().slice(0, 10);
}

async function extraJsonPages(id: string, path: string, maxPages = 3): Promise<unknown> {
  const first = await extraJson(id, path);
  if (!first) return first;
  const wrap = asRecord(first);
  if (!wrap) return first;
  const rows = asArray(wrap.data);
  const meta = asRecord(wrap.meta) ?? {};
  const total = Number(meta.total);
  let page = 2;
  while (page <= maxPages && Number.isFinite(total) && rows.length < total && !meta.nextCursor) {
    const nextPath = path.includes("?") ? `${path}&page=${page}` : `${path}?page=${page}`;
    const next = await extraJson(id, nextPath);
    const nextRows = asArray(asRecord(next)?.data);
    if (!nextRows.length) break;
    rows.push(...nextRows);
    page += 1;
  }
  let cursor = str(meta.nextCursor);
  let cursorPages = 1;
  while (cursor && cursorPages < maxPages) {
    const nextPath = `${path}${path.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}`;
    const next = await extraJson(id, nextPath);
    const nextWrap = asRecord(next);
    const nextRows = asArray(nextWrap?.data);
    if (!nextRows.length) break;
    rows.push(...nextRows);
    cursor = str(asRecord(nextWrap?.meta)?.nextCursor);
    cursorPages += 1;
  }
  return { ...wrap, data: rows };
}

function shapeMedia(live: Record<string, unknown>) {
  return {
    plex: live.plex ?? null,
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

  const sleipnirHistoryPath = sleipnirHasToken()
    ? "/api/v1/results?sort=-created_at&page[size]=48&filter[status]=completed"
    : "/chart.json?range=24h";

  const calendar = calendarWindow();
  const historyStart = daysAgoDate(14);
  const [
    sleipnirHistory,
    xyopsAlerts,
    xyopsServers,
    tracearrHistory,
    tracearrHistory14d,
    tracearrHistoryV2,
    tracearrV2,
    tracearrActivity,
    tracearrUsers,
    tracearrUsersV2,
    tracearrStatsDaily,
    gluetunVpn,
    dockerStats,
    seerrRequests,
    tdarrNodes,
    plexLibrary,
    sabHistory,
    sonarrSeries,
    sonarrCalendar,
    radarrMovies,
    radarrCalendar,
  ] = await Promise.all([
    extraJson("sleipnir", sleipnirHistoryPath),
    extraJson("xyops", "/api/app/get_active_alerts/v1"),
    extraJson("xyops", "/api/app/get_servers/v1"),
    extraJson("tracearr", "/api/v1/public/history?pageSize=20"),
    extraJsonPages("tracearr", `/api/v1/public/history?pageSize=100&startDate=${historyStart}`),
    extraJsonPages("tracearr", "/api/v2/public/history?pageSize=100"),
    extraJson("tracearr", "/api/v2/public/streams"),
    extraJson("tracearr", "/api/v1/public/activity?period=month"),
    extraJson("tracearr", "/api/v1/public/users?pageSize=100"),
    extraJson("tracearr", "/api/v2/public/users?pageSize=100"),
    extraJson("tracearr", "/api/v1/public/stats/daily"),
    extraJson("gluetun", "/v1/vpn/status"),
    collectDockerStats(livePack.live.docker),
    extraJson("seerr", "/api/v1/request?take=20&skip=0&sort=added"),
    extraJson("tdarr", "/api/v2/get-nodes"),
    collectPlexLibrary(),
    extraJson("sabnzbd", sabnzbdHistoryPath()),
    extraJson("sonarr", "/api/v3/series"),
    extraJson("sonarr", `/api/v3/calendar?start=${calendar.start}&end=${calendar.end}&includeSeries=true`),
    extraJson("radarr", "/api/v3/movie"),
    extraJson("radarr", `/api/v3/calendar?start=${calendar.start}&end=${calendar.end}`),
  ]);
  const userIds = asArray(asRecord(tracearrUsersV2)?.data)
    .map((item) => str(asRecord(item)?.id))
    .filter(Boolean)
    .slice(0, 8);
  const tracearrUserStats = (
    await Promise.all(userIds.map((id) => extraJson("tracearr", `/api/v2/public/users/${encodeURIComponent(id)}/stats`)))
  ).filter(Boolean);
  const historyWindow = tracearrHistory14d ?? tracearrHistoryV2 ?? tracearrHistory;

  const hosts = shapeHosts(influx.measurements);
  const network = shapeNetwork(influx.measurements, livePack.live);
  const media = shapeMedia(livePack.live);
  const containers = shapeContainers(livePack.live.docker, dockerStats, influx.measurements);
  const lanClients = shapeLanClients(influx.measurements.lan_clients ?? []);
  const wan = shapeWan(network.wan, influx.measurements.router_wan ?? [], influx.measurements.net ?? []);
  const dashboardHosts = ensureValhalHost(shapeHostTelemetry(influx.measurements) as unknown as Array<Record<string, unknown>>, {
    wan: wan as unknown as Record<string, unknown>,
    lanClientCount: lanClients.length,
    uptimeSeconds: valhalUptime(shapeHostTelemetry(influx.measurements)),
  });
  hosts.hosts = ensureValhalHost(hosts.hosts, {
    wan: wan as unknown as Record<string, unknown>,
    lanClientCount: lanClients.length,
    uptimeSeconds: num((dashboardHosts.find((host) => host.host === "valhal") ?? {}).uptimeSeconds),
  }) as typeof hosts.hosts;
  const storage = shapeStorage(hosts.hosts);
  const speedtest = shapeSpeedtest(livePack.live.sleipnir, sleipnirHistory);
  const vpn = shapeVpn(network.vpn.publicIp, network.vpn.status, livePack.live.gluetun, gluetunVpn);
  const adguard = shapeAdguard(livePack.live.adguard, (influx.measurements.adguard_raw ?? [])[0] ?? null);
  const xyops = shapeXyops(
    livePack.live.xyops,
    xyopsAlerts,
    xyopsServers,
    (influx.measurements.xyops_raw ?? [])[0] ?? null,
  );
  const streams = shapeStreams(
    livePack.live.tracearr,
    tracearrV2,
    tracearrHistory ?? tracearrHistoryV2,
    livePack.live.plex,
    { users: tracearrUsers, usersV2: tracearrUsersV2, userStats: tracearrUserStats, history14d: historyWindow },
  );
  const pipeline = shapeMediaPipeline(livePack.live, {
    seerrRequests,
    tdarrNodes,
    plexLibrary,
    tracearrActivity,
    tracearrHistory,
    tracearrHistory14d: historyWindow,
    tracearrUsers,
    tracearrUsersV2,
    tracearrUserStats,
    tracearrStatsDaily,
    tracearrRecent: streams.recent,
    sabHistory,
    sonarrSeries,
    sonarrCalendar,
    radarrMovies,
    radarrCalendar,
    streams: [...streams.active, ...streams.recent],
  });
  const containerSummary = joinContainerTelemetry(shapeContainersDetailed(livePack.live.docker, dockerStats), influx.measurements);
  const alerts = shapeAlerts({
    sources,
    xyopsActive: xyops.activeCount,
    storageAlerts: storage.alerts,
    vpnHealthy: vpn.healthy || vpn.state === "unknown",
  });

  const dashboard = {
    generatedAt: new Date().toISOString(),
    cacheTtlSeconds: settings.cacheTtlSeconds,
    logoText: settings.logoText,
    hosts: dashboardHosts,
    wan,
    vpn,
    speedtest,
    adguard,
    streams,
    media: pipeline,
    storage,
    containers: containerSummary,
    lanClients,
    xyops,
    alerts,
    uptime: {
      host: "valhal",
      seconds: num((dashboardHosts.find((host) => host.host === "valhal") ?? {}).uptimeSeconds) ?? valhalUptime(
        dashboardHosts as Array<{ host: string; uptimeSeconds: number | null }>,
      ),
    },
    homeassistant: livePack.live.homeassistant ?? null,
    glance: livePack.statuses.glance?.status ?? "unconfigured",
    sleipnir: livePack.statuses.sleipnir?.status ?? "unconfigured",
  };

  return sanitizeNumbers({
    generatedAt: dashboard.generatedAt,
    cacheTtlSeconds: settings.cacheTtlSeconds,
    sources,
    hosts: { sources, ...hosts },
    network: { sources, ...network, wanHistory: wan.rxHistory, lanClientsShaped: lanClients },
    media: { sources, ...media, streams: streams.active, pipeline },
    containers: { sources, ...containers },
    dashboard: { sources, ...dashboard },
  });
}
