// Version B — TripAdvisor via screenshot-VISION rather than DOM scraping:
// TA's DOM is aggressively obfuscated, but its rating block is visually
// stable, so reading the rendered page is the more robust path. CAPTCHA
// interception applies here too (TA shows press-and-hold challenges).

import type { Browser } from 'playwright';
import type { HotelRef } from '@/types';
import type { ReviewPlatformStats } from '@/types/pillars';
import type { CollectContext } from '../types';
import { extractTripAdvisorStats } from '../vision/tripadvisor';
import { gotoWithCaptchaGuard } from './browser';

export async function collectTripAdvisorStats(
  browser: Browser,
  hotel: HotelRef,
  ctx: CollectContext
): Promise<
  | { ok: true; stats: ReviewPlatformStats }
  | { ok: false; checked: boolean; error: string }
> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
  try {
    const target =
      hotel.tripadvisorUrl ??
      `https://www.tripadvisor.com/Search?q=${encodeURIComponent([hotel.name, hotel.city].filter(Boolean).join(' '))}`;

    if (!(await gotoWithCaptchaGuard(page, target, 'reviews', ctx))) {
      return { ok: false, checked: false, error: 'blocked before TripAdvisor page' };
    }
    await page.waitForTimeout(3000);

    // If we landed on search results, click the first hotel result.
    if (!hotel.tripadvisorUrl) {
      try {
        // TODO(human-verify): TA search-result selector.
        await page.locator('a[href*="Hotel_Review"]').first().click({ timeout: 8000 });
        await page.waitForTimeout(3000);
        if (!(await gotoWithCaptchaGuard(page, page.url(), 'reviews', ctx))) {
          return { ok: false, checked: false, error: 'blocked after opening TA result' };
        }
      } catch {
        // No hotel result found: TA was CHECKED and the hotel wasn't there —
        // that is a real observation, distinct from being blocked.
        ctx.log('TripAdvisor: no Hotel_Review result found for this hotel');
        return { ok: false, checked: true, error: 'hotel not found on TripAdvisor' };
      }
    }

    const shot = (await page.screenshot({ type: 'png' })).toString('base64');
    const read = await extractTripAdvisorStats(shot, hotel.name);
    if (!read.ok) {
      // Vision refused (wrong hotel / unreadable) — treat as not-checked to be safe.
      return { ok: false, checked: false, error: read.error };
    }
    ctx.log(`TripAdvisor (vision read): ${read.stats.rating}★ / ${read.stats.reviewCount} reviews`);
    return { ok: true, stats: read.stats };
  } catch (err) {
    return { ok: false, checked: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    try {
      await page.close();
    } catch {
      // already closed
    }
  }
}
