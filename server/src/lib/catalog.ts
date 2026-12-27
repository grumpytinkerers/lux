export type FieldKind = "text" | "secret" | "number";

export type SourceField = {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
};

export type SourceDef = {
  id: string;
  name: string;
  group: "metrics" | "infra" | "media" | "network" | "home";
  defaultUrl: string;
  defaultEnabled: boolean;
  defaultPollSeconds: number;
  fields: SourceField[];
  extra?: Record<string, string>;
};

const tokenField = (label = "API token"): SourceField => ({
  key: "token",
  label,
  kind: "secret",
});

const apiKeyField = (label = "API key"): SourceField => ({
  key: "apiKey",
  label,
  kind: "secret",
});

export const SOURCE_CATALOG: SourceDef[] = [
  {
    id: "influxdb",
    name: "InfluxDB 3 Core",
    group: "metrics",
    defaultUrl: "http://influxdb:8181",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [tokenField("Bearer token")],
    extra: { db: "metrics" },
  },
  {
    id: "docker",
    name: "Docker Socket Proxy",
    group: "infra",
    defaultUrl: "http://docker-socket-proxy:2375",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [],
  },
  {
    id: "seerr",
    name: "Seerr",
    group: "media",
    defaultUrl: "http://seerr:5055",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField()],
  },
  {
    id: "sonarr",
    name: "Sonarr",
    group: "media",
    defaultUrl: "http://sonarr:8989",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField()],
  },
  {
    id: "radarr",
    name: "Radarr",
    group: "media",
    defaultUrl: "http://radarr:7878",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField()],
  },
  {
    id: "sabnzbd",
    name: "SABnzbd",
    group: "media",
    defaultUrl: "http://sabnzbd:8080",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [apiKeyField()],
  },
  {
    id: "tdarr",
    name: "Tdarr",
    group: "media",
    defaultUrl: "http://tdarr:8265",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField("API key (optional)")],
  },
  {
    id: "plex",
    name: "Plex",
    group: "media",
    defaultUrl: "http://plex:32400",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [tokenField("Plex token")],
  },
  {
    id: "tautulli",
    name: "Tautulli",
    group: "media",
    defaultUrl: "http://tautulli:8181",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [apiKeyField()],
  },
  {
    id: "tracearr",
    name: "Tracearr",
    group: "media",
    defaultUrl: "http://tracearr:3000",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [tokenField()],
  },
  {
    id: "immich",
    name: "Immich",
    group: "media",
    defaultUrl: "http://immich_server:2283",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField()],
  },
  {
    id: "maintainerr",
    name: "Maintainerr",
    group: "media",
    defaultUrl: "http://maintainerr:6246",
    defaultEnabled: true,
    defaultPollSeconds: 120,
    fields: [apiKeyField("API key (optional)")],
  },
  {
    id: "gluetun",
    name: "Gluetun",
    group: "network",
    defaultUrl: "http://gluetun:8000",
    defaultEnabled: true,
    defaultPollSeconds: 30,
    fields: [apiKeyField()],
  },
  {
    id: "glance",
    name: "Glance",
    group: "infra",
    defaultUrl: "http://glance:8080",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [],
  },
  {
    id: "adguard",
    name: "AdGuard Home",
    group: "network",
    defaultUrl: "http://adguard:80",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [
      { key: "username", label: "Username", kind: "text" },
      { key: "password", label: "Password", kind: "secret" },
    ],
  },
  {
    id: "xyops",
    name: "xyOps",
    group: "infra",
    defaultUrl: "http://xyops:5522",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField()],
  },
  {
    id: "sleipnir",
    name: "Sleipnir",
    group: "infra",
    defaultUrl: "https://speed.valhal.uk",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [apiKeyField("API key (optional)")],
  },
  {
    id: "homeassistant",
    name: "Home Assistant",
    group: "home",
    defaultUrl: "http://homeassistant:8123",
    defaultEnabled: true,
    defaultPollSeconds: 60,
    fields: [tokenField("Long-lived token")],
  },
];

export const SOURCE_IDS = SOURCE_CATALOG.map((s) => s.id);

export function sourceById(id: string): SourceDef | undefined {
  return SOURCE_CATALOG.find((s) => s.id === id);
}

export const DEFAULT_URLS: Record<string, string> = Object.fromEntries(
  SOURCE_CATALOG.map((s) => [s.id, s.defaultUrl]),
);
