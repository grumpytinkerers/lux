import { collectSnapshot, type Snapshot } from "./collect.js";
import { loadSettings } from "./settings.js";

let snapshot: Snapshot | null = null;
let collectedAt = 0;
let inflight: Promise<Snapshot> | null = null;
let timer: NodeJS.Timeout | null = null;

export function getCachedSnapshot(): Snapshot | null {
  return snapshot;
}

export async function refreshSnapshot(force = false): Promise<Snapshot> {
  const ttlMs = loadSettings().cacheTtlSeconds * 1000;
  if (!force && snapshot && Date.now() - collectedAt < ttlMs) return snapshot;
  if (inflight) return inflight;
  inflight = collectSnapshot()
    .then((next) => {
      snapshot = next;
      collectedAt = Date.now();
      return next;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function startPoller(): void {
  stopPoller();
  const tick = () => {
    refreshSnapshot(true).catch((err) => {
      console.error("lux poller", err instanceof Error ? err.message : err);
    });
  };
  tick();
  timer = setInterval(tick, Math.max(5, loadSettings().cacheTtlSeconds) * 1000);
  timer.unref?.();
}

export function stopPoller(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function resetCache(): void {
  snapshot = null;
  collectedAt = 0;
  inflight = null;
}

export async function readSlice(key: "dashboard" | "network" | "media" | "containers" | "hosts"): Promise<unknown> {
  const snap = await refreshSnapshot(false);
  return snap[key];
}
