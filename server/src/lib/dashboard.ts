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
  const hourlyQueries = seriesNumbers(stats.dns_queries ?? stats.hourlyQueries);
  const hourlyBlocked = seriesNumbers(stats.blocked_filtering ?? stats.hourlyBlocked);
  const hourly = hourlyQueries.map((count, index) => ({
    hour: index,
    queries: count,
    blocked: hourlyBlocked[index] ?? 0,
  }));
  return {
    queries,
    blocked,
    allowed,
    blockPercent,
    blockRatePct: blockPercent,
    avgProcessingMs: round1((num(stats.avg_processing_time) ?? 0) * 1000),
    hourlyQueries,
    hourlyBlocked,
    hourly,
    topBlocked,
    topQueried,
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
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const row of rows) {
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
  if (kbps > 1000) return round1(kbps / 1000);
  return round1(kbps);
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
    status: str(row.state ?? row.status ?? row.playbackState ?? asRecord(row.playback)?.type ?? row.transcode_decision, recent ? "stopped" : "playing"),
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

function shapePlexUsers(usersRaw: unknown, statsRaw: unknown) {
  const usersWrap = asRecord(asRecord(usersRaw)?.response) ?? asRecord(usersRaw);
  const users = asArray(usersWrap?.data ?? unwrapData(usersRaw) ?? usersRaw)
    .map((item) => {
      const row = asRecord(item) ?? {};
      return {
        name: str(row.friendly_name ?? row.username ?? row.user ?? row.name, "Unknown"),
        plays: num(row.plays ?? row.total_plays ?? row.playCount) ?? 0,
        duration: num(row.duration ?? row.total_duration) ?? 0,
      };
    })
    .filter((row) => row.name && row.name !== "Unknown")
    .sort((a, b) => b.plays - a.plays || b.duration - a.duration)
    .slice(0, 8);

  const statsWrap = asRecord(asRecord(statsRaw)?.response) ?? asRecord(statsRaw);
  const statsData = asRecord(statsWrap?.data) ?? statsWrap;
  const topUsers = asArray(statsData?.top_users ?? asRecord(statsData?.stat_id === "top_users" ? statsData : null)?.rows);
  if (users.length === 0 && topUsers.length) {
    return topUsers
      .map((item) => {
        const row = asRecord(item) ?? {};
        return {
          name: str(row.user ?? row.friendly_name ?? row.name, "Unknown"),
          plays: num(row.total_plays ?? row.plays) ?? 0,
          duration: num(row.total_duration ?? row.duration) ?? 0,
        };
      })
      .slice(0, 8);
  }
  return users;
}

export function shapeStreams(
  tracearr: unknown,
  tracearrV2: unknown,
  history: unknown,
  tautulli: unknown,
  plex: unknown,
  extras: { users?: unknown; homeStats?: unknown } = {},
) {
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
    users: shapePlexUsers(extras.users, extras.homeStats),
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
      return {
        id: str(row.id, ""),
        title: str(media.title ?? media.name ?? row.title ?? row.name, "Untitled"),
        mediaType: str(row.type ?? media.mediaType ?? media.media_type, "movie"),
        requestedBy: str(requestedBy.displayName ?? requestedBy.username ?? requestedBy.email ?? row.requestedBy, "Unknown"),
        status: seerrStatus(row.status ?? media.status),
        requestedAt: isoTime(row.createdAt ?? row.requestedAt ?? row.updatedAt),
      };
    })
    .slice(0, 20);
  return {
    pending: items.filter((item) => item.status === "pending"),
    recent: items,
    counts: {
      pending: items.filter((item) => item.status === "pending").length,
      approved: items.filter((item) => item.status === "approved").length,
      available: items.filter((item) => item.status === "available" || item.status === "completed").length,
      total: items.length,
    },
  };
}

function queueRecords(value: unknown): Row[] {
  const row = asRecord(value);
  return asArray(row?.records ?? row?.queue ?? value).map((item) => asRecord(item) ?? {});
}

