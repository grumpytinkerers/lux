import { round1, round2, roundInt } from "./round.js";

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

function lowerRow(row: Row | null): Row | null {
  if (!row) return null;
  const out: Row = { ...row };
  for (const [key, value] of Object.entries(row)) {
    out[key.toLowerCase()] = value;
  }
  return out;
}

function pick(row: Row | null, keys: string[]): unknown {
  if (!row) return undefined;
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") return row[key];
    const lowered = row[key.toLowerCase()];
    if (lowered !== undefined && lowered !== null && lowered !== "") return lowered;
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

function speedFieldToMbps(row: Row, bitsKeys: string[], mbpsKeys: string[], rawKeys: string[]): number | null {
  const bits = num(pick(row, bitsKeys));
  if (bits !== null) return round1(bits / 1_000_000);
  const direct = num(pick(row, mbpsKeys));
  if (direct !== null) return round1(direct);
  const raw = num(pick(row, rawKeys));
  if (raw === null) return null;
  if (raw > 10_000) return bytesPerSecondToMbps(raw);
  return round1(raw);
}

function seriesNumbers(value: unknown): number[] {
  return asArray(value)
    .map((item) => num(item))
    .filter((item): item is number => item !== null);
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

function speedResultRow(item: unknown): Row | null {
  const outer = asRecord(item);
  if (!outer) return null;
  if (
    outer.download_bits !== undefined ||
    outer.download !== undefined ||
    outer.down !== undefined ||
    outer.downloadMbps !== undefined
  ) {
    return outer;
  }
  return asRecord(outer.data) ?? outer;
}

function shapeSpeedSample(item: unknown, fallbackId: string) {
  const row = speedResultRow(item);
  if (!row) return null;
  const data = asRecord(row.data) ?? row;
  const failed = Boolean(row.failed);
  return {
    id: row.id ?? fallbackId,
    time: isoTime(row.created_at ?? row.updated_at ?? row.time ?? row.t ?? (num(row.ts) !== null ? new Date((num(row.ts) as number) * 1000).toISOString() : null)),
    downloadMbps: speedFieldToMbps(row, ["download_bits"], ["downloadMbps", "down"], ["download", "down"]),
    uploadMbps: speedFieldToMbps(row, ["upload_bits"], ["uploadMbps", "up"], ["upload", "up"]),
    pingMs: round1(num(row.udp_rtt_ms) ?? num(row.udp) ?? num(row.ping) ?? num(row.pingMs)),
    jitterMs: round1(num(row.udp_jitter_ms) ?? num(row.jitterMs) ?? num(row.jitter)),
    lossPct: round1(num(row.udp_loss_pct) ?? num(row.lossPct)),
    status: failed ? "failed" : str(row.status, "completed"),
    server: str(pick(data, ["server", "server_name", "isp", "method"]) || pick(row, ["server", "server_name", "isp", "method"])),
  };
}

export function shapeSpeedtest(latestRaw: unknown, historyRaw: unknown) {
  const latest = speedResultRow(latestRaw) ?? asRecord(unwrapData(latestRaw)) ?? asRecord(latestRaw);
  const chartPoints = asArray(asRecord(historyRaw)?.points);
  const historyList = chartPoints.length
    ? chartPoints
    : asArray(unwrapData(historyRaw)).length
      ? asArray(unwrapData(historyRaw))
      : asArray(asRecord(historyRaw)?.results);
  const mapped = historyList
    .map((item, index) => shapeSpeedSample(item, `speed-${index}`))
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
  const history = chartPoints.length ? mapped : [...mapped].reverse();

  const latestSampleRaw = latest ? shapeSpeedSample(latest, "latest") : null;
  const latestSample =
    latestSampleRaw && latestSampleRaw.downloadMbps !== null
      ? latestSampleRaw
      : history[history.length - 1] ?? latestSampleRaw;
  const downloadMbps = latestSample?.downloadMbps ?? null;
  const uploadMbps = latestSample?.uploadMbps ?? null;
  const pingMs = latestSample?.pingMs ?? null;
  const sparkline = history
    .filter((row) => row.downloadMbps !== null)
    .map((row) => ({ time: row.time, value: row.downloadMbps as number }));

  return {
    downloadMbps,
    uploadMbps,
    pingMs,
    jitterMs: round1(latestSample?.jitterMs ?? (latest ? num(pick(asRecord(latest.data) ?? latest, ["jitter", "jitterMs", "udp_jitter_ms"])) : null)),
    lossPct: round1(latestSample?.lossPct ?? null),
    status: latest ? str(latest.status, latest.failed ? "failed" : "completed") : latestSample?.status ?? "unconfigured",
    testedAt: latestSample?.time ?? (latest ? isoTime(latest.created_at ?? latest.updated_at) : null),
    server: latestSample?.server || (latest ? str(pick(latest, ["server", "server_name", "method", "service"])) : ""),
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
  let rxHistory = counterRateHistory(wanHistory, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes", "rx", "rx_bps", "rxBps"], {
    asMbps: true,
  });
  let txHistory = counterRateHistory(wanHistory, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes", "tx", "tx_bps", "txBps"], {
    asMbps: true,
  });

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
    if (rxHistory.length === 0) {
      rxHistory = counterRateHistory(best, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes"], { asMbps: true });
    }
    if (txHistory.length === 0) {
      txHistory = counterRateHistory(best, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes"], { asMbps: true });
    }
  }

  const rxBytes = num(pick(row, ["bytes_recv", "bytesRecv", "rx_bytes"]));
  const txBytes = num(pick(row, ["bytes_sent", "bytesSent", "tx_bytes"]));
  let rxBps = num(pick(row, ["rx_bps", "rxBps", "bytes_recv_per_sec"]));
  let txBps = num(pick(row, ["tx_bps", "txBps", "bytes_sent_per_sec"]));
  if ((rxBps === null || txBps === null) && wanHistory.length >= 2) {
    const prev = wanHistory[wanHistory.length - 2]!;
    const cur = wanHistory[wanHistory.length - 1]!;
    const dt = Math.max(1, (Date.parse(str(cur.time)) - Date.parse(str(prev.time))) / 1000);
    const rxDelta = (num(pick(cur, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes", "rx"])) ?? 0) - (num(pick(prev, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes", "rx"])) ?? 0);
    const txDelta = (num(pick(cur, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes", "tx"])) ?? 0) - (num(pick(prev, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes", "tx"])) ?? 0);
    if (rxBps === null && rxDelta >= 0) rxBps = rxDelta / dt;
    if (txBps === null && txDelta >= 0) txBps = txDelta / dt;
  }

  return {
    ip,
    publicIp: ip,
    rxBytes,
    txBytes,
    rxBps: round1(rxBps),
    txBps: round1(txBps),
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
  const topClients = topNamedCounts(stats.top_clients ?? stats.topClients, 10);
  const topUpstreams = topNamedCounts(stats.top_upstreams ?? stats.topUpstreams, 10);
  const hourlyQueries = seriesNumbers(stats.dns_queries ?? stats.hourlyQueries);
  const hourlyBlocked = seriesNumbers(stats.blocked_filtering ?? stats.hourlyBlocked);
  const hourly = hourlyQueries.map((count, index) => ({
    hour: index,
    queries: count,
    blocked: hourlyBlocked[index] ?? 0,
  }));
  const rawUnits = str(stats.time_units ?? stats.timeUnits).toLowerCase();
  const timeUnits: "days" | "hours" =
    rawUnits === "days" || rawUnits === "day" || hourlyQueries.length > 24 ? "days" : "hours";
  return {
    queries,
    blocked,
    allowed,
    blockPercent,
    blockRatePct: blockPercent,
    avgProcessingMs: round1((num(stats.avg_processing_time) ?? 0) * 1000),
    timeUnits,
    hourlyQueries,
    hourlyBlocked,
    hourly,
    topBlocked,
    topQueried,
    topClients,
    topUpstreams,
    topBlockedDomains: topBlocked,
    topQueriedDomains: topQueried,
    topBlockedDomain: topBlocked[0]?.name ?? "",
  };
}

function chronologicalRows(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => str(a.time).localeCompare(str(b.time)));
}

function lastPair(rows: Row[]): [Row, Row] | null {
  const sorted = chronologicalRows(rows);
  if (sorted.length < 2) return null;
  return [sorted[sorted.length - 2]!, sorted[sorted.length - 1]!];
}

function deltaPerSecond(prev: Row, cur: Row, keys: string[]): number | null {
  const dt = Math.max(1, (Date.parse(str(cur.time)) - Date.parse(str(prev.time))) / 1000);
  const curVal = num(pick(cur, keys));
  const prevVal = num(pick(prev, keys));
  if (curVal === null || prevVal === null) return null;
  const delta = curVal - prevVal;
  if (delta < 0) return null;
  return delta / dt;
}

