type Row = Record<string, unknown>;

const PREFERRED_HOSTS = ["odin", "heimdall", "loki", "thor", "valhal"];

export function asRecord(value: unknown): Row | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Row;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function str(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function pick(row: Row | null, keys: string[]): unknown {
  if (!row) return undefined;
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") return row[key];
  }
  return undefined;
}

export function pickIp(value: unknown): string {
  const row = asRecord(value);
  if (!row) return typeof value === "string" ? value : "";
  return str(pick(row, ["public_ip", "publicIp", "ip", "wan_ip", "wanIp", "address"]));
}

function unwrapData(value: unknown): unknown {
  const row = asRecord(value);
  if (row && "data" in row) return row.data;
  return value;
}

function bytesPerSecondToMbps(value: unknown): number | null {
  const n = num(value);
  if (n === null) return null;
  return Math.round(((n * 8) / 1_000_000) * 10) / 10;
}

function round1(value: number | null): number | null {
  if (value === null) return null;
  return Math.round(value * 10) / 10;
}

function isoTime(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2} /.test(text)) return text.replace(" ", "T");
  return text;
}

function chronological<T extends Row>(rows: T[]): T[] {
  return [...rows].sort((a, b) => str(a.time).localeCompare(str(b.time)));
}

function topNamedCounts(value: unknown, limit = 8): Array<{ name: string; count: number }> {
  const out: Array<{ name: string; count: number }> = [];
  for (const item of asArray(value)) {
    const row = asRecord(item);
    if (!row) continue;
    if (typeof row.name === "string") {
      out.push({ name: row.name, count: num(row.count) ?? 0 });
      continue;
    }
    const entries = Object.entries(row);
    if (entries.length === 1) {
      out.push({ name: entries[0]![0], count: num(entries[0]![1]) ?? 0 });
    }
  }
  return out.sort((a, b) => b.count - a.count).slice(0, limit);
}

