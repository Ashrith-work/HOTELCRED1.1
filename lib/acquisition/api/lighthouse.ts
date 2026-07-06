// Lighthouse via the PageSpeed Insights API (official, no headless Chrome
// needed server-side). Works keyless at low volume; PAGESPEED_API_KEY raises
// quota. Cached 24h per URL.

import { cacheGet, cacheSet, hotelCacheKey } from '@/lib/cache';
import { fetchJson } from './http';

export interface LighthouseResult {
  seo: number;
  bestPractices: number;
  accessibility: number;
  performance?: number; // used only for the page-speed FLAG
}

interface PsiResponse {
  lighthouseResult?: {
    categories?: {
      seo?: { score?: number };
      'best-practices'?: { score?: number };
      accessibility?: { score?: number };
      performance?: { score?: number };
    };
  };
}

export async function runLighthouse(url: string): Promise<
  { ok: true; result: LighthouseResult } | { ok: false; error: string }
> {
  const cacheKey = hotelCacheKey('psi', url);
  const cached = cacheGet<LighthouseResult>(cacheKey);
  if (cached) return { ok: true, result: cached };

  const key = process.env.PAGESPEED_API_KEY;
  const endpoint =
    `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}` +
    `&category=SEO&category=BEST_PRACTICES&category=ACCESSIBILITY&category=PERFORMANCE&strategy=MOBILE` +
    (key ? `&key=${key}` : '');

  const res = await fetchJson<PsiResponse>(endpoint, {}, 60000);
  if (!res.ok || !res.data?.lighthouseResult?.categories) {
    return { ok: false, error: res.error ?? 'PSI returned no lighthouse categories' };
  }

  const cats = res.data.lighthouseResult.categories;
  const pct = (s?: { score?: number }) =>
    typeof s?.score === 'number' ? Math.round(s.score * 100) : null;

  const seo = pct(cats.seo);
  const bestPractices = pct(cats['best-practices']);
  const accessibility = pct(cats.accessibility);
  if (seo === null || bestPractices === null || accessibility === null) {
    return { ok: false, error: 'PSI response missing category scores' };
  }

  const result: LighthouseResult = {
    seo,
    bestPractices,
    accessibility,
    performance: pct(cats.performance) ?? undefined,
  };
  cacheSet(cacheKey, result);
  return { ok: true, result };
}
