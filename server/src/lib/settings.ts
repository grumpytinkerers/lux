import { SOURCE_CATALOG, sourceById, type SourceDef } from "./catalog.js";
import { kvGet, kvSet } from "./db.js";
import { hashToken, randomToken } from "./crypto.js";

export type StoredSource = {
  enabled: boolean;
  baseUrl: string;
  pollIntervalSeconds: number;
  db?: string;
  secrets: Record<string, string>;
  extras: Record<string, string>;
};

export const DEFAULT_LOGO_TEXT = "LUX";
export const MAX_LOGO_TEXT_LENGTH = 32;

export type StoredSettings = {
  cacheTtlSeconds: number;
  influxWindow: string;
  logoText: string;
  apiTokenHash: string | null;
  sources: Record<string, StoredSource>;
};

export function normalizeLogoText(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_LOGO_TEXT;
  const trimmed = value.trim().slice(0, MAX_LOGO_TEXT_LENGTH).trim();
  return trimmed || DEFAULT_LOGO_TEXT;
}

export type PublicSource = {
  id: string;
  name: string;
  group: SourceDef["group"];
  enabled: boolean;
  baseUrl: string;
  pollIntervalSeconds: number;
  db?: string;
  fields: Array<{
    key: string;
    label: string;
    kind: string;
    value: string;
    has_secret: boolean;
  }>;
};

const SETTINGS_KEY = "settings";
const MASK = "********";

function envTtl(): number | null {
  const raw = process.env.CACHE_TTL_SECONDS;
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 5 ? Math.floor(n) : null;
}

export function defaultSettings(): StoredSettings {
  const sources: Record<string, StoredSource> = {};
  for (const def of SOURCE_CATALOG) {
    sources[def.id] = {
      enabled: def.defaultEnabled,
      baseUrl: def.defaultUrl,
      pollIntervalSeconds: def.defaultPollSeconds,
      db: def.extra?.db,
      secrets: {},
      extras: {},
    };
  }
  return {
    cacheTtlSeconds: envTtl() ?? 30,
    influxWindow: "15 minutes",
    logoText: DEFAULT_LOGO_TEXT,
    apiTokenHash: null,
    sources,
  };
}

function mergeStored(raw: Partial<StoredSettings> | null): StoredSettings {
  const base = defaultSettings();
  if (!raw) return base;
  const ttl = Number(raw.cacheTtlSeconds);
  if (Number.isFinite(ttl) && ttl >= 5) base.cacheTtlSeconds = Math.floor(ttl);
  if (typeof raw.influxWindow === "string" && raw.influxWindow.trim()) {
    base.influxWindow = raw.influxWindow.trim();
  }
  if (raw.logoText !== undefined) base.logoText = normalizeLogoText(raw.logoText);
  if (typeof raw.apiTokenHash === "string" && raw.apiTokenHash) base.apiTokenHash = raw.apiTokenHash;
  if (raw.apiTokenHash === null) base.apiTokenHash = null;
  for (const def of SOURCE_CATALOG) {
    const incoming = raw.sources?.[def.id];
    if (!incoming) continue;
    const current = base.sources[def.id]!;
    if (typeof incoming.enabled === "boolean") current.enabled = incoming.enabled;
    if (typeof incoming.baseUrl === "string" && incoming.baseUrl.trim()) current.baseUrl = incoming.baseUrl.trim();
    if (def.id === "sleipnir" && current.baseUrl === "http://sleipnir:8080") current.baseUrl = def.defaultUrl;
    const poll = Number(incoming.pollIntervalSeconds);
    if (Number.isFinite(poll) && poll >= 5) current.pollIntervalSeconds = Math.floor(poll);
    if (typeof incoming.db === "string" && incoming.db.trim()) current.db = incoming.db.trim();
    if (incoming.secrets && typeof incoming.secrets === "object") {
      current.secrets = { ...current.secrets, ...incoming.secrets };
    }
    if (incoming.extras && typeof incoming.extras === "object") {
      current.extras = { ...current.extras, ...incoming.extras };
    }
  }
  return base;
}

export function loadSettings(): StoredSettings {
  const raw = kvGet(SETTINGS_KEY);
  if (!raw) {
    const defaults = defaultSettings();
    kvSet(SETTINGS_KEY, JSON.stringify(defaults));
    return defaults;
  }
  try {
    return mergeStored(JSON.parse(raw) as Partial<StoredSettings>);
  } catch {
    const defaults = defaultSettings();
    kvSet(SETTINGS_KEY, JSON.stringify(defaults));
    return defaults;
  }
}

export function saveSettings(settings: StoredSettings): void {
  kvSet(SETTINGS_KEY, JSON.stringify(settings));
}

