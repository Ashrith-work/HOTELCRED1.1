// 24-hour source-data cache so live tests don't fluctuate the score.
// File-backed for local/demo mode; Supabase can be layered on top later
// without changing callers.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';

const CACHE_DIR = join(process.cwd(), '.cache');
export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry<T> {
  storedAt: number;
  value: T;
}

function fileFor(key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return join(CACHE_DIR, `${safe}.json`);
}

export function cacheGet<T>(key: string, ttlMs: number = DEFAULT_TTL_MS): T | null {
  try {
    const file = fileFor(key);
    if (!existsSync(file)) return null;
    const entry: CacheEntry<T> = JSON.parse(readFileSync(file, 'utf8'));
    if (Date.now() - entry.storedAt > ttlMs) return null;
    return entry.value;
  } catch {
    return null;
  }
}

export function cacheSet<T>(key: string, value: T): void {
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    const entry: CacheEntry<T> = { storedAt: Date.now(), value };
    writeFileSync(fileFor(key), JSON.stringify(entry), 'utf8');
  } catch {
    // Cache failures must never break a scoring run.
  }
}

/** Hotels are de-duplicated by place_id; cache keys follow the same rule. */
export function hotelCacheKey(source: string, placeIdOrId: string): string {
  return `${source}__${placeIdOrId}`;
}
