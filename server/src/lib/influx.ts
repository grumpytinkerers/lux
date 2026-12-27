import { httpRequest, joinUrl } from "./http.js";
import { loadSettings } from "./settings.js";

const TIME_FILTER_RE =
  /\bwhere\b[\s\S]*\btime\b\s*(?:>=|>)\s*(?:now\s*\(\s*\)\s*-\s*interval\s+'[^']+'|'\d{4}-\d{2}-\d{2}[^']*')/i;

export function assertTimeFilter(sql: string): void {
  if (!TIME_FILTER_RE.test(sql)) {
    throw new Error("InfluxDB query missing required time filter");
  }
}

export function influxQueryUrl(baseUrl: string, db: string, sql: string): string {
  assertTimeFilter(sql);
  const url = new URL(joinUrl(baseUrl, "/api/v3/query_sql"));
  url.searchParams.set("db", db);
  url.searchParams.set("format", "json");
  url.searchParams.set("q", sql);
  return url.toString();
}

export function influxSql(measurement: string, window: string, extraWhere = "", limit = 200): string {
  const ident = measurement.replace(/[^A-Za-z0-9_]/g, "");
  if (!ident) throw new Error("invalid measurement");
  const win = window.replace(/'/g, "");
  const extra = extraWhere ? ` AND ${extraWhere}` : "";
  const sql = `SELECT * FROM ${ident} WHERE time > now() - interval '${win}'${extra} ORDER BY time DESC LIMIT ${limit}`;
  assertTimeFilter(sql);
  return sql;
}

export function normalizeInfluxRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) {
      return obj.data.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
    }
    if (Array.isArray(obj.results)) {
      const rows: Record<string, unknown>[] = [];
      for (const result of obj.results) {
        if (!result || typeof result !== "object") continue;
        const series = (result as { series?: unknown }).series;
        if (!Array.isArray(series)) continue;
        for (const item of series) {
          if (!item || typeof item !== "object") continue;
          const columns = (item as { columns?: string[] }).columns ?? [];
          const values = (item as { values?: unknown[][] }).values ?? [];
          for (const value of values) {
            const row: Record<string, unknown> = {};
            columns.forEach((col, i) => {
              row[col] = value[i];
            });
            rows.push(row);
          }
        }
      }
      return rows;
    }
  }
  return [];
}

export async function queryInflux(measurement: string, extraWhere = "", limit = 200): Promise<Record<string, unknown>[]> {
  const settings = loadSettings();
  const source = settings.sources.influxdb;
  if (!source?.enabled || !source.baseUrl) {
    throw new Error("influxdb unconfigured");
  }
  const token = source.secrets.token;
  if (!token) throw new Error("influxdb token missing");
  const db = source.db || "metrics";
  const sql = influxSql(measurement, settings.influxWindow, extraWhere, limit);
  const url = influxQueryUrl(source.baseUrl, db, sql);
  const res = await httpRequest(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    timeoutMs: 8000,
  });
  if (!res.ok) {
    throw new Error(`influxdb http ${res.status}`);
  }
  return normalizeInfluxRows(res.json ?? tryParseJsonLines(res.text));
}

function tryParseJsonLines(text: string): unknown {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  try {
    return lines.map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

export const HOST_MEASUREMENTS = ["cpu", "mem", "system", "disk", "diskio", "net", "netstat", "sensors", "mdstat", "smart"] as const;
export const NETWORK_MEASUREMENTS = ["router_wan", "lan_clients", "gluetun_publicip", "gluetun_vpn", "adguard_raw"] as const;
export const CONTAINER_MEASUREMENTS = [
  "docker_container_cpu",
  "docker_container_mem",
  "docker_container_net",
  "docker_container_blkio",
] as const;
export const RAW_MEASUREMENTS = ["xyops_raw"] as const;

export const MEASUREMENT_LIMITS: Record<string, number> = {
  cpu: 800,
  mem: 200,
  system: 200,
  disk: 300,
  diskio: 400,
  net: 400,
  netstat: 200,
  sensors: 200,
  mdstat: 100,
  smart: 200,
  router_wan: 200,
  lan_clients: 600,
  docker_container_cpu: 400,
  docker_container_mem: 400,
  docker_container_net: 400,
  docker_container_blkio: 400,
};