export function publicSettings(): {
  cacheTtlSeconds: number;
  influxWindow: string;
  logoText: string;
  apiTokenSet: boolean;
  sources: PublicSource[];
} {
  const stored = loadSettings();
  return {
    cacheTtlSeconds: stored.cacheTtlSeconds,
    influxWindow: stored.influxWindow,
    logoText: stored.logoText,
    apiTokenSet: Boolean(stored.apiTokenHash),
    sources: SOURCE_CATALOG.map((def) => publicSource(def, stored.sources[def.id]!)),
  };
}

function publicSource(def: SourceDef, stored: StoredSource): PublicSource {
  return {
    id: def.id,
    name: def.name,
    group: def.group,
    enabled: stored.enabled,
    baseUrl: stored.baseUrl,
    pollIntervalSeconds: stored.pollIntervalSeconds,
    db: stored.db,
    fields: def.fields.map((field) => {
      const secret = field.kind === "secret";
      const storedValue = secret ? stored.secrets[field.key] : stored.extras[field.key];
      const has = Boolean(storedValue);
      return {
        key: field.key,
        label: field.label,
        kind: field.kind,
        value: secret ? (has ? MASK : "") : storedValue ?? "",
        has_secret: secret ? has : false,
      };
    }),
  };
}

export function updateGlobalSettings(input: {
  cacheTtlSeconds?: number;
  influxWindow?: string;
  logoText?: string;
}): StoredSettings {
  const stored = loadSettings();
  if (input.cacheTtlSeconds !== undefined) {
    const ttl = Number(input.cacheTtlSeconds);
    if (!Number.isFinite(ttl) || ttl < 5 || ttl > 3600) {
      throw new Error("cacheTtlSeconds must be between 5 and 3600");
    }
    stored.cacheTtlSeconds = Math.floor(ttl);
  }
  if (input.influxWindow !== undefined) {
    const window = String(input.influxWindow).trim();
    if (!/^\d+\s+(second|seconds|minute|minutes|hour|hours)$/i.test(window)) {
      throw new Error("influxWindow must look like '15 minutes'");
    }
    stored.influxWindow = window;
  }
  if (input.logoText !== undefined) {
    stored.logoText = normalizeLogoText(input.logoText);
  }
  saveSettings(stored);
  return stored;
}

export function updateSource(id: string, input: Record<string, unknown>): StoredSource {
  const def = sourceById(id);
  if (!def) throw new Error("unknown source");
  const stored = loadSettings();
  const current = stored.sources[id]!;
  if (typeof input.enabled === "boolean") current.enabled = input.enabled;
  if (typeof input.baseUrl === "string" && input.baseUrl.trim()) current.baseUrl = input.baseUrl.trim();
  if (input.pollIntervalSeconds !== undefined) {
    const poll = Number(input.pollIntervalSeconds);
    if (!Number.isFinite(poll) || poll < 5 || poll > 3600) {
      throw new Error("pollIntervalSeconds must be between 5 and 3600");
    }
    current.pollIntervalSeconds = Math.floor(poll);
  }
  if (typeof input.db === "string" && input.db.trim()) current.db = input.db.trim();
  const fields = (input.fields && typeof input.fields === "object" ? input.fields : input) as Record<string, unknown>;
  for (const field of def.fields) {
    if (!(field.key in fields) && !(field.key in input)) continue;
    const value = fields[field.key] ?? input[field.key];
    if (typeof value !== "string") continue;
    if (field.kind === "secret") {
      if (value === "" || value === MASK) continue;
      current.secrets[field.key] = value;
    } else {
      current.extras[field.key] = value;
    }
  }
  stored.sources[id] = current;
  saveSettings(stored);
  return current;
}

export function setApiToken(token: string | null): void {
  const stored = loadSettings();
  stored.apiTokenHash = token ? hashToken(token) : null;
  saveSettings(stored);
}

export function generateApiToken(): string {
  const token = randomToken(24);
  setApiToken(token);
  return token;
}

export function apiTokenConfigured(): boolean {
  return Boolean(loadSettings().apiTokenHash);
}

export function apiTokenMatches(token: string): boolean {
  const hash = loadSettings().apiTokenHash;
  if (!hash) return false;
  return hashToken(token) === hash;
}

export function sourceConfigured(id: string): boolean {
  const stored = loadSettings().sources[id];
  if (!stored || !stored.enabled) return false;
  if (!stored.baseUrl) return false;
  const def = sourceById(id);
  if (!def) return false;
  for (const field of def.fields) {
    if (field.kind === "secret" && field.label.includes("optional")) continue;
    if (field.kind === "secret" && !stored.secrets[field.key]) return false;
  }
  return true;
}
