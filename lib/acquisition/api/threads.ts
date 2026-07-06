// Threads pillar (both versions use the same API path): Reddit search +
// optional web search (SerpAPI or Brave, key-gated). Sentiment comes from a
// keyword-free heuristic ONLY when no LLM key is present; with
// ANTHROPIC_API_KEY the observation extractor (Stage 3) classifies sentiment
// as a structured observation. Empty results are reported honestly.

import { cacheGet, cacheSet, hotelCacheKey } from '@/lib/cache';
import type { HotelRef } from '@/types';
import type { SourceAttribution, ThreadMention, ThreadsSignal } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { fetchJson } from './http';
import { classifyMentionSentiments } from '../vision/sentiment';

interface RedditSearchResponse {
  data?: {
    children?: {
      data?: {
        title?: string;
        selftext?: string;
        permalink?: string;
        subreddit?: string;
        num_comments?: number;
      };
    }[];
  };
}

async function searchReddit(query: string): Promise<
  { ok: true; mentions: ThreadMention[] } | { ok: false; error: string }
> {
  const cacheKey = hotelCacheKey('reddit-search', query);
  const cached = cacheGet<ThreadMention[]>(cacheKey);
  if (cached) return { ok: true, mentions: cached };

  // Public JSON endpoint (no OAuth needed for light read-only use).
  // TODO(human): switch to OAuth (REDDIT_CLIENT_ID/REDDIT_CLIENT_SECRET) for
  // production rate limits.
  const res = await fetchJson<RedditSearchResponse>(
    `https://www.reddit.com/search.json?q=${encodeURIComponent(`"${query}"`)}&limit=10&sort=relevance`,
    { headers: { 'User-Agent': 'HotelCred/1.0 (credibility research)' } }
  );
  if (!res.ok) return { ok: false, error: res.error ?? 'reddit search failed' };

  const mentions: ThreadMention[] = (res.data?.data?.children ?? [])
    .map((c) => c.data)
    .filter((d): d is NonNullable<typeof d> => !!d?.permalink)
    // require the hotel name to actually appear — reddit search is fuzzy
    .filter((d) => `${d.title} ${d.selftext}`.toLowerCase().includes(query.toLowerCase()))
    .map((d) => ({
      source: 'reddit' as const,
      url: `https://www.reddit.com${d.permalink}`,
      // Sentiment left neutral here — classified downstream by the structured
      // observation extractor when an LLM key exists. Never guessed from keywords.
      sentiment: 'neutral' as const,
      snippet: (d.title ?? '').slice(0, 200),
    }));

  cacheSet(cacheKey, mentions);
  return { ok: true, mentions };
}

async function searchWeb(query: string): Promise<
  { ok: true; mentions: ThreadMention[] } | { ok: false; error: string }
> {
  const braveKey = process.env.BRAVE_SEARCH_API_KEY;
  const serpKey = process.env.SERPAPI_KEY;
  if (!braveKey && !serpKey) {
    return { ok: false, error: 'no web-search key (BRAVE_SEARCH_API_KEY or SERPAPI_KEY)' };
  }

  const cacheKey = hotelCacheKey('web-search', query);
  const cached = cacheGet<ThreadMention[]>(cacheKey);
  if (cached) return { ok: true, mentions: cached };

  let mentions: ThreadMention[] = [];
  if (braveKey) {
    const res = await fetchJson<{ web?: { results?: { url: string; title: string; description?: string }[] } }>(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(`${query} review blog`)}&count=10`,
      { headers: { 'X-Subscription-Token': braveKey, Accept: 'application/json' } }
    );
    if (!res.ok) return { ok: false, error: res.error ?? 'brave search failed' };
    mentions = (res.data?.web?.results ?? []).map((r) => ({
      source: 'blog' as const,
      url: r.url,
      sentiment: 'neutral' as const,
      snippet: `${r.title} — ${r.description ?? ''}`.slice(0, 200),
    }));
  } else if (serpKey) {
    const res = await fetchJson<{ organic_results?: { link: string; title: string; snippet?: string }[] }>(
      `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(`${query} review blog`)}&api_key=${serpKey}`
    );
    if (!res.ok) return { ok: false, error: res.error ?? 'serpapi search failed' };
    mentions = (res.data?.organic_results ?? []).slice(0, 10).map((r) => ({
      source: 'blog' as const,
      url: r.link,
      sentiment: 'neutral' as const,
      snippet: `${r.title} — ${r.snippet ?? ''}`.slice(0, 200),
    }));
  }

  // Exclude the hotel's own domain and OTA listings — "independent" mentions only.
  mentions = mentions.filter(
    (m) =>
      !/booking\.com|makemytrip|agoda|tripadvisor|expedia|goibibo|instagram\.com|facebook\.com/i.test(m.url)
  );

  cacheSet(cacheKey, mentions);
  return { ok: true, mentions };
}

export const threadsApiSource: PillarDataSource<ThreadsSignal> = {
  pillar: 'threads',
  version: 'api',
  label: 'Independent mentions — Reddit + web search',

  async collect(hotel: HotelRef, ctx: CollectContext): Promise<ThreadsSignal | null> {
    const sources: SourceAttribution[] = [];
    const mentions: ThreadMention[] = [];

    const reddit = await searchReddit(hotel.name);
    if (reddit.ok) {
      mentions.push(...reddit.mentions);
      sources.push({ source: 'reddit-search', ok: true });
      ctx.log(`Reddit: ${reddit.mentions.length} candidate mention(s)`);
    } else {
      sources.push({ source: 'reddit-search', ok: false, error: reddit.error });
      ctx.log(`Reddit search failed: ${reddit.error}`);
    }

    const web = await searchWeb(hotel.name);
    if (web.ok) {
      mentions.push(...web.mentions);
      sources.push({ source: 'web-search', ok: true });
      ctx.log(`Web search: ${web.mentions.length} candidate mention(s)`);
    } else {
      sources.push({ source: 'web-search', ok: false, error: web.error });
      ctx.log(`Web search skipped/failed: ${web.error}`);
    }

    // If EVERY source failed, the pillar was not assessed. If sources ran and
    // found nothing, that IS the (common, honest) result: empty mentions.
    if (!sources.some((s) => s.ok)) return null;

    // Exclude the hotel's own website from "independent" mentions.
    const own = hotel.websiteUrl ? new URL(hotel.websiteUrl).hostname.replace(/^www\./, '') : null;
    let independent = own ? mentions.filter((m) => !m.url.includes(own)) : mentions;

    // Structured sentiment observation (LLM labels; stays neutral without a key).
    independent = await classifyMentionSentiments(hotel.name, independent);

    return {
      pillar: 'threads',
      version: 'api',
      collectedAt: new Date().toISOString(),
      sources,
      data: { mentions: independent },
    };
  },
};
