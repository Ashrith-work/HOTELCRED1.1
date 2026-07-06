// Small fetch helper: timeout + JSON + never-throw envelope.
// Adapters translate { ok:false } into "source failed" attributions,
// never into fabricated data.

export interface HttpResult<T> {
  ok: boolean;
  status?: number;
  data?: T;
  error?: string;
}

export async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<HttpResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status} ${res.statusText}` };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}