export function shapeMediaPipeline(live: Record<string, unknown>, extras: { seerrRequests?: unknown; tdarrNodes?: unknown } = {}) {
  const sab = asRecord(live.sabnzbd);
  const sabQueue = asRecord(sab?.queue) ?? sab;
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
  return {
    sabnzbd: {
      status: str(sabQueue?.status, live.sabnzbd ? "ok" : "unconfigured"),
      speed: str(sabQueue?.speed ?? sabQueue?.kbpersec),
      queueCount: num(sabQueue?.noofslots) ?? sabSlots.length,
      remaining: str(sabQueue?.sizeleft ?? sabQueue?.mbleft),
      paused: Boolean(sabQueue?.paused),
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
      processing: num(seerr?.processing) ?? 0,
      available: num(seerr?.available) ?? requests.counts.available,
      total: num(seerr?.total) ?? requests.counts.total,
      requests: requests.recent,
      pendingRequests: requests.pending,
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
  const usedPercent = round1(num(mdDisk?.usedPercent) ?? (used !== null && total ? (used / total) * 100 : null));
  const temps = smartRows
    .map((row) => ({
      device: str(row.device ?? row.serial, "disk"),
      host: str(row.host),
      celsius: roundInt(smartTemp(row)),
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
    usedTb: used !== null ? round1(used / 1e12) : null,
    totalTb: total !== null ? round1(total / 1e12) : null,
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
      usedPercent: round1(num(row.usedPercent)),
      used: num(row.used),
      total: num(row.total),
    })),
    smart: smartRows.map((row) => ({
      host: str(row.host),
      device: str(row.device ?? row.serial),
      tempC: roundInt(smartTemp(row)),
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
      host: str(row.host, "odin"),
      health: healthy ? "healthy" : /unhealthy/i.test(status) ? "unhealthy" : state,
      cpuPercent: dockerCpuPercent(stats),
      cpuPct: dockerCpuPercent(stats),
      memBytes: mem.bytes,
      memUsedBytes: mem.bytes,
      memLimitBytes: num(asRecord(asRecord(stats)?.memory_stats)?.limit),
      memPercent: mem.percent,
      memPct: mem.percent,
      netRxBytes: null as number | null,
      netTxBytes: null as number | null,
      blockReadBytes: null as number | null,
      blockWriteBytes: null as number | null,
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
  const cpu = latestRows(measurements.docker_container_cpu ?? [], containerKey);
  const mem = latestRows(measurements.docker_container_mem ?? [], containerKey);
  const net = latestRows(measurements.docker_container_net ?? [], containerKey);
  const blk = latestRows(measurements.docker_container_blkio ?? [], containerKey);
  const byName = (rows: Row[]) => {
    const map = new Map<string, Row>();
    for (const row of rows) map.set(containerKey(row), row);
    return map;
  };
  const cpuMap = byName(cpu);
  const memMap = byName(mem);
  const netMap = byName(net);
  const blkMap = byName(blk);

  const items = summary.items.map((item) => {
    const names = [str(item.name), ...asArray(item.names).map((n) => str(n))].map((n) => n.replace(/^\//, "").toLowerCase());
    const match = names.map((name) => cpuMap.get(name) ?? memMap.get(name) ?? netMap.get(name) ?? blkMap.get(name)).find(Boolean);
    const key = match ? containerKey(match) : names[0] ?? "";
    const cpuRow = cpuMap.get(key);
    const memRow = memMap.get(key);
    const netRow = netMap.get(key);
    const blkRow = blkMap.get(key);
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
      uptime: num(item.uptimeSeconds),
    };
  });

  return { ...summary, items: items as Array<Record<string, unknown>>, healthy: items.filter((c) => c.healthy).length };
}

export function shapeLanClients(rows: Row[]) {
  const grouped = new Map<string, Row[]>();
  for (const row of rows) {
    const key = str(row.mac ?? row.ip ?? row.hostname ?? row.device ?? JSON.stringify(row));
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
    const hostname = str(latest.hostname ?? latest.device ?? latest.name ?? latest.host, "client");
    return {
      hostname,
      device: str(latest.device ?? hostname, hostname),
      ip: str(latest.ip ?? latest.address),
      mac: str(latest.mac),
      group: str(latest.group ?? latest.network ?? latest.vlan),
      band: str(latest.band ?? latest.radio ?? latest.ssid),
      rxBytes: rx,
      txBytes: tx,
      rxBps: round1(rxBps),
      txBps: round1(txBps),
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
