export type FetchLike = typeof fetch;

let fetchImpl: FetchLike = fetch;

export function setFetch(impl: FetchLike): void {
  fetchImpl = impl;
}

export function resetFetch(): void {
  fetchImpl = fetch;
}

export function getFetch(): FetchLike {
  return fetchImpl;
}

export async function httpRequest(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<{ ok: boolean; status: number; json: unknown; text: string }> {
  const timeoutMs = init.timeoutMs ?? 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { timeoutMs: _ignored, ...rest } = init;
    const res = await fetchImpl(url, { ...rest, signal: controller.signal });
    const text = await res.text();
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

export function joinUrl(base: string, path: string): string {
  const trimmed = base.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${trimmed}${suffix}`;
}