function latestRows(rows: Row[], keyFn: (row: Row) => string): Row[] {
  const sorted = [...rows].sort((a, b) => str(b.time).localeCompare(str(a.time)));
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const row of sorted) {
    const key = keyFn(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function cpuTotalPct(row: Row): number | null {
  const idle = num(row.usage_idle);
  if (idle !== null) return round1(100 - idle);
  return round1(num(row.usage_active) ?? num(row.usagePercent) ?? num(row.totalPct));
}

function preferredInterface(rows: Row[]): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const name = str(row.interface, "eth0");
    if (/^(lo|docker|veth|br-|virbr|tun|wg)/i.test(name)) continue;
    const bytes = (num(row.bytes_recv) ?? 0) + (num(row.bytes_sent) ?? 0);
    totals.set(name, Math.max(totals.get(name) ?? 0, bytes));
  }
  let best = "";
  let peak = -1;
  for (const [name, bytes] of totals) {
    if (bytes > peak) {
      peak = bytes;
      best = name;
    }
  }
  return best || str(rows[0]?.interface, "eth0");
}

function hostTempC(sensorRows: Row[], smartRows: Row[]): number | null {
  for (const row of sensorRows) {
    const temp = num(pick(row, ["temp_input", "tempC", "temp", "temperature", "cpu_temp"]));
    if (temp !== null && temp > 0 && temp < 150) return roundInt(temp);
  }
  const smartTemps = smartRows.map((row) => num(pick(row, ["temp_c", "temperature_celsius", "temperature", "temp"]))).filter((n): n is number => n !== null);
  if (!smartTemps.length) return null;
  return roundInt(Math.max(...smartTemps));
}

function chronologicalHistory(rows: Row[], valueFn: (row: Row) => number | null) {
  return chronological(rows)
    .map((row) => {
      const value = valueFn(row);
      return value === null ? null : { time: isoTime(row.time), value };
    })
    .filter((row): row is { time: string | null; value: number } => Boolean(row))
    .slice(-32);
}

function seriesLooksLikeRates(values: number[]): boolean {
  if (values.length < 2) return false;
  let decreases = 0;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i]! < values[i - 1]!) decreases += 1;
  }
  if (decreases === 0) return false;
  return Math.max(...values) < 100_000;
}

function convertCounterRate(delta: number, dt: number, asMbps: boolean): number {
  const perSecond = delta / dt;
  const value = asMbps ? (perSecond * 8) / 1_000_000 : perSecond;
  return Math.max(0, round1(value) ?? 0);
}

export function counterRateHistory(
  rows: Row[],
  keys: string[],
  options: { asMbps?: boolean; limit?: number } = {},
): Array<{ time: string | null; value: number }> {
  const asMbps = Boolean(options.asMbps);
  const limit = options.limit ?? 32;
  const sorted = chronological(rows);
  const samples = sorted
    .map((row) => ({ time: isoTime(row.time), value: num(pick(row, keys)), row }))
    .filter((row): row is { time: string | null; value: number; row: Row } => row.value !== null);
  if (samples.length === 0) return [];
  const values = samples.map((sample) => sample.value);
  if (seriesLooksLikeRates(values)) {
    return samples
      .map((sample) => ({ time: sample.time, value: Math.max(0, round1(sample.value) ?? 0) }))
      .slice(-limit);
  }
  const history: Array<{ time: string | null; value: number }> = [];
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1]!;
    const cur = samples[i]!;
    const dt = Math.max(1, (Date.parse(str(cur.row.time)) - Date.parse(str(prev.row.time))) / 1000);
    const delta = cur.value - prev.value;
    if (delta < 0) continue;
    history.push({ time: cur.time, value: convertCounterRate(delta, dt, asMbps) });
  }
  return history.slice(-limit);
}

function preferredHostDisk(disks: Row[]): Row | null {
  if (!disks.length) return null;
  return (
    disks.find((row) => str(row.path) === "/") ??
    disks.find((row) => /md|raid|storage|tank/i.test(str(row.path ?? row.device))) ??
    disks[0] ??
    null
  );
}

