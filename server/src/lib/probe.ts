import { sourceById } from "./catalog.js";
import { httpRequest, joinUrl } from "./http.js";
import { influxQueryUrl } from "./influx.js";
import { loadSettings, type StoredSource } from "./settings.js";

export type ProbeResult = {
  ok: boolean;
  status: "ok" | "unconfigured" | "unreachable" | "error" | "disabled";
  httpStatus?: number;
  message: string;
};

function basicAuth(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`;
}

export function sourceHeaders(id: string, stored: StoredSource): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  switch (id) {
    case "influxdb":
      if (stored.secrets.token) headers.Authorization = `Bearer ${stored.secrets.token}`;
      break;
    case "seerr":
    case "sonarr":
    case "radarr":
      if (stored.secrets.apiKey) headers["X-Api-Key"] = stored.secrets.apiKey;
      break;
    case "tracearr":
    case "homeassistant":
      if (stored.secrets.token) headers.Authorization = `Bearer ${stored.secrets.token}`;
      break;
    case "immich":
      if (stored.secrets.apiKey) headers["x-api-key"] = stored.secrets.apiKey;
      break;
    case "gluetun":
    case "xyops":
    case "tdarr":
    case "maintainerr":
      if (stored.secrets.apiKey) headers["X-API-Key"] = stored.secrets.apiKey;
      break;
    case "sleipnir":
      if (stored.secrets.apiKey) {
        headers["X-API-Key"] = stored.secrets.apiKey;
        headers.Authorization = `Bearer ${stored.secrets.apiKey}`;
      }
      break;
    case "adguard":
      if (stored.extras.username && stored.secrets.password) {
        headers.Authorization = basicAuth(stored.extras.username, stored.secrets.password);
      }
      break;
    default:
      break;
  }
  return headers;
}

function probePath(id: string, stored: StoredSource): string {
  switch (id) {
    case "influxdb":
      return "__influx__";
    case "docker":
      return "/_ping";
    case "seerr":
      return "/api/v1/status";
    case "sonarr":
    case "radarr":
      return "/api/v3/system/status";
    case "sabnzbd": {
      const key = stored.secrets.apiKey ? `&apikey=${encodeURIComponent(stored.secrets.apiKey)}` : "";
      return `/api?mode=version&output=json${key}`;
    }
    case "tdarr":
      return "/api/v2/status";
    case "plex": {
      const token = stored.secrets.token ? `?X-Plex-Token=${encodeURIComponent(stored.secrets.token)}` : "";
      return `/identity${token}`;
    }
    case "tautulli": {
      const key = stored.secrets.apiKey ? encodeURIComponent(stored.secrets.apiKey) : "";
      return `/api/v2?apikey=${key}&cmd=status`;
    }
    case "tracearr":
      return "/api/v1/public/streams";
    case "immich":
      return "/api/server/ping";
    case "maintainerr":
      return "/api/health";
    case "gluetun":
      return "/v1/vpn/status";
    case "glance":
      return "/";
    case "adguard":
      return "/control/status";
    case "xyops":
      return "/api/app/get_active_alerts/v1";
    case "sleipnir":
      return "/api/speedtest/latest";
    case "homeassistant":
      return "/api/";
    default:
      return "/";
  }
}

export async function testSource(id: string): Promise<ProbeResult> {
  const def = sourceById(id);
  if (!def) return { ok: false, status: "error", message: "unknown source" };
  const stored = loadSettings().sources[id];
  if (!stored) return { ok: false, status: "unconfigured", message: "missing settings" };
  if (!stored.enabled) return { ok: false, status: "disabled", message: "source disabled" };
  if (!stored.baseUrl) return { ok: false, status: "unconfigured", message: "base URL missing" };

  const path = probePath(id, stored);
  const url =
    path === "__influx__"
      ? influxQueryUrl(stored.baseUrl, stored.db || "metrics", "SELECT 1 AS ok WHERE time > now() - interval '1 minutes'")
      : joinUrl(stored.baseUrl, path);
  try {
    const res = await httpRequest(url, {
      headers: sourceHeaders(id, stored),
      timeoutMs: 5000,
    });
    if (res.ok || (id === "docker" && res.status === 200) || (id === "glance" && res.status < 500)) {
      return { ok: true, status: "ok", httpStatus: res.status, message: "connection ok" };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, status: "error", httpStatus: res.status, message: "authentication failed" };
    }
    return { ok: false, status: "error", httpStatus: res.status, message: `http ${res.status}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unreachable";
    return { ok: false, status: "unreachable", message };
  }
}