export function shapeSpeedtest(latestRaw: unknown, historyRaw: unknown) {
  const latestWrap = unwrapData(latestRaw);
  const latest = asRecord(latestWrap) ?? asRecord(latestRaw);
  const historyList = asArray(unwrapData(historyRaw)).length
    ? asArray(unwrapData(historyRaw))
    : asArray(asRecord(historyRaw)?.results);
  const history = historyList
    .map((item) => {
      const row = asRecord(unwrapData(item)) ?? asRecord(item);
      if (!row) return null;
      return {
        id: row.id ?? null,
        time: isoTime(row.created_at ?? row.updated_at ?? row.time),
        downloadMbps: bytesPerSecondToMbps(row.download) ?? num(row.downloadMbps),
        uploadMbps: bytesPerSecondToMbps(row.upload) ?? num(row.uploadMbps),
        pingMs: num(row.ping) ?? num(row.pingMs),
        status: str(row.status, "unknown"),
        server: str(pick(row, ["server", "isp", "method"])),
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .reverse();

  const downloadMbps = latest ? bytesPerSecondToMbps(latest.download) ?? num(latest.downloadMbps) : null;
  const uploadMbps = latest ? bytesPerSecondToMbps(latest.upload) ?? num(latest.uploadMbps) : null;
  const pingMs = latest ? num(latest.ping) ?? num(latest.pingMs) : null;
  const sparkline = history
    .filter((row) => row.downloadMbps !== null)
    .map((row) => ({ time: row.time, value: row.downloadMbps as number }));

  return {
    downloadMbps,
    uploadMbps,
    pingMs,
    jitterMs: latest ? num(pick(asRecord(latest.data) ?? latest, ["jitter", "jitterMs", "udp_jitter_ms"])) : null,
    status: latest ? str(latest.status, "unknown") : "unconfigured",
    testedAt: latest ? isoTime(latest.created_at ?? latest.updated_at) : null,
    server: latest ? str(pick(latest, ["server", "method", "service"])) : "",
    history,
    sparkline,
  };
}

export function shapeWan(
  latest: unknown,
  historyRows: Row[],
  netRows: Row[],
) {
  const row = asRecord(latest);
  const ip = pickIp(row) || str(pick(row, ["ip"]));
  const wanHistory = chronological(historyRows);
  const rxHistory: Array<{ time: string | null; value: number }> = [];
  const txHistory: Array<{ time: string | null; value: number }> = [];

  for (const sample of wanHistory) {
    const rx = num(pick(sample, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes", "rx"]));
    const tx = num(pick(sample, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes", "tx"]));
    if (rx !== null) rxHistory.push({ time: isoTime(sample.time), value: rx });
    if (tx !== null) txHistory.push({ time: isoTime(sample.time), value: tx });
  }

  if (rxHistory.length === 0 || txHistory.length === 0) {
    const preferred = netRows.filter((r) => str(r.host).toLowerCase() === "valhal");
    const pool = preferred.length ? preferred : netRows;
    const ifaceRows = pool.filter((r) => {
      const name = str(r.interface).toLowerCase();
      return !name || /wan|ppp|eth0|enp|eno|ens/.test(name);
    });
    const series = chronological(ifaceRows.length ? ifaceRows : pool);
    const byIface = new Map<string, Row[]>();
    for (const sample of series) {
      const key = `${str(sample.host)}:${str(sample.interface, "eth0")}`;
      const list = byIface.get(key) ?? [];
      list.push(sample);
      byIface.set(key, list);
    }
    let best: Row[] = [];
    for (const list of byIface.values()) {
      if (list.length > best.length) best = list;
    }
    for (let i = 1; i < best.length; i += 1) {
      const prev = best[i - 1]!;
      const cur = best[i]!;
      const dt = Math.max(1, (Date.parse(str(cur.time)) - Date.parse(str(prev.time))) / 1000);
      const rxDelta = (num(cur.bytes_recv) ?? 0) - (num(prev.bytes_recv) ?? 0);
      const txDelta = (num(cur.bytes_sent) ?? 0) - (num(prev.bytes_sent) ?? 0);
      if (rxDelta >= 0) rxHistory.push({ time: isoTime(cur.time), value: round1((rxDelta * 8) / dt / 1_000_000) ?? 0 });
      if (txDelta >= 0) txHistory.push({ time: isoTime(cur.time), value: round1((txDelta * 8) / dt / 1_000_000) ?? 0 });
    }
  }

  return {
    ip,
    publicIp: ip,
    rxBytes: num(pick(row, ["bytes_recv", "bytesRecv", "rx_bytes"])),
    txBytes: num(pick(row, ["bytes_sent", "bytesSent", "tx_bytes"])),
    rxHistory,
    txHistory,
    raw: row,
  };
}

export function shapeVpn(publicIpRow: unknown, statusRow: unknown, live: unknown, liveStatus: unknown) {
  const ip = pickIp(live) || pickIp(publicIpRow) || pickIp(liveStatus);
  const statusText =
    str(asRecord(liveStatus)?.status) ||
    str(asRecord(statusRow)?.status) ||
    str(asRecord(live)?.status) ||
    "unknown";
  const healthy = /run|up|connected|healthy|ok/i.test(statusText);
  return {
    ip,
    publicIp: asRecord(publicIpRow) ?? { public_ip: ip },
    status: statusRow ?? liveStatus ?? { status: statusText },
    live: live ?? liveStatus ?? null,
    state: statusText,
    healthy,
  };
}

export function shapeAdguard(live: unknown, raw: unknown) {
  const liveRow = asRecord(live);
  let rawPayload: unknown = raw;
  const rawRow = asRecord(raw);
  if (rawRow && typeof rawRow.payload === "string") {
    try {
      rawPayload = JSON.parse(rawRow.payload);
    } catch {
      rawPayload = rawRow;
    }
  }
  const stats = liveRow ?? asRecord(rawPayload) ?? {};
  const queries = num(pick(stats, ["num_dns_queries", "queries", "dns_queries"])) ?? 0;
  const blocked =
    (num(pick(stats, ["num_blocked_filtering", "blocked", "blocked_filtering"])) ?? 0) +
    (num(stats.num_replaced_safebrowsing) ?? 0) +
    (num(stats.num_replaced_parental) ?? 0);
  const allowed = Math.max(0, queries - blocked);
  const blockPercent = queries > 0 ? Math.round((blocked / queries) * 1000) / 10 : 0;
  const topBlocked = topNamedCounts(stats.top_blocked_domains ?? stats.topBlocked);
  const topQueried = topNamedCounts(stats.top_queried_domains ?? stats.topQueried);
  return {
    queries,
    blocked,
    allowed,
    blockPercent,
    avgProcessingMs: round1((num(stats.avg_processing_time) ?? 0) * 1000),
    topBlocked,
    topQueried,
    topBlockedDomain: topBlocked[0]?.name ?? "",
  };
}

export function shapeHostsForDashboard(hosts: Array<Record<string, unknown>>) {
  const mapped = hosts.map((host) => {
    const cpu = asRecord(host.cpu);
    const mem = asRecord(host.mem);
    const system = asRecord(host.system);
    const online = Boolean(cpu || mem || system);
    return {
      host: str(host.host, "unknown"),
      online,
      cpu,
      mem,
      system,
      cpuPercent: num(cpu?.usagePercent),
      memPercent: num(mem?.usedPercent),
      uptimeSeconds: num(system?.uptime),
      load1: num(system?.load1),
    };
  });
  mapped.sort((a, b) => {
    const ai = PREFERRED_HOSTS.indexOf(a.host);
    const bi = PREFERRED_HOSTS.indexOf(b.host);
    if (ai === -1 && bi === -1) return a.host.localeCompare(b.host);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  return mapped;
}

export function shapeXyops(livePing: unknown, alertsRaw: unknown, serversRaw: unknown, influxRaw: unknown) {
  const alertsWrap = asRecord(alertsRaw);
  const rows = asArray(alertsWrap?.rows ?? unwrapData(alertsRaw) ?? alertsRaw);
  let parsedRaw: unknown = influxRaw;
  const rawRow = asRecord(influxRaw);
  if (rawRow && typeof rawRow.payload === "string") {
    try {
      parsedRaw = JSON.parse(rawRow.payload);
    } catch {
      parsedRaw = rawRow;
    }
  }
  const fallback = asArray(asRecord(parsedRaw)?.alerts ?? asRecord(parsedRaw)?.rows);
  const sourceRows = rows.length ? rows : fallback;
  const alerts = sourceRows.map((item, index) => {
    const row = asRecord(item) ?? {};
    return {
      id: str(row.id ?? row._id, `alert-${index}`),
      title: str(row.title ?? row.message ?? row.alert ?? row.event, "Alert"),
      message: str(row.message ?? row.expression ?? row.notes),
      severity: str(row.severity ?? row.level, "warning"),
      host: str(row.hostname ?? row.server ?? row.host),
      active: row.active === undefined ? true : Boolean(row.active),
    };
  });
  const servers = asArray(asRecord(serversRaw)?.rows ?? unwrapData(serversRaw)).map((item) => {
    const row = asRecord(item) ?? {};
    return {
      id: str(row.id),
      hostname: str(row.hostname ?? row.title ?? row.id),
      ip: str(row.ip),
    };
  });
  return {
    raw: influxRaw ?? null,
    live: livePing ?? null,
    alerts,
    activeCount: alerts.filter((a) => a.active).length,
    servers,
  };
}

function streamTitle(row: Row): string {
  const media = asRecord(row.media);
  const show = str(row.showTitle ?? media?.showTitle ?? media?.grandparentTitle);
  const title = str(row.mediaTitle ?? media?.title ?? row.title ?? row.full_title);
  if (show && title && show !== title) return `${show} - ${title}`;
  return title || show || "Untitled";
}

function streamUser(row: Row): string {
  const user = asRecord(row.user);
  return str(row.username ?? user?.username ?? user?.displayName ?? row.user ?? row.friendly_name, "Unknown");
}

function streamClient(row: Row): string {
  const playback = asRecord(row.playback);
  return str(row.player ?? row.device ?? row.product ?? playback?.player ?? row.platform ?? row.client, "Unknown");
}

function streamCoords(row: Row): { lat: number | null; lon: number | null; city: string; country: string } {
  const location = asRecord(row.location) ?? asRecord(row.geo);
  const lat = num(pick(row, ["geoLat", "lat", "latitude"]) ?? pick(location, ["lat", "latitude", "geoLat"]));
  const lon = num(pick(row, ["geoLon", "lon", "lng", "longitude"]) ?? pick(location, ["lon", "lng", "longitude", "geoLon"]));
  return {
    lat,
    lon,
    city: str(row.geoCity ?? location?.city ?? row.city),
    country: str(row.geoCountry ?? location?.country ?? row.country),
  };
}

function bitrateMbps(row: Row): number | null {
  const playback = asRecord(row.playback);
  const kbps = num(row.bitrate ?? playback?.bitrate ?? row.stream_bitrate ?? row.quality);
  if (kbps === null) {
    const text = str(row.totalBitrate ?? asRecord(row.summary)?.totalBitrate);
    const parsed = Number(text.replace(/[^\d.]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (kbps > 1000) return Math.round((kbps / 1000) * 10) / 10;
  return kbps;
}

export function shapeStreamItem(item: unknown, recent = false) {
  const row = asRecord(item);
  if (!row) return null;
  const coords = streamCoords(row);
  const progressMs = num(row.progressMs ?? row.view_offset ?? row.progress);
  const durationMs = num(row.durationMs ?? row.duration ?? row.totalDurationMs);
  const progressPercent =
    progressMs !== null && durationMs && durationMs > 0 ? Math.round((progressMs / durationMs) * 100) : num(row.progress_percent);
  return {
    id: str(row.id ?? row.session_id ?? row.sessionKey, `${streamUser(row)}-${streamTitle(row)}`),
    user: streamUser(row),
    title: streamTitle(row),
    client: streamClient(row),
    playback: str(row.state ?? row.playbackState ?? asRecord(row.playback)?.type ?? row.transcode_decision, recent ? "stopped" : "playing"),
    bitrateMbps: bitrateMbps(row),
    progressPercent,
    lat: coords.lat,
    lon: coords.lon,
    city: coords.city,
    country: coords.country,
    recent,
  };
}

export function shapeStreams(tracearr: unknown, tracearrV2: unknown, history: unknown, tautulli: unknown, plex: unknown) {
  const primary = asRecord(tracearrV2) && asArray(asRecord(tracearrV2)?.data).length ? tracearrV2 : tracearr;
  const wrap = asRecord(primary);
  const activeRaw = asArray(wrap?.data ?? wrap?.streams ?? primary);
  const summary = asRecord(wrap?.summary);
  let active = activeRaw.map((item) => shapeStreamItem(item, false)).filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (active.length === 0) {
    const tautulliData = asRecord(asRecord(asRecord(tautulli)?.response)?.data) ?? asRecord(tautulli);
    const sessions = asArray(tautulliData?.sessions);
    active = sessions.map((item) => shapeStreamItem(item, false)).filter((item): item is NonNullable<typeof item> => Boolean(item));
  }

  const historyWrap = asRecord(history);
  const recent = asArray(historyWrap?.data ?? unwrapData(history) ?? history)
    .map((item) => shapeStreamItem(item, true))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 20);

  const totalFromSummary = num(summary?.total);
  const bitrateText = str(summary?.totalBitrate);
  const bitrateFromSummary = Number(bitrateText.replace(/[^\d.]/g, ""));
  const totalMbps =
    (Number.isFinite(bitrateFromSummary) && bitrateFromSummary > 0
      ? bitrateFromSummary
      : active.reduce((sum, item) => sum + (item.bitrateMbps ?? 0), 0)) || 0;

  return {
    tautulli: tautulli ?? null,
    plex: plex ?? null,
    tracearr: tracearr ?? tracearrV2 ?? null,
    activeCount: totalFromSummary ?? active.length,
    totalMbps: Math.round(totalMbps * 10) / 10,
    active,
    recent,
  };
}

function queueRecords(value: unknown): Row[] {
  const row = asRecord(value);
  return asArray(row?.records ?? row?.queue ?? value).map((item) => asRecord(item) ?? {});
}

export function shapeMediaPipeline(live: Record<string, unknown>) {
  const sab = asRecord(live.sabnzbd);
  const sabQueue = asRecord(sab?.queue) ?? sab;
  const tdarr = asRecord(live.tdarr);
  const seerr = asRecord(live.seerr);
  const sonarrRecords = queueRecords(live.sonarr);
  const radarrRecords = queueRecords(live.radarr);
  const sabSlots = asArray(sabQueue?.slots);
  return {
    sabnzbd: {
      status: str(sabQueue?.status, live.sabnzbd ? "ok" : "unconfigured"),
      speed: str(sabQueue?.speed ?? sabQueue?.kbpersec),
      queueCount: num(sabQueue?.noofslots) ?? sabSlots.length,
      remaining: str(sabQueue?.sizeleft ?? sabQueue?.mbleft),
      paused: Boolean(sabQueue?.paused),
    },
    tdarr: {
      status: tdarr ? "ok" : "unconfigured",
      queue: num(tdarr?.queue ?? tdarr?.totalQueued ?? asRecord(tdarr?.table)?.queue) ?? 0,
      transcoding: num(tdarr?.transcodes ?? tdarr?.workers ?? asArray(tdarr?.workers).length) ?? 0,
    },
    seerr: {
      pending: num(seerr?.pending) ?? 0,
      approved: num(seerr?.approved) ?? 0,
      processing: num(seerr?.processing) ?? 0,
      available: num(seerr?.available) ?? 0,
      total: num(seerr?.total) ?? 0,
    },
    sonarr: {
      queueCount: num(asRecord(live.sonarr)?.totalRecords) ?? sonarrRecords.length,
      items: sonarrRecords.slice(0, 12).map((row) => ({
        title: str(row.title ?? asRecord(row.series)?.title, "Episode"),
        status: str(row.status ?? row.trackedDownloadStatus),
      })),
    },
    radarr: {
      queueCount: num(asRecord(live.radarr)?.totalRecords) ?? radarrRecords.length,
      items: radarrRecords.slice(0, 12).map((row) => ({
        title: str(row.title ?? asRecord(row.movie)?.title, "Movie"),
        status: str(row.status ?? row.trackedDownloadStatus),
      })),
    },
  };
}

function smartTemp(row: Row): number | null {
  return num(pick(row, ["temp_c", "temperature_celsius", "temperature", "temp", "airflow_temperature_cel"]));
}

function smartErrors(row: Row): number {
  const health = str(pick(row, ["health_ok", "health", "exit_status", "status"])).toLowerCase();
  let count = 0;
  if (health && !["ok", "passed", "true", "0", "healthy"].includes(health)) count += 1;
  count += num(row.media_errors) ?? 0;
  count += num(row.reallocated_sectors) ?? 0;
  count += num(row.pending_sectors) ?? 0;
  count += num(row.offline_uncorrectable) ?? 0;
  return count;
}

export function shapeStorage(hosts: Array<Record<string, unknown>>) {
  const raidRows: Row[] = [];
  const smartRows: Row[] = [];
  const disks: Row[] = [];
  for (const host of hosts) {
    for (const row of asArray(host.raid)) raidRows.push({ host: host.host, ...(asRecord(row) ?? {}) });
    for (const row of asArray(host.smart)) smartRows.push({ host: host.host, ...(asRecord(row) ?? {}) });
    for (const row of asArray(host.disks)) disks.push({ host: host.host, ...(asRecord(row) ?? {}) });
  }
  const md0 =
    raidRows.find((row) => /md0/i.test(str(row.device ?? row.name))) ??
    raidRows[0] ??
    null;
  const mdDisk =
    disks.find((row) => /md0/i.test(str(row.device ?? row.path))) ??
    disks.find((row) => str(row.host) === "valhal" && /md|raid|storage|tank/i.test(str(row.path ?? row.device))) ??
    disks.find((row) => str(row.host) === "valhal") ??
    disks[0] ??
    null;
  const used = num(mdDisk?.used);
  const total = num(mdDisk?.total);
  const usedPercent = num(mdDisk?.usedPercent) ?? (used !== null && total ? Math.round((used / total) * 1000) / 10 : null);
  const temps = smartRows
    .map((row) => ({
      device: str(row.device ?? row.serial, "disk"),
      host: str(row.host),
      celsius: smartTemp(row),
    }))
    .filter((row) => row.celsius !== null);
  const smartErrorCount = smartRows.reduce((sum, row) => sum + smartErrors(row), 0);
  const raidState = str(md0?.activity_state ?? md0?.status ?? md0?.array_state ?? md0?.state, md0 ? "unknown" : "unconfigured");
  const alerts: Array<{ level: string; message: string }> = [];
  if (md0 && !/clean|active|idle|ok/i.test(raidState)) {
    alerts.push({ level: "warning", message: `RAID state ${raidState}` });
  }
  if (smartErrorCount > 0) alerts.push({ level: "critical", message: `${smartErrorCount} SMART errors` });
  if ((usedPercent ?? 0) >= 90) alerts.push({ level: "warning", message: "Storage above 90 percent" });
  return {
    device: str(md0?.device ?? mdDisk?.device ?? mdDisk?.path, "md0"),
    usedBytes: used,
    totalBytes: total,
    usedTb: used !== null ? Math.round((used / 1e12) * 100) / 100 : null,
    totalTb: total !== null ? Math.round((total / 1e12) * 100) / 100 : null,
    usedPercent,
    raidState,
    raidLevel: str(md0?.level ?? md0?.raid_level, "raid5"),
    activeDisks: num(md0?.active ?? md0?.raid_disks ?? md0?.working_disks),
    failedDisks: num(md0?.failed ?? md0?.failed_disks) ?? 0,
    smartErrorCount,
    temps,
    alerts,
    disks: disks.map((row) => ({
      host: str(row.host),
      path: str(row.path),
      device: str(row.device),
      usedPercent: num(row.usedPercent),
      used: num(row.used),
      total: num(row.total),
    })),
    smart: smartRows.map((row) => ({
      host: str(row.host),
      device: str(row.device ?? row.serial),
      tempC: smartTemp(row),
      errors: smartErrors(row),
      health: str(pick(row, ["health_ok", "health", "status"]), "unknown"),
    })),
  };
}

function parseUptimeSeconds(status: string, created: unknown): number | null {
  const createdNum = num(created);
  if (createdNum && createdNum > 1_000_000_000) {
    return Math.max(0, Math.floor(Date.now() / 1000 - createdNum));
  }
  const text = status.toLowerCase();
  const match = text.match(/up\s+(?:about\s+)?(\d+)\s+(second|minute|hour|day|week|month)/);
  if (!match) {
    if (/up\s+about an hour/.test(text)) return 3600;
    if (/up\s+less than a second/.test(text)) return 1;
    return null;
  }
  const n = Number(match[1]);
  const unit = match[2];
  const mul: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000 };
  return n * (mul[unit] ?? 1);
}

export function dockerCpuPercent(stats: unknown): number | null {
  const row = asRecord(stats);
  if (!row) return null;
  const cpu = asRecord(row.cpu_stats);
  const prev = asRecord(row.precpu_stats);
  const cpuUsage = asRecord(cpu?.cpu_usage);
  const prevUsage = asRecord(prev?.cpu_usage);
  const cpuDelta = (num(cpuUsage?.total_usage) ?? 0) - (num(prevUsage?.total_usage) ?? 0);
  const systemDelta = (num(cpu?.system_cpu_usage) ?? 0) - (num(prev?.system_cpu_usage) ?? 0);
  const online = num(cpu?.online_cpus) ?? asArray(cpuUsage?.percpu_usage).length ?? 1;
  if (cpuDelta <= 0 || systemDelta <= 0) return 0;
  return Math.round((cpuDelta / systemDelta) * online * 1000) / 10;
}

export function dockerMem(stats: unknown): { bytes: number | null; percent: number | null } {
  const mem = asRecord(asRecord(stats)?.memory_stats);
  const usage = num(mem?.usage);
  const cache = num(asRecord(mem?.stats)?.cache) ?? num(asRecord(mem?.stats)?.inactive_file) ?? 0;
  const limit = num(mem?.limit);
  if (usage === null) return { bytes: null, percent: null };
  const bytes = Math.max(0, usage - cache);
  const percent = limit && limit > 0 ? Math.round((bytes / limit) * 1000) / 10 : null;
  return { bytes, percent };
}

export function shapeContainersDetailed(
  live: unknown,
  statsById: Record<string, unknown>,
) {
  if (!Array.isArray(live)) {
    return { total: 0, running: 0, healthy: 0, items: [] as Array<Record<string, unknown>> };
  }
  const items = live.map((item) => {
    const row = asRecord(item) ?? {};
    const names = Array.isArray(row.Names) ? (row.Names as string[]).map((n) => n.replace(/^\//, "")) : [];
    const id = str(row.Id);
    const stats = statsById[id] ?? statsById[id.slice(0, 12)];
    const mem = dockerMem(stats);
    const state = str(row.State, "unknown");
    const status = str(row.Status);
    const healthy = state === "running" && !/unhealthy|restarting|dead|exited/i.test(status);
    return {
      id: id || null,
      name: names[0] ?? id.slice(0, 12) ?? "container",
      names,
      image: row.Image ?? null,
      state,
      status,
      healthy,
      cpuPercent: dockerCpuPercent(stats),
      memBytes: mem.bytes,
      memPercent: mem.percent,
      uptimeSeconds: parseUptimeSeconds(status, row.Created),
    };
  });
  return {
    total: items.length,
    running: items.filter((c) => c.state === "running").length,
    healthy: items.filter((c) => c.healthy).length,
    items,
  };
}

export function shapeLanClients(rows: Row[]) {
  const clients = rows.map((row) => {
    const rx = num(pick(row, ["bytes_recv", "rx_bytes", "rxBytes", "bytesRecv"])) ?? 0;
    const tx = num(pick(row, ["bytes_sent", "tx_bytes", "txBytes", "bytesSent"])) ?? 0;
    return {
      hostname: str(row.hostname ?? row.name ?? row.host, "client"),
      ip: str(row.ip ?? row.address),
      mac: str(row.mac),
      rxBytes: rx,
      txBytes: tx,
      bytes: rx + tx,
    };
  });
  clients.sort((a, b) => b.bytes - a.bytes || a.hostname.localeCompare(b.hostname));
  return clients;
}

export function shapeAlerts(input: {
  sources: Record<string, { status: string }>;
  xyopsActive: number;
  storageAlerts: Array<{ level: string; message: string }>;
  vpnHealthy: boolean;
}) {
  const badSources = Object.values(input.sources).filter((s) => s.status === "unreachable" || s.status === "error").length;
  const count = badSources + input.xyopsActive + input.storageAlerts.length + (input.vpnHealthy ? 0 : 1);
  let level: "ok" | "warn" | "crit" = "ok";
  if (input.storageAlerts.some((a) => a.level === "critical") || input.xyopsActive > 0) level = "crit";
  else if (count > 0) level = "warn";
  const message = count === 0 ? "All clear" : `${count} active`;
  return { level, count, message };
}

export function valhalUptime(hosts: Array<{ host: string; uptimeSeconds: number | null }>): number | null {
  return hosts.find((h) => h.host === "valhal")?.uptimeSeconds ?? hosts.find((h) => h.uptimeSeconds !== null)?.uptimeSeconds ?? null;
}