export function shapeHostTelemetry(measurements: Record<string, Row[]>) {
  const cpuRows = measurements.cpu ?? [];
  const memRows = measurements.mem ?? [];
  const systemRows = measurements.system ?? [];
  const netRows = measurements.net ?? [];
  const diskioRows = measurements.diskio ?? [];
  const netstatRows = measurements.netstat ?? [];
  const sensorRows = measurements.sensors ?? [];
  const smartRows = measurements.smart ?? [];
  const diskRows = measurements.disk ?? [];
  const mdstatRows = measurements.mdstat ?? [];

  const hosts = new Set<string>();
  for (const rows of [cpuRows, memRows, systemRows, netRows, diskioRows, netstatRows, sensorRows, smartRows, diskRows, mdstatRows]) {
    for (const row of rows) hosts.add(str(row.host, "unknown"));
  }

  const mapped = [...hosts].map((host) => {
    const hostCpu = cpuRows.filter((row) => str(row.host) === host);
    const totalCpu = latestRows(hostCpu, (row) => str(row.cpu, "cpu-total")).find((row) => !row.cpu || row.cpu === "cpu-total") ?? hostCpu[0] ?? null;
    const coreLatest = latestRows(
      hostCpu.filter((row) => row.cpu && row.cpu !== "cpu-total"),
      (row) => str(row.cpu),
    );
    const cores = coreLatest
      .map((row) => {
        const idle = num(row.usage_idle);
        return {
          id: str(row.cpu, "cpu0"),
          sysPct: round1(num(row.usage_system) ?? num(row.sysPct)),
          userPct: round1(num(row.usage_user) ?? num(row.userPct)),
          iowaitPct: round1(num(row.usage_iowait) ?? num(row.iowaitPct)),
          totalPct: idle !== null ? round1(100 - idle) : cpuTotalPct(row),
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

    const mem = latestRows(memRows.filter((row) => str(row.host) === host), () => host)[0] ?? null;
    const system = latestRows(systemRows.filter((row) => str(row.host) === host), () => host)[0] ?? null;
    const netstat = latestRows(netstatRows.filter((row) => str(row.host) === host), () => host)[0] ?? null;
    const sensors = latestRows(sensorRows.filter((row) => str(row.host) === host), (row) => str(row.sensor ?? row.feature ?? row.chip ?? "sensor"));
    const smart = smartRows.filter((row) => str(row.host) === host);
    const hostNet = netRows.filter((row) => str(row.host) === host);
    const iface = preferredInterface(hostNet);
    const ifaceRows = hostNet.filter((row) => str(row.interface, "eth0") === iface);
    const netPair = lastPair(ifaceRows);
    const latestNet = latestRows(ifaceRows, () => iface)[0] ?? null;
    const rxHistory = counterRateHistory(ifaceRows, ["bytes_recv", "bytesRecv", "rx_bytes", "rxBytes"]);
    const txHistory = counterRateHistory(ifaceRows, ["bytes_sent", "bytesSent", "tx_bytes", "txBytes"]);
    const hostDisks = diskRows.filter((row) => str(row.host) === host);
    const primaryDisk = preferredHostDisk(hostDisks);
    const diskUsed = num(primaryDisk?.used);
    const diskTotal = num(primaryDisk?.total);
    const diskPercent = round1(
      num(primaryDisk?.used_percent) ??
        num(primaryDisk?.usedPercent) ??
        (diskUsed !== null && diskTotal ? (diskUsed / diskTotal) * 100 : null),
    );
    const hostDiskio = diskioRows.filter((row) => str(row.host) === host && !/loop|ram|sr/i.test(str(row.name ?? row.device)));
    const diskLatest = latestRows(hostDiskio, (row) => str(row.name ?? row.device, "disk"));
    const readTotalBytes = diskLatest.reduce((sum, row) => sum + (num(pick(row, ["read_bytes", "readBytes"])) ?? 0), 0);
    const writeTotalBytes = diskLatest.reduce((sum, row) => sum + (num(pick(row, ["write_bytes", "writeBytes"])) ?? 0), 0);
    let readBps: number | null = diskLatest.length ? 0 : null;
    let writeBps: number | null = diskLatest.length ? 0 : null;
    for (const device of diskLatest) {
      const name = str(device.name ?? device.device, "disk");
      const pair = lastPair(hostDiskio.filter((row) => str(row.name ?? row.device, "disk") === name));
      if (!pair) continue;
      readBps = (readBps ?? 0) + (deltaPerSecond(pair[0], pair[1], ["read_bytes", "readBytes"]) ?? 0);
      writeBps = (writeBps ?? 0) + (deltaPerSecond(pair[0], pair[1], ["write_bytes", "writeBytes"]) ?? 0);
    }

    const usedBytes = num(mem?.used);
    const totalBytes = num(mem?.total);
    const freeBytes = num(mem?.free) ?? num(mem?.available);
    const cachedBytes = num(mem?.cached) ?? num(mem?.cache);
    const usedPct = round1(num(mem?.used_percent) ?? (usedBytes !== null && totalBytes ? (usedBytes / totalBytes) * 100 : null));
    const swapUsedBytes = num(mem?.swap_used) ?? num(mem?.swapUsedBytes);
    const swapTotalBytes = num(mem?.swap_total) ?? num(mem?.swapTotalBytes);
    const swapPercent = round1(
      num(mem?.swap_used_percent) ??
        num(mem?.swapPercent) ??
        (swapUsedBytes !== null && swapTotalBytes ? (swapUsedBytes / swapTotalBytes) * 100 : null),
    );
    const coreCount = num(system?.n_cpus) ?? (cores.length || null);
    const retrans = num(netstat?.tcp_retrans_segs);
    const outSegs = num(netstat?.tcp_out_segs);
    const retransPct = retrans !== null && outSegs ? round1((retrans / outSegs) * 100) : round1(num(netstat?.retransPct));
    const online = Boolean(totalCpu || mem || system);

    return {
      host,
      online,
      cpuPercent: totalCpu ? cpuTotalPct(totalCpu) : null,
      memPercent: usedPct,
      uptimeSeconds: num(system?.uptime),
      load1: round2(num(system?.load1)),
      load5: round2(num(system?.load5)),
      load15: round2(num(system?.load15)),
      tempC: hostTempC(sensors, smart),
      coreCount,
      cpuHistory: chronologicalHistory(
        hostCpu.filter((row) => !row.cpu || row.cpu === "cpu-total"),
        (row) => cpuTotalPct(row),
      ),
      memHistory: chronologicalHistory(
        memRows.filter((row) => str(row.host) === host),
        (row) => round1(num(row.used_percent)),
      ),
      diskPercent,
      diskUsedBytes: diskUsed,
      diskTotalBytes: diskTotal,
      diskPath: str(primaryDisk?.path ?? primaryDisk?.device),
      rxHistory,
      txHistory,
      cpu: {
        usagePercent: totalCpu ? cpuTotalPct(totalCpu) : null,
        sysPct: round1(num(totalCpu?.usage_system)),
        userPct: round1(num(totalCpu?.usage_user)),
        iowaitPct: round1(num(totalCpu?.usage_iowait)),
        stealPct: round1(num(totalCpu?.usage_steal)),
        idlePct: round1(num(totalCpu?.usage_idle)),
        cores,
        coreCount,
        uptimeSeconds: num(system?.uptime),
        load1: round2(num(system?.load1)),
        load5: round2(num(system?.load5)),
        load15: round2(num(system?.load15)),
        tempC: hostTempC(sensors, smart),
        time: totalCpu?.time ?? null,
      },
      mem: {
        usedPercent: usedPct,
        used: usedBytes,
        total: totalBytes,
        available: num(mem?.available) ?? freeBytes,
        freeBytes,
        usedBytes,
        cachedBytes,
        totalBytes,
        usedPct,
        swapUsedBytes,
        swapTotalBytes,
        swapPercent,
        time: mem?.time ?? null,
      },
      system: {
        load1: round2(num(system?.load1)),
        load5: round2(num(system?.load5)),
        load15: round2(num(system?.load15)),
        uptime: num(system?.uptime),
        nCpus: coreCount,
        time: system?.time ?? null,
      },
      network: {
        interface: iface,
        rxBps: round1(netPair ? deltaPerSecond(netPair[0], netPair[1], ["bytes_recv", "bytesRecv"]) : num(latestNet?.rxBps)),
        txBps: round1(netPair ? deltaPerSecond(netPair[0], netPair[1], ["bytes_sent", "bytesSent"]) : num(latestNet?.txBps)),
        rxTotalBytes: num(latestNet?.bytes_recv),
        txTotalBytes: num(latestNet?.bytes_sent),
        retransPct: round1(retransPct),
        tcpActive: num(netstat?.tcp_active_opens ?? netstat?.tcpActive),
        tcpPassive: num(netstat?.tcp_passive_opens ?? netstat?.tcpPassive),
        tcpFails: num(netstat?.tcp_attempt_fails ?? netstat?.tcpFails),
        rxHistory,
        txHistory,
      },
      diskIo: {
        readBps: round1(readBps),
        writeBps: round1(writeBps),
        readTotalBytes: diskLatest.length ? readTotalBytes : null,
        writeTotalBytes: diskLatest.length ? writeTotalBytes : null,
      },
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
  const alertsWrap = asRecord(alertsRaw) ?? asRecord(livePing);
  const rows = asArray(alertsWrap?.rows ?? alertsWrap?.alerts ?? unwrapData(alertsRaw) ?? unwrapData(livePing) ?? alertsRaw ?? livePing);
  let parsedRaw: unknown = influxRaw;
  const rawRow = asRecord(influxRaw);
  if (rawRow && typeof rawRow.payload === "string") {
    try {
      parsedRaw = JSON.parse(rawRow.payload);
    } catch {
      parsedRaw = rawRow;
    }
  }
  const fallback = asArray(asRecord(parsedRaw)?.alerts ?? asRecord(parsedRaw)?.rows ?? parsedRaw);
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
  const servers = asArray(asRecord(serversRaw)?.rows ?? asRecord(serversRaw)?.servers ?? unwrapData(serversRaw) ?? serversRaw).map((item) => {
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
  const show = str(row.showTitle ?? row.show_title ?? media?.showTitle ?? media?.show_title ?? media?.grandparentTitle ?? row.grandparentTitle);
  const title = str(row.mediaTitle ?? row.media_title ?? media?.title ?? row.title ?? row.full_title);
  if (show && title && show !== title) return `${show} - ${title}`;
  return title || show || "Untitled";
}

function streamUser(row: Row): string {
  const user = asRecord(row.user);
  return str(
    row.username ??
      user?.identityName ??
      user?.identity_name ??
      user?.displayName ??
      user?.username ??
      row.user ??
      row.friendly_name,
    "Unknown",
  );
}

function streamClient(row: Row): string {
  const playback = asRecord(row.playback);
  return str(row.player ?? row.device ?? row.product ?? playback?.player ?? row.platform ?? row.client, "Unknown");
}

function streamCoords(row: Row): { lat: number | null; lon: number | null; city: string; country: string } {
  const location = asRecord(row.location) ?? asRecord(row.geo) ?? asRecord(row.geoLocation);
  const lat = num(pick(row, ["geoLat", "geo_lat", "lat", "latitude"]) ?? pick(location, ["lat", "latitude", "geoLat", "geo_lat"]));
  const lon = num(
    pick(row, ["geoLon", "geo_lon", "lon", "lng", "longitude"]) ?? pick(location, ["lon", "lng", "longitude", "geoLon", "geo_lon"]),
  );
  return {
    lat,
    lon,
    city: str(pick(row, ["geoCity", "geo_city", "city"]) ?? pick(location, ["city", "geoCity", "geo_city"])),
    country: str(pick(row, ["geoCountry", "geo_country", "country"]) ?? pick(location, ["country", "geoCountry", "geo_country"])),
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
  if (kbps > 1000) return round1(kbps / 1000);
  return round1(kbps);
}

function playbackDecision(row: Row, recent: boolean): string {
  const decision = str(
    row.videoDecision ??
      row.video_decision ??
      row.transcode_decision ??
      asRecord(row.playback)?.decision ??
      asRecord(row.playback)?.type,
  ).toLowerCase();
  if (row.isTranscode === true || row.is_transcode === true || decision.includes("transcode")) return "transcode";
  if (decision === "copy" || decision.includes("direct stream")) return "direct stream";
  if (decision === "directplay" || decision.includes("direct")) return "direct play";
  return str(row.playbackState ?? row.state ?? row.status, recent ? "stopped" : "playing");
}

export function shapeStreamItem(item: unknown, recent = false) {
  const row = asRecord(item);
  if (!row) return null;
  const coords = streamCoords(row);
  const progressMs = num(row.progressMs ?? row.progress_ms ?? row.view_offset ?? row.progress);
  const mediaMs = num(row.totalDurationMs ?? row.total_duration_ms ?? row.durationMs ?? row.duration_ms ?? row.duration);
  const percent = num(row.percent_complete ?? row.progress_percent);
  const progressPercent =
    percent !== null
      ? Math.round(percent)
      : progressMs !== null && mediaMs && mediaMs > 0
        ? Math.round((progressMs / mediaMs) * 100)
        : null;
  const playback = playbackDecision(row, recent);
  return {
    id: str(row.id ?? row.session_id ?? row.sessionKey, `${streamUser(row)}-${streamTitle(row)}`),
    user: streamUser(row),
    title: streamTitle(row),
    client: streamClient(row),
    playback,
    status: str(row.state ?? row.status ?? row.playbackState ?? playback, recent ? "stopped" : "playing"),
    bitrateMbps: bitrateMbps(row),
    progressPercent,
    lat: coords.lat,
    lon: coords.lon,
    lng: coords.lon,
    city: coords.city,
    country: coords.country,
    recent,
  };
}

export function tracearrRecords(raw: unknown): Row[] {
  if (Array.isArray(raw)) return raw.map((item) => asRecord(item) ?? {});
  const wrap = asRecord(raw);
  if (!wrap) return [];
  const nested = wrap.data ?? wrap.history ?? wrap.streams ?? wrap.users ?? wrap.plays ?? wrap.rows ?? wrap.sessions;
  if (Array.isArray(nested)) return nested.map((item) => asRecord(item) ?? {});
  const inner = asRecord(nested);
  if (inner && Array.isArray(inner.data)) return inner.data.map((item) => asRecord(item) ?? {});
  return [];
}

function lastNDates(days: number, now = new Date()): string[] {
  const dates: string[] = [];
  const utc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = days - 1; i >= 0; i -= 1) {
    dates.push(new Date(utc - i * 86_400_000).toISOString().slice(0, 10));
  }
  return dates;
}

function dayKey(value: unknown): string {
  const text = str(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const iso = unixToIso(value);
  return iso ? iso.slice(0, 10) : "";
}

function historyStartedAt(row: Row): unknown {
  return row.startedAt ?? row.started_at ?? row.date ?? row.stoppedAt ?? row.stopped_at;
}

function historyMediaKind(row: Row): "movies" | "tv" | "other" {
  const type = str(row.mediaType ?? row.media_type ?? row.type).toLowerCase();
  if (type === "movie" || type === "film") return "movies";
  if (type === "episode" || type === "show" || type === "tv" || type === "season") return "tv";
  if (str(row.showTitle ?? row.show_title ?? row.grandparentTitle)) return "tv";
  return "other";
}

function watchSeconds(row: Row): number {
  const ms = num(row.durationMs ?? row.duration_ms ?? row.watch_time_ms ?? row.watchTimeMs);
  if (ms !== null) return ms > 10_000 ? ms / 1000 : ms;
  const seconds = num(row.duration ?? row.watchTime ?? row.watch_time);
  if (seconds !== null) return seconds;
  const hours = num(row.watchTimeHours ?? row.watch_time_hours);
  return hours !== null ? hours * 3600 : 0;
}

function mixBucket(row: Row): "directPlay" | "directStream" | "transcode" | null {
  const decision = playbackDecision(row, true).toLowerCase();
  if (decision.includes("transcode")) return "transcode";
  if (decision.includes("direct stream") || decision.includes("copy")) return "directStream";
  if (decision.includes("direct")) return "directPlay";
  return null;
}

function withMixPercents(directPlay: number, directStream: number, transcode: number) {
  const total = directPlay + directStream + transcode;
  const pct = (value: number) => (total ? Math.round((value / total) * 1000) / 10 : 0);
  return {
    directPlay,
    directStream,
    transcode,
    total,
    directPlayPercent: pct(directPlay),
    directStreamPercent: pct(directStream),
    transcodePercent: pct(transcode),
  };
}

function plexSessionRows(raw: unknown): Row[] {
  const wrap = asRecord(raw);
  const container = asRecord(wrap?.MediaContainer) ?? wrap;
  return asArray(container?.Metadata ?? container?.Video ?? wrap?.sessions).map((item) => {
    const row = asRecord(item) ?? {};
    const user = asRecord(row.User) ?? asRecord(row.user);
    const player = asRecord(row.Player) ?? asRecord(row.player);
    const transcode = asRecord(row.TranscodeSession);
    const media = asRecord(asArray(row.Media)[0]);
    return {
      ...row,
      username: str(user?.title ?? user?.username ?? row.user, ""),
      mediaTitle: str(row.title),
      showTitle: str(row.grandparentTitle),
      player: str(player?.title ?? player?.product ?? row.player),
      progressMs: num(row.viewOffset ?? row.view_offset),
      durationMs: num(row.duration),
      bitrate: num(row.bitrate ?? media?.bitrate),
      videoDecision: str(transcode?.videoDecision ?? (transcode ? "transcode" : "directplay")),
      isTranscode: Boolean(transcode),
    };
  });
}

function mergePlexLive(
  active: Array<NonNullable<ReturnType<typeof shapeStreamItem>>>,
  plex: unknown,
): Array<NonNullable<ReturnType<typeof shapeStreamItem>>> {
  const plexItems = plexSessionRows(plex)
    .map((item) => shapeStreamItem(item, false))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!active.length) return plexItems;
  return active.map((stream) => {
    const match = plexItems.find(
      (item) => item.user.toLowerCase() === stream.user.toLowerCase() && item.title.toLowerCase() === stream.title.toLowerCase(),
    );
    if (!match) return stream;
    return {
      ...stream,
      playback: stream.playback === "playing" || stream.playback === "paused" ? match.playback : stream.playback,
      progressPercent: stream.progressPercent ?? match.progressPercent,
      bitrateMbps: stream.bitrateMbps ?? match.bitrateMbps,
      client: stream.client === "Unknown" ? match.client : stream.client,
    };
  });
}

function userNameFromRow(row: Row): string {
  const user = asRecord(row.user);
  return str(
    row.identity_name ??
      row.identityName ??
      row.displayName ??
      row.friendly_name ??
      user?.identity_name ??
      user?.identityName ??
      user?.displayName ??
      row.username ??
      user?.username ??
      row.user ??
      row.name,
    "Unknown",
  );
}

export function shapeTracearrUsers(
  usersRaw: unknown,
  usersV2: unknown = null,
  history: unknown = null,
  userStats: unknown[] = [],
) {
  const fromHistory = new Map<string, { name: string; plays: number; duration: number }>();
  for (const row of tracearrRecords(history)) {
    const name = userNameFromRow(row);
    if (!name || name === "Unknown") continue;
    const current = fromHistory.get(name) ?? { name, plays: 0, duration: 0 };
    current.plays += 1;
    current.duration += watchSeconds(row);
    fromHistory.set(name, current);
  }
  if (fromHistory.size) {
    return [...fromHistory.values()].sort((a, b) => b.plays - a.plays || b.duration - a.duration).slice(0, 8);
  }

  const statsById = new Map<string, { plays: number; duration: number }>();
  for (const item of userStats) {
    const row = asRecord(item) ?? {};
    const windows = asRecord(row.windows) ?? row;
    const window = asRecord(windows.last_30) ?? asRecord(windows.last30) ?? asRecord(windows.all_time) ?? windows;
    const combined = asRecord(window.combined) ?? window;
    const id = str(row.user_id ?? row.userId ?? row.id);
    if (!id) continue;
    statsById.set(id, {
      plays: num(combined.plays) ?? 0,
      duration: (num(combined.watch_time_ms ?? combined.watchTimeMs) ?? 0) / 1000,
    });
  }

  const listed = [...tracearrRecords(usersV2), ...tracearrRecords(usersRaw)]
    .map((row) => {
      const stats = statsById.get(str(row.id));
      const name = userNameFromRow(row);
      return {
        name,
        plays: stats?.plays ?? num(row.plays ?? row.sessionCount ?? row.session_count ?? row.total_plays ?? row.playCount) ?? 0,
        duration:
          stats?.duration ??
          ((num(row.watch_time_ms ?? row.watchTimeMs) ?? 0) / 1000 || watchSeconds(row)),
      };
    })
    .filter((row) => row.name && row.name !== "Unknown");

  const seen = new Set<string>();
  const unique = listed.filter((row) => {
    const key = row.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.sort((a, b) => b.plays - a.plays || b.duration - a.duration).slice(0, 8);
}

export function shapeTracearrDailyPlays(
  activity: unknown,
  history: unknown,
  statsDaily: unknown = null,
  days = 14,
  now = new Date(),
) {
  const dates = lastNDates(days, now);
  const byDate = new Map(dates.map((date) => [date, { date, movies: 0, tv: 0, total: 0 }]));

  for (const row of tracearrRecords(history)) {
    const date = dayKey(historyStartedAt(row));
    const bucket = byDate.get(date);
    if (!bucket) continue;
    const kind = historyMediaKind(row);
    if (kind === "movies") bucket.movies += 1;
    else if (kind === "tv") bucket.tv += 1;
    bucket.total += 1;
  }

  const activityWrap = asRecord(activity);
  const activityPlays = asArray(activityWrap?.plays ?? activityWrap?.daily ?? unwrapData(activity));
  for (const item of activityPlays) {
    const row = asRecord(item) ?? {};
    const date = dayKey(row.date ?? row.day ?? row.bucket);
    const bucket = byDate.get(date);
    if (!bucket) continue;
    const movies = num(row.movies ?? row.movie);
    const tv = num(row.tv ?? row.shows ?? row.episodes);
    const total = num(row.total ?? row.count ?? row.plays) ?? 0;
    if (movies !== null) bucket.movies = movies;
    if (tv !== null) bucket.tv = tv;
    if (total > bucket.total) bucket.total = total;
    if (bucket.total === 0) bucket.total = bucket.movies + bucket.tv;
  }

  const dailyWrap = asRecord(statsDaily);
  const dailyRows = asArray(dailyWrap?.days ?? dailyWrap?.daily ?? dailyWrap?.data ?? statsDaily);
  for (const item of dailyRows) {
    const row = asRecord(item) ?? {};
    const date = dayKey(row.date ?? row.day);
    const bucket = byDate.get(date);
    if (!bucket) continue;
    const movies = num(row.movies ?? row.movie);
    const tv = num(row.tv ?? row.shows ?? row.episodes);
    const total = num(row.total ?? row.count ?? row.plays ?? row.todayPlays);
    if (movies !== null) bucket.movies = movies;
    if (tv !== null) bucket.tv = tv;
    if (total !== null && total > bucket.total) bucket.total = total;
    if (bucket.total === 0) bucket.total = bucket.movies + bucket.tv;
  }

  return dates.map((date) => {
    const bucket = byDate.get(date)!;
    if (bucket.total === 0) bucket.total = bucket.movies + bucket.tv;
    return bucket;
  });
}

export function shapeTracearrStreamMix(
  activity: unknown,
  history: unknown,
  fallbackStreams: Array<{ playback?: string; status?: string }> = [],
) {
  let directPlay = 0;
  let directStream = 0;
  let transcode = 0;
  for (const row of tracearrRecords(history)) {
    const bucket = mixBucket(row);
    if (bucket === "directPlay") directPlay += 1;
    else if (bucket === "directStream") directStream += 1;
    else if (bucket === "transcode") transcode += 1;
  }
  if (directPlay + directStream + transcode === 0) {
    const wrap = asRecord(activity);
    const quality = asRecord(wrap?.quality) ?? wrap;
    directPlay = num(quality?.directPlay ?? quality?.direct_play ?? quality?.directPlays) ?? 0;
    directStream = num(quality?.directStream ?? quality?.direct_stream ?? quality?.directStreams) ?? 0;
    transcode = num(quality?.transcode ?? quality?.transcodes) ?? 0;
  }
  if (directPlay + directStream + transcode === 0 && fallbackStreams.length) {
    for (const stream of fallbackStreams) {
      const value = str(stream.playback ?? stream.status).toLowerCase();
      if (value.includes("transcode")) transcode += 1;
      else if (value.includes("direct stream") || value.includes("copy")) directStream += 1;
      else if (value.includes("direct")) directPlay += 1;
    }
  }
  return withMixPercents(directPlay, directStream, transcode);
}

export function shapeStreams(
  tracearr: unknown,
  tracearrV2: unknown,
  history: unknown,
  plex: unknown,
  extras: { users?: unknown; usersV2?: unknown; userStats?: unknown[]; history14d?: unknown } = {},
) {
  const v2Rows = tracearrRecords(tracearrV2);
  const v1Rows = tracearrRecords(tracearr);
  const primary = v2Rows.length ? tracearrV2 : tracearr;
  const wrap = asRecord(primary);
  const activeRaw = v2Rows.length ? v2Rows : v1Rows.length ? v1Rows : asArray(wrap?.data ?? wrap?.streams ?? primary);
  const summary = asRecord(wrap?.summary) ?? asRecord(asRecord(tracearr)?.summary);
  let active = activeRaw.map((item) => shapeStreamItem(item, false)).filter((item): item is NonNullable<typeof item> => Boolean(item));
  active = mergePlexLive(active, plex);

  const recent = tracearrRecords(history)
    .map((item) => shapeStreamItem(item, true))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 20);

  const totalFromSummary = num(summary?.total);
  const bitrateText = str(summary?.totalBitrate ?? summary?.total_bitrate);
  const bitrateFromSummary = Number(bitrateText.replace(/[^\d.]/g, ""));
  const totalMbps =
    (Number.isFinite(bitrateFromSummary) && bitrateFromSummary > 0
      ? bitrateFromSummary
      : active.reduce((sum, item) => sum + (item.bitrateMbps ?? 0), 0)) || 0;

  return {
    plex: plex ?? null,
    tracearr: tracearr ?? tracearrV2 ?? null,
    activeCount: totalFromSummary ?? active.length,
    totalMbps: Math.round(totalMbps * 10) / 10,
    active,
    recent,
    users: shapeTracearrUsers(extras.users, extras.usersV2, extras.history14d ?? history, extras.userStats ?? []),
  };
}

function seerrStatus(value: unknown): string {
  const n = num(value);
  if (n === 1) return "pending";
  if (n === 2) return "approved";
  if (n === 3) return "declined";
  if (n === 4) return "available";
  if (n === 5) return "completed";
  return str(value, "unknown");
}

export function shapeSeerrRequests(raw: unknown) {
  const wrap = asRecord(raw);
  const rows = asArray(wrap?.results ?? unwrapData(raw) ?? raw);
  const items = rows
    .map((item) => {
      const row = asRecord(item) ?? {};
      const media = asRecord(row.media) ?? {};
      const requestedBy = asRecord(row.requestedBy) ?? {};
      const createdAt = isoTime(row.createdAt ?? row.requestedAt ?? row.updatedAt);
      return {
        id: str(row.id, ""),
        title: str(media.title ?? media.name ?? row.title ?? row.name, "Untitled"),
        mediaType: str(row.type ?? media.mediaType ?? media.media_type, "movie"),
        requestedBy: str(requestedBy.displayName ?? requestedBy.username ?? requestedBy.email ?? row.requestedBy, "Unknown"),
        status: seerrStatus(row.status ?? media.status),
        requestedAt: createdAt,
        createdAt,
      };
    })
    .slice(0, 20);
  return {
    pending: items.filter((item) => item.status === "pending"),
    recent: items.slice(0, 8),
    counts: {
      pending: items.filter((item) => item.status === "pending").length,
      approved: items.filter((item) => item.status === "approved").length,
      processing: items.filter((item) => item.status === "processing").length,
      available: items.filter((item) => item.status === "available" || item.status === "completed").length,
      movie: items.filter((item) => item.mediaType === "movie").length,
      tv: items.filter((item) => item.mediaType === "tv" || item.mediaType === "show").length,
      total: items.length,
    },
  };
}

function queueRecords(value: unknown): Row[] {
  const row = asRecord(value);
  return asArray(row?.records ?? row?.queue ?? value).map((item) => asRecord(item) ?? {});
}

function libraryRecords(value: unknown): Row[] {
  if (Array.isArray(value)) return value.map((item) => asRecord(item) ?? {});
  const row = asRecord(value);
  return asArray(row?.records ?? row?.data ?? row?.results).map((item) => asRecord(item) ?? {});
}

function plexContainer(raw: unknown): Row | null {
  const wrap = asRecord(raw);
  return asRecord(wrap?.MediaContainer) ?? wrap;
}

function unixToIso(value: unknown): string | null {
  const n = num(value);
  if (n !== null && n > 1_000_000_000) {
    const ms = n > 10_000_000_000 ? n : n * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return isoTime(value);
}

function sabSizeLabel(value: unknown): string {
  const text = str(value);
  if (text) return text;
  const n = num(value);
  return n === null ? "" : String(n);
}

function sabDiskspaceGb(value: unknown): number | null {
  const n = num(value);
  if (n !== null) return round1(n);
  const text = str(value).toLowerCase();
  if (!text) return null;
  const parsed = Number(text.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(parsed)) return null;
  if (/\btb?\b|tib/.test(text)) return round1(parsed * 1024);
  if (/\bmb?\b|mib/.test(text)) return round1(parsed / 1024);
  return round1(parsed);
}

export function shapePlexLibrary(
  sectionsRaw: unknown,
  extras: { episodeCounts?: Record<string, number>; recentlyAdded?: unknown } = {},
) {
  const container = plexContainer(sectionsRaw);
  const dirs = asArray(container?.Directory).map((item) => asRecord(item) ?? {});
  let movies = 0;
  let shows = 0;
  let episodes = 0;
  let music = 0;
  for (const dir of dirs) {
    const type = str(dir.type).toLowerCase();
    const key = str(dir.key ?? dir.uuid);
    const count = num(dir.count) ?? num(dir.size) ?? num(dir.totalSize) ?? 0;
    if (type === "movie") movies += count;
    else if (type === "show") {
      shows += count;
      episodes += extras.episodeCounts?.[key] ?? num(dir.episodeCount) ?? 0;
    } else if (type === "artist" || type === "music") {
      music += count;
    }
  }
  const recentWrap = plexContainer(extras.recentlyAdded);
  const recentlyAdded = asArray(recentWrap?.Metadata ?? recentWrap?.Video ?? extras.recentlyAdded)
    .map((item) => {
      const row = asRecord(item) ?? {};
      const show = str(row.grandparentTitle ?? row.parentTitle);
      const title = str(row.title, "Untitled");
      return {
        title: show && title && show !== title ? `${show} - ${title}` : title,
        type: str(row.type, "movie"),
        addedAt: unixToIso(row.addedAt ?? row.added_at),
      };
    })
    .slice(0, 6);
  return {
    movies,
    shows,
    episodes,
    music,
    totalItems: movies + shows + episodes + music,
    sections: dirs.length,
    recentlyAdded,
  };
}

export function shapeArrLibrary(raw: unknown, kind: "sonarr" | "radarr") {
  const rows = libraryRecords(raw);
  if (kind === "sonarr") {
    const episodeFileCount = rows.reduce((sum, row) => {
      const stats = asRecord(row.statistics) ?? {};
      return sum + (num(stats.episodeFileCount) ?? num(row.episodeFileCount) ?? 0);
    }, 0);
    return {
      seriesCount: rows.length,
      episodeFileCount,
      movieCount: 0,
      sizeOnDiskBytes: rows.reduce((sum, row) => sum + (num(asRecord(row.statistics)?.sizeOnDisk) ?? num(row.sizeOnDisk) ?? 0), 0),
    };
  }
  return {
    seriesCount: 0,
    episodeFileCount: 0,
    movieCount: rows.length,
    sizeOnDiskBytes: rows.reduce((sum, row) => sum + (num(row.sizeOnDisk) ?? num(asRecord(row.movieFile)?.size) ?? 0), 0),
  };
}

export function shapeArrCalendar(raw: unknown, kind: "sonarr" | "radarr") {
  const rows = libraryRecords(raw);
  return rows
    .map((row) => {
      if (kind === "sonarr") {
        const series = asRecord(row.series) ?? {};
        const season = num(row.seasonNumber);
        const episode = num(row.episodeNumber);
        const code =
          season !== null && episode !== null
            ? `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`
            : "";
        return {
          title: str(series.title ?? row.seriesTitle ?? row.title, "Episode"),
          mediaType: "tv",
          date: isoTime(row.airDateUtc ?? row.airDate ?? row.date) ?? str(row.airDate),
          subtitle: [code, str(row.title)].filter(Boolean).join("  "),
        };
      }
      const date = isoTime(row.digitalRelease ?? row.physicalRelease ?? row.inCinemas ?? row.releaseDate);
      const subtitle = str(row.digitalRelease ? "Digital" : row.physicalRelease ? "Physical" : row.inCinemas ? "Cinema" : row.status);
      return {
        title: str(row.title, "Movie"),
        mediaType: "movie",
        date,
        subtitle,
      };
    })
    .filter((item) => item.title)
    .sort((a, b) => str(a.date).localeCompare(str(b.date)))
    .slice(0, 6);
}

export function shapeMediaPipeline(
  live: Record<string, unknown>,
  extras: {
    seerrRequests?: unknown;
    tdarrNodes?: unknown;
    plexLibrary?: unknown;
    tracearrActivity?: unknown;
    tracearrHistory?: unknown;
    tracearrHistory14d?: unknown;
    tracearrUsers?: unknown;
    tracearrUsersV2?: unknown;
    tracearrUserStats?: unknown[];
    tracearrStatsDaily?: unknown;
    tracearrRecent?: unknown;
    sabHistory?: unknown;
    sonarrSeries?: unknown;
    sonarrCalendar?: unknown;
    radarrMovies?: unknown;
    radarrCalendar?: unknown;
    streams?: Array<{ playback?: string; status?: string }>;
  } = {},
) {
  const sab = asRecord(live.sabnzbd);
  const sabQueue = asRecord(sab?.queue) ?? sab;
  const sabHistoryWrap = asRecord(extras.sabHistory);
  const sabHistory = asRecord(sabHistoryWrap?.history) ?? sabHistoryWrap;
  const tdarr = asRecord(live.tdarr);
  const seerr = asRecord(live.seerr);
  const sonarrRecords = queueRecords(live.sonarr);
  const radarrRecords = queueRecords(live.radarr);
  const sabSlots = asArray(sabQueue?.slots);
  const requests = shapeSeerrRequests(extras.seerrRequests);
  const nodesWrap = asRecord(extras.tdarrNodes) ?? extras.tdarrNodes;
  const nodes = Array.isArray(nodesWrap) ? nodesWrap : asArray(asRecord(nodesWrap)?.nodes ?? nodesWrap);
  const workers = nodes.flatMap((item) => {
    const row = asRecord(item) ?? {};
    const workerList = asArray(row.workers ?? row.workerQueue ?? row.workerLimits);
    if (workerList.length) return workerList;
    return [row];
  });
  const fpsValues = workers
    .map((item) => num(asRecord(item)?.fps ?? asRecord(item)?.FPS))
    .filter((value): value is number => value !== null);
  const fps = fpsValues.length ? round1(fpsValues.reduce((sum, value) => sum + value, 0) / fpsValues.length) : num(tdarr?.fps);
  const plex =
    extras.plexLibrary && typeof extras.plexLibrary === "object" && "movies" in (extras.plexLibrary as Row)
      ? extras.plexLibrary
      : shapePlexLibrary(extras.plexLibrary ?? live.plex);
  const sonarrLib = shapeArrLibrary(extras.sonarrSeries, "sonarr");
  const radarrLib = shapeArrLibrary(extras.radarrMovies, "radarr");
  const sonarrUpcoming = shapeArrCalendar(extras.sonarrCalendar, "sonarr");
  const radarrUpcoming = shapeArrCalendar(extras.radarrCalendar, "radarr");
  const upcoming = [...sonarrUpcoming, ...radarrUpcoming]
    .sort((a, b) => str(a.date).localeCompare(str(b.date)))
    .slice(0, 6);
  const history14d = extras.tracearrHistory14d ?? extras.tracearrHistory;
  const dailyPlays = shapeTracearrDailyPlays(extras.tracearrActivity, history14d, extras.tracearrStatsDaily);
  const streamMix = shapeTracearrStreamMix(extras.tracearrActivity, history14d, extras.streams ?? []);
  const users = shapeTracearrUsers(extras.tracearrUsers, extras.tracearrUsersV2, history14d, extras.tracearrUserStats ?? []);
  const diskspace1 = sabDiskspaceGb(
    pick(sabQueue, ["diskspace1", "diskspace1_norm", "diskspace"]) ?? pick(sabHistory, ["diskspace1", "diskspace"]),
  );
  return {
    plex,
    tracearr: {
      dailyPlays,
      playsByDate: dailyPlays,
      streamMix,
      users,
      topUsers: users,
      recent: extras.tracearrRecent ?? [],
    },
    dailyPlays,
    playsByDate: dailyPlays,
    playbackMix: streamMix,
    upcoming,
    sabnzbd: {
      status: str(sabQueue?.status, live.sabnzbd ? "ok" : "unconfigured"),
      speed: str(sabQueue?.speed ?? sabQueue?.kbpersec),
      queueCount: num(sabQueue?.noofslots) ?? sabSlots.length,
      remaining: str(sabQueue?.sizeleft ?? sabQueue?.mbleft),
      paused: Boolean(sabQueue?.paused),
      daySize: sabSizeLabel(pick(sabQueue, ["day_size", "daySize"]) ?? pick(sabHistory, ["day_size", "daySize"])),
      weekSize: sabSizeLabel(pick(sabQueue, ["week_size", "weekSize"]) ?? pick(sabHistory, ["week_size", "weekSize"])),
      monthSize: sabSizeLabel(pick(sabQueue, ["month_size", "monthSize"]) ?? pick(sabHistory, ["month_size", "monthSize"])),
      totalSize: sabSizeLabel(pick(sabQueue, ["total_size", "totalSize"]) ?? pick(sabHistory, ["total_size", "totalSize"])),
      diskspace1,
      diskspaceGb: diskspace1,
      downloads: sabSlots.slice(0, 8).map((item) => {
        const row = asRecord(item) ?? {};
        return {
          title: str(row.filename ?? row.name, "Download"),
          status: str(row.status, "Downloading"),
          size: str(row.size ?? row.mb),
          timeleft: str(row.timeleft),
          percentage: round1(num(row.percentage)),
        };
      }),
    },
    tdarr: {
      status: tdarr ? "ok" : "unconfigured",
      queue: num(tdarr?.queue ?? tdarr?.totalQueued ?? asRecord(tdarr?.table)?.queue) ?? 0,
      transcoding: num(tdarr?.transcodes ?? (Array.isArray(tdarr?.workers) ? tdarr?.workers.length : tdarr?.workers)) ?? workers.length,
      workers: workers.length || num(tdarr?.workers) || 0,
      fps,
    },
    seerr: {
      pending: num(seerr?.pending) ?? requests.counts.pending,
      approved: num(seerr?.approved) ?? requests.counts.approved,
      processing: num(seerr?.processing) ?? requests.counts.processing,
      available: num(seerr?.available) ?? requests.counts.available,
      total: num(seerr?.total) ?? requests.counts.total,
      movie: num(seerr?.movie ?? seerr?.movies) ?? requests.counts.movie,
      tv: num(seerr?.tv ?? seerr?.shows) ?? requests.counts.tv,
      requests: requests.recent,
      pendingRequests: requests.pending,
    },
    sonarr: {
      queueCount: num(asRecord(live.sonarr)?.totalRecords) ?? sonarrRecords.length,
      seriesCount: sonarrLib.seriesCount,
      episodeFileCount: sonarrLib.episodeFileCount,
      sizeOnDiskBytes: sonarrLib.sizeOnDiskBytes,
      upcoming: sonarrUpcoming,
      items: sonarrRecords.slice(0, 12).map((row) => ({
        title: str(row.title ?? asRecord(row.series)?.title, "Episode"),
        status: str(row.status ?? row.trackedDownloadStatus),
      })),
    },
    radarr: {
      queueCount: num(asRecord(live.radarr)?.totalRecords) ?? radarrRecords.length,
      movieCount: radarrLib.movieCount,
      sizeOnDiskBytes: radarrLib.sizeOnDiskBytes,
      upcoming: radarrUpcoming,
      items: radarrRecords.slice(0, 12).map((row) => ({
        title: str(row.title ?? asRecord(row.movie)?.title, "Movie"),
        status: str(row.status ?? row.trackedDownloadStatus),
      })),
    },
  };
}

function smartTemp(row: Row): number | null {
  return num(pick(lowerRow(row), ["temp_c", "temperature_celsius", "temperature", "temp", "airflow_temperature_cel"]));
}

function smartHealth(row: Row): string {
  const value = pick(lowerRow(row), ["health_ok", "health", "passed", "smart_ok", "exit_status", "status"]);
  if (value === true || value === 1 || value === "1") return "ok";
  if (value === false || value === 0 || value === "0") return "failed";
  return str(value, "unknown");
}

function smartErrors(row: Row): number {
  const health = smartHealth(row).toLowerCase();
  let count = 0;
  if (health && !["ok", "passed", "true", "0", "healthy", "unknown"].includes(health)) count += 1;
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
    raidRows.find((row) => /md0/i.test(str(pick(lowerRow(row), ["device", "disk", "name"])))) ??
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
  const usedPercent = round1(num(mdDisk?.usedPercent) ?? (used !== null && total ? (used / total) * 100 : null));
  const temps = smartRows
    .map((row) => ({
      device: str(pick(lowerRow(row), ["device", "disk", "name", "serial"]), "disk"),
      host: str(row.host),
      celsius: roundInt(smartTemp(row)),
    }))
    .filter((row) => row.celsius !== null);
  const smartErrorCount = smartRows.reduce((sum, row) => sum + smartErrors(row), 0);
  const raidState = str(
    pick(lowerRow(md0), ["activity_state", "state", "raid_state", "array_state", "status"]),
    md0 ? "unknown" : "unconfigured",
  );
  const alerts: Array<{ level: string; message: string }> = [];
  if (md0 && !/clean|active|idle|ok/i.test(raidState)) {
    alerts.push({ level: "warning", message: `RAID state ${raidState}` });
  }
  if (smartErrorCount > 0) alerts.push({ level: "critical", message: `${smartErrorCount} SMART errors` });
  if ((usedPercent ?? 0) >= 90) alerts.push({ level: "warning", message: "Storage above 90 percent" });
  return {
    device: str(pick(lowerRow(md0), ["device", "disk", "name"]) ?? mdDisk?.device ?? mdDisk?.path, "md0"),
    usedBytes: used,
    totalBytes: total,
    usedTb: used !== null ? round1(used / 1e12) : null,
    totalTb: total !== null ? round1(total / 1e12) : null,
    usedPercent,
    raidState,
    raidLevel: str(pick(lowerRow(md0), ["level", "raid_level"]), "raid5"),
    activeDisks: num(pick(lowerRow(md0), ["active", "active_disks", "working", "working_disks", "raid_disks"])),
    failedDisks: num(pick(lowerRow(md0), ["failed", "failed_disks"])) ?? 0,
    smartErrorCount,
    temps,
    alerts,
    disks: disks.map((row) => ({
      host: str(row.host),
      path: str(row.path),
      device: str(pick(lowerRow(row), ["device", "disk", "name"])),
      usedPercent: round1(num(row.usedPercent)),
      used: num(row.used),
      total: num(row.total),
    })),
    smart: smartRows.map((row) => ({
      host: str(row.host),
      device: str(pick(lowerRow(row), ["device", "disk", "name", "serial"])),
      tempC: roundInt(smartTemp(row)),
      errors: smartErrors(row),
      health: smartHealth(row),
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

export function dockerNetTotals(stats: unknown): { rx: number | null; tx: number | null } {
  const networks = asRecord(asRecord(stats)?.networks);
  if (!networks) return { rx: null, tx: null };
  let rx = 0;
  let tx = 0;
  let seen = false;
  for (const value of Object.values(networks)) {
    const row = asRecord(value);
    if (!row) continue;
    const recv = num(row.rx_bytes ?? row.rxBytes);
    const sent = num(row.tx_bytes ?? row.txBytes);
    if (recv !== null) {
      rx += recv;
      seen = true;
    }
    if (sent !== null) {
      tx += sent;
      seen = true;
    }
  }
  return seen ? { rx, tx } : { rx: null, tx: null };
}

export function dockerBlkTotals(stats: unknown): { read: number | null; write: number | null } {
  const rows = asArray(asRecord(asRecord(stats)?.blkio_stats)?.io_service_bytes_recursive);
  if (!rows.length) return { read: null, write: null };
  let read = 0;
  let write = 0;
  for (const item of rows) {
    const row = asRecord(item);
    const op = str(row?.op).toLowerCase();
    const value = num(row?.value) ?? 0;
    if (op === "read") read += value;
    if (op === "write") write += value;
  }
  return { read, write };
}

function groupedRows(rows: Row[], keyFn: (row: Row) => string): Map<string, Row[]> {
  const map = new Map<string, Row[]>();
  for (const row of rows) {
    const key = keyFn(row);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return map;
}

function latestRate(rows: Row[], keys: string[]): number | null {
  const pair = lastPair(rows);
  if (!pair) return null;
  return round1(deltaPerSecond(pair[0], pair[1], keys));
}

function containerAttentionRank(item: Record<string, unknown>): number {
  const healthy = Boolean(item.healthy);
  const state = str(item.state).toLowerCase();
  const cpu = num(item.cpuPct) ?? num(item.cpuPercent) ?? 0;
  const mem = num(item.memPct) ?? num(item.memPercent) ?? 0;
  if (!healthy || state !== "running") return 0;
  if (cpu >= 40 || mem >= 70) return 1;
  return 2;
}

export function sortContainersForDisplay(items: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return [...items].sort((a, b) => {
    const rank = containerAttentionRank(a) - containerAttentionRank(b);
    if (rank !== 0) return rank;
    const cpu = (num(b.cpuPct) ?? num(b.cpuPercent) ?? 0) - (num(a.cpuPct) ?? num(a.cpuPercent) ?? 0);
    if (cpu !== 0) return cpu;
    return (num(b.memPct) ?? num(b.memPercent) ?? 0) - (num(a.memPct) ?? num(a.memPercent) ?? 0);
  });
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
    const net = dockerNetTotals(stats);
    const blk = dockerBlkTotals(stats);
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
      host: str(row.host, "odin"),
      health: healthy ? "healthy" : /unhealthy/i.test(status) ? "unhealthy" : state,
      cpuPercent: dockerCpuPercent(stats),
      cpuPct: dockerCpuPercent(stats),
      memBytes: mem.bytes,
      memUsedBytes: mem.bytes,
      memLimitBytes: num(asRecord(asRecord(stats)?.memory_stats)?.limit),
      memPercent: mem.percent,
      memPct: mem.percent,
      netRxBytes: net.rx,
      netTxBytes: net.tx,
      blockReadBytes: blk.read,
      blockWriteBytes: blk.write,
      netRxBps: null as number | null,
      netTxBps: null as number | null,
      blockReadBps: null as number | null,
      blockWriteBps: null as number | null,
      uptimeSeconds: parseUptimeSeconds(status, row.Created),
      uptime: parseUptimeSeconds(status, row.Created),
    };
  });
  return {
    total: items.length,
    running: items.filter((c) => c.state === "running").length,
    healthy: items.filter((c) => c.healthy).length,
    items,
  };
}

function containerKey(row: Row): string {
  return str(row.container_name ?? row.name ?? row.container ?? row.container_id).replace(/^\//, "").toLowerCase();
}

export function joinContainerTelemetry(
  summary: { total: number; running: number; healthy: number; items: Array<Record<string, unknown>> },
  measurements: Record<string, Row[]>,
) {
  const cpuGroups = groupedRows(measurements.docker_container_cpu ?? [], containerKey);
  const memGroups = groupedRows(measurements.docker_container_mem ?? [], containerKey);
  const netGroups = groupedRows(measurements.docker_container_net ?? [], containerKey);
  const blkGroups = groupedRows(measurements.docker_container_blkio ?? [], containerKey);
  const latestOf = (groups: Map<string, Row[]>, key: string) => latestRows(groups.get(key) ?? [], () => key)[0] ?? null;

  const items = summary.items.map((item) => {
    const names = [str(item.name), ...asArray(item.names).map((n) => str(n))].map((n) => n.replace(/^\//, "").toLowerCase());
    const matchName = names.find((name) => cpuGroups.has(name) || memGroups.has(name) || netGroups.has(name) || blkGroups.has(name));
    const key = matchName ?? names[0] ?? "";
    const cpuRow = latestOf(cpuGroups, key);
    const memRow = latestOf(memGroups, key);
    const netRows = netGroups.get(key) ?? [];
    const blkRows = blkGroups.get(key) ?? [];
    const netRow = latestRows(netRows, () => key)[0] ?? null;
    const blkRow = latestRows(blkRows, () => key)[0] ?? null;
    const cpuPct = round1(num(cpuRow?.usage_percent) ?? num(cpuRow?.cpuPct) ?? num(item.cpuPercent));
    const memUsed = num(memRow?.usage) ?? num(memRow?.memUsedBytes) ?? num(item.memUsedBytes);
    const memLimit = num(memRow?.limit) ?? num(memRow?.memLimitBytes) ?? num(item.memLimitBytes);
    const memPct = round1(num(memRow?.usage_percent) ?? (memUsed !== null && memLimit ? (memUsed / memLimit) * 100 : num(item.memPercent)));
    const healthText = str(cpuRow?.container_status ?? memRow?.container_status ?? item.health ?? item.status);
    const healthy = Boolean(item.healthy) || (/healthy/i.test(healthText) && str(item.state) === "running");
    return {
      ...item,
      host: str(cpuRow?.host ?? memRow?.host ?? item.host, "odin"),
      health: healthy ? "healthy" : str(item.health, str(item.state, "unknown")),
      healthy,
      cpuPct,
      cpuPercent: cpuPct,
      memUsedBytes: memUsed,
      memBytes: memUsed,
      memLimitBytes: memLimit,
      memPct,
      memPercent: memPct,
      netRxBytes: num(netRow?.rx_bytes ?? netRow?.netRxBytes) ?? num(item.netRxBytes),
      netTxBytes: num(netRow?.tx_bytes ?? netRow?.netTxBytes) ?? num(item.netTxBytes),
      blockReadBytes: num(blkRow?.io_service_bytes_recursive_read ?? blkRow?.read_bytes ?? blkRow?.blockReadBytes) ?? num(item.blockReadBytes),
      blockWriteBytes: num(blkRow?.io_service_bytes_recursive_write ?? blkRow?.write_bytes ?? blkRow?.blockWriteBytes) ?? num(item.blockWriteBytes),
      netRxBps: latestRate(netRows, ["rx_bytes", "netRxBytes", "bytes_recv"]) ?? num(item.netRxBps),
      netTxBps: latestRate(netRows, ["tx_bytes", "netTxBytes", "bytes_sent"]) ?? num(item.netTxBps),
      blockReadBps: latestRate(blkRows, ["io_service_bytes_recursive_read", "read_bytes", "blockReadBytes"]) ?? num(item.blockReadBps),
      blockWriteBps: latestRate(blkRows, ["io_service_bytes_recursive_write", "write_bytes", "blockWriteBytes"]) ?? num(item.blockWriteBps),
      uptime: num(item.uptimeSeconds),
    };
  });

  const sorted = sortContainersForDisplay(items as Array<Record<string, unknown>>);
  return { ...summary, items: sorted, healthy: sorted.filter((c) => Boolean(c.healthy)).length };
}

export function shapeLanClients(rows: Row[]) {
  const grouped = new Map<string, Row[]>();
  for (const raw of rows) {
    const row = lowerRow(raw) ?? raw;
    const key = str(pick(row, ["mac", "mac_address", "ip", "address", "hostname", "name", "device"]) ?? JSON.stringify(row));
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }
  const clients = [...grouped.values()].map((samples) => {
    const latest = latestRows(samples, () => "one")[0] ?? samples[0]!;
    const pair = lastPair(samples);
    const rx = num(pick(latest, ["bytes_recv", "rx_bytes", "rxBytes", "bytesRecv"])) ?? 0;
    const tx = num(pick(latest, ["bytes_sent", "tx_bytes", "txBytes", "bytesSent"])) ?? 0;
    const rxBps =
      num(pick(latest, ["rx_bps", "rxBps", "rx_rate"])) ??
      (pair ? deltaPerSecond(pair[0], pair[1], ["bytes_recv", "rx_bytes", "rxBytes", "bytesRecv"]) : null);
    const txBps =
      num(pick(latest, ["tx_bps", "txBps", "tx_rate"])) ??
      (pair ? deltaPerSecond(pair[0], pair[1], ["bytes_sent", "tx_bytes", "txBytes", "bytesSent"]) : null);
    const hostname = str(pick(latest, ["hostname", "name", "device", "host"]), "client");
    return {
      hostname,
      device: str(pick(latest, ["device", "hostname", "name"]), hostname),
      ip: str(pick(latest, ["ip", "address"])),
      mac: str(pick(latest, ["mac", "mac_address"])),
      group: str(pick(latest, ["group", "network", "vlan"])),
      band: str(pick(latest, ["band", "radio", "ssid"])),
      rxBytes: rx,
      txBytes: tx,
      rxBps: round1(rxBps),
      txBps: round1(txBps),
      bytes: rx + tx,
    };
  });
  clients.sort((a, b) => {
    const aRate = (a.rxBps ?? 0) + (a.txBps ?? 0);
    const bRate = (b.rxBps ?? 0) + (b.txBps ?? 0);
    if (bRate !== aRate) return bRate - aRate;
    return b.bytes - a.bytes || a.hostname.localeCompare(b.hostname);
  });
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

function wanIsReporting(wan: Record<string, unknown> | null | undefined): boolean {
  if (!wan) return false;
  return Boolean(str(wan.ip) || str(wan.publicIp) || num(wan.rxBps) !== null || asArray(wan.rxHistory).length);
}

function sortPreferredHosts<T extends { host: string }>(hosts: T[]): T[] {
  return [...hosts].sort((a, b) => {
    const ai = PREFERRED_HOSTS.indexOf(a.host);
    const bi = PREFERRED_HOSTS.indexOf(b.host);
    if (ai === -1 && bi === -1) return a.host.localeCompare(b.host);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}

export function ensureValhalHost(
  hosts: Array<Record<string, unknown>>,
  extras: {
    wan?: Record<string, unknown> | null;
    lanClientCount?: number;
    uptimeSeconds?: number | null;
  } = {},
): Array<Record<string, unknown>> {
  const wan = extras.wan ?? null;
  const reporting = wanIsReporting(wan) || extras.uptimeSeconds != null;
  const existing = hosts.find((host) => str(host.host) === "valhal");
  const rxHistory = asArray(wan?.rxHistory);
  const txHistory = asArray(wan?.txHistory);
  const network = {
    interface: "wan",
    rxBps: num(wan?.rxBps),
    txBps: num(wan?.txBps),
    rxTotalBytes: num(wan?.rxBytes),
    txTotalBytes: num(wan?.txBytes),
    retransPct: null,
    tcpActive: null,
    tcpPassive: null,
    tcpFails: null,
    rxHistory,
    txHistory,
  };
  if (!existing) {
    if (!reporting) return sortPreferredHosts(hosts as Array<{ host: string }>) as Array<Record<string, unknown>>;
    hosts = [
      ...hosts,
      {
        host: "valhal",
        online: true,
        cpuPercent: null,
        memPercent: null,
        uptimeSeconds: extras.uptimeSeconds ?? null,
        load1: null,
        tempC: null,
        coreCount: null,
        cpuHistory: [],
        memHistory: [],
        diskPercent: null,
        diskUsedBytes: null,
        diskTotalBytes: null,
        diskPath: "",
        rxHistory,
        txHistory,
        lanClientCount: extras.lanClientCount ?? 0,
        cpu: null,
        mem: null,
        system: extras.uptimeSeconds != null ? { uptime: extras.uptimeSeconds } : null,
        network,
        diskIo: null,
      },
    ];
    return sortPreferredHosts(hosts as Array<{ host: string }>) as Array<Record<string, unknown>>;
  }
  if (reporting) existing.online = true;
  if (existing.uptimeSeconds == null && extras.uptimeSeconds != null) existing.uptimeSeconds = extras.uptimeSeconds;
  existing.lanClientCount = extras.lanClientCount ?? existing.lanClientCount ?? 0;
  const currentNet = asRecord(existing.network) ?? {};
  if (num(currentNet.rxBps) === null && num(wan?.rxBps) !== null) {
    existing.network = { ...currentNet, ...network };
    existing.rxHistory = rxHistory.length ? rxHistory : existing.rxHistory;
    existing.txHistory = txHistory.length ? txHistory : existing.txHistory;
  } else if (!asArray(existing.rxHistory).length && rxHistory.length) {
    existing.rxHistory = rxHistory;
    existing.txHistory = txHistory;
    existing.network = { ...currentNet, rxHistory, txHistory, rxBps: currentNet.rxBps ?? wan?.rxBps, txBps: currentNet.txBps ?? wan?.txBps };
  }
  return sortPreferredHosts(hosts as Array<{ host: string }>) as Array<Record<string, unknown>>;
}
