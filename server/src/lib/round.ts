const COORD_KEYS = new Set(["lat", "lon", "lng", "latitude", "longitude", "geolat", "geolon"]);
const TEMP_KEYS = new Set(["tempc", "tempcelsius", "celsius", "temp", "temperature", "temp_c", "temp_input"]);
const LOAD_KEYS = new Set(["load1", "load5", "load15"]);
const ONE_DECIMAL_RE =
  /(percent|pct|mbps|kbps|gbps|ms$|jitter|loss|retrans|fps|tb$|gb$|usedtb|totaltb|processing|diskspace)/i;
const INTEGER_KEYS = new Set([
  "queries",
  "blocked",
  "allowed",
  "count",
  "plays",
  "pending",
  "approved",
  "available",
  "processing",
  "total",
  "movies",
  "shows",
  "episodes",
  "music",
  "totalitems",
  "movie",
  "tv",
  "seriescount",
  "episodefilecount",
  "moviecount",
  "directplay",
  "directstream",
  "transcode",
  "workers",
  "queue",
  "queuecount",
  "transcoding",
  "running",
  "healthy",
  "activecount",
  "faileddisks",
  "smarterrorcount",
  "errors",
  "cachettlseconds",
  "uptime",
  "uptimeseconds",
  "seconds",
  "bytes",
  "rxbytes",
  "txbytes",
  "usedbytes",
  "totalbytes",
  "freebytes",
  "used",
  "availablebytes",
  "cachedbytes",
  "membytes",
  "memusedbytes",
  "memlimitbytes",
  "netrxbytes",
  "nettxbytes",
  "blockreadbytes",
  "blockwritebytes",
  "readtotalbytes",
  "writetotalbytes",
  "rxtotalbytes",
  "txtotalbytes",
  "corecount",
  "ncpus",
  "tcpactive",
  "tcppassive",
  "tcpfails",
  "duration",
  "id",
]);

export function round1(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return value ?? null;
  return Math.round(value * 10) / 10;
}

export function round2(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return value ?? null;
  return Math.round(value * 100) / 100;
}

export function roundInt(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return value ?? null;
  return Math.round(value);
}

export function roundCoord(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return value ?? null;
  return Math.round(value * 10000) / 10000;
}

function keyName(key: string): string {
  return key.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
}

export function roundByKey(key: string, value: number): number {
  const name = keyName(key);
  if (COORD_KEYS.has(name)) return roundCoord(value) as number;
  if (TEMP_KEYS.has(name) || name.endsWith("tempc") || name.endsWith("celsius")) return roundInt(value) as number;
  if (LOAD_KEYS.has(name)) return round2(value) as number;
  if (INTEGER_KEYS.has(name) || name.endsWith("bytes") || name.endsWith("count") || name.endsWith("seconds")) {
    return Number.isInteger(value) ? value : (roundInt(value) as number);
  }
  if (ONE_DECIMAL_RE.test(key) || ONE_DECIMAL_RE.test(name) || name.endsWith("bps") || name === "value") {
    return round1(value) as number;
  }
  if (Number.isInteger(value)) return value;
  return round2(value) as number;
}

export function sanitizeNumbers<T>(input: T, key = ""): T {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return input;
    return roundByKey(key, input) as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeNumbers(item, key)) as T;
  }
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [childKey, child] of Object.entries(input as Record<string, unknown>)) {
      out[childKey] = sanitizeNumbers(child, childKey);
    }
    return out as T;
  }
  return input;
}

export function hasExcessPrecision(value: unknown, key = ""): boolean {
  if (typeof value === "number" && Number.isFinite(value)) {
    const rounded = roundByKey(key, value);
    return rounded !== value && Math.abs(rounded - value) > 1e-9;
  }
  if (Array.isArray(value)) return value.some((item) => hasExcessPrecision(item, key));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(([childKey, child]) => hasExcessPrecision(child, childKey));
  }
  return false;
}
