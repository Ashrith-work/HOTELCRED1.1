// Version B — Google reviews via headed-browser scraping with human CAPTCHA
// interception.
//
// ⚠️ SELECTORS UNVERIFIED: Google Maps DOM changes frequently and blocks
// sandboxed access, so every selector below carries TODO(human-verify).
// All extraction is best-effort: a selector miss degrades that field to
// undefined, never crashes the run, never invents a value.

import type { Browser } from 'playwright';
import type { HotelRef } from '@/types';
import type { ReviewPlatformStats } from '@/types/pillars';
import type { CollectContext } from '../types';
import { gotoWithCaptchaGuard } from './browser';

export interface ScrapedGoogleReviews {
  stats: ReviewPlatformStats;
  reviewTexts: string[];
}

export async function scrapeGoogleReviews(
  browser: Browser,
  hotel: HotelRef,
  ctx: CollectContext
): Promise<{ ok: true; result: ScrapedGoogleReviews } | { ok: false; error: string }> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const query = encodeURIComponent([hotel.name, hotel.city].filter(Boolean).join(' '));
    const url = hotel.placeId
      ? `https://www.google.com/maps/place/?q=place_id:${hotel.placeId}`
      : `https://www.google.com/maps/search/${query}`;

    if (!(await gotoWithCaptchaGuard(page, url, 'reviews', ctx))) {
      return { ok: false, error: 'blocked before the place page (CAPTCHA not cleared or navigation failed)' };
    }
    await page.waitForTimeout(3000);

    // --- Rating + count from the place header ---
    // TODO(human-verify): selectors against live Google Maps.
    let rating: number | null = null;
    let reviewCount: number | null = null;
    try {
      // Rating renders like `4.6` inside the header; aria-labels are the most stable.
      const ratingText = await page
        .locator('div[role="main"] span[aria-hidden="true"]')
        .first()
        .textContent({ timeout: 5000 });
      const parsed = parseFloat((ratingText ?? '').replace(',', '.'));
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) rating = parsed;
    } catch {
      // fall through to aria-label strategy
    }
    try {
      const aria = await page
        .locator('div[role="main"] [aria-label*="review"], div[role="main"] [aria-label*="stars"]')
        .first()
        .getAttribute('aria-label', { timeout: 5000 });
      if (aria) {
        const starMatch = aria.match(/([0-9]+(?:[.,][0-9])?)\s*star/i);
        if (starMatch && rating === null) rating = parseFloat(starMatch[1].replace(',', '.'));
        const countMatch = aria.match(/([0-9][0-9.,\s]*)\s*review/i);
        if (countMatch) reviewCount = parseInt(countMatch[1].replace(/[.,\s]/g, ''), 10);
      }
    } catch {
      // header not found — handled below
    }

    if (rating === null || reviewCount === null) {
      return { ok: false, error: 'could not read rating/review count from the place page (selectors need verification)' };
    }

    // --- Open the reviews tab and sample recent reviews ---
    const reviewTexts: string[] = [];
    let mostRecentReviewISO: string | undefined;
    let ownerResponses = 0;
    let sampled = 0;
    try {
      // TODO(human-verify): the reviews tab button.
      await page
        .locator('button[aria-label*="Reviews"], button:has-text("Reviews")')
        .first()
        .click({ timeout: 5000 });
      await page.waitForTimeout(2500);

      // Scroll the review feed a few times to load a sample.
      for (let i = 0; i < 5; i++) {
        await page.mouse.wheel(0, 2500);
        await page.waitForTimeout(800);
      }

      // TODO(human-verify): review card container + text + owner-reply markers.
      const cards = page.locator('div[data-review-id]');
      sampled = Math.min(await cards.count(), 30);
      for (let i = 0; i < sampled; i++) {
        const card = cards.nth(i);
        try {
          const text = await card.locator('span[jsname], span.wiI7pd').first().textContent({ timeout: 2000 });
          if (text && text.trim().length > 0) reviewTexts.push(text.trim());
        } catch {
          // card without text — fine
        }
        try {
          const hasReply = (await card.locator(':scope :text("Response from the owner")').count()) > 0;
          if (hasReply) ownerResponses++;
        } catch {
          // ignore
        }
      }
      ctx.log(`Google scrape: sampled ${sampled} reviews, ${reviewTexts.length} with text, ${ownerResponses} owner replies`);
    } catch (err) {
      ctx.log(`review sampling failed (header stats still usable): ${err instanceof Error ? err.message : String(err)}`);
    }

    const stats: ReviewPlatformStats = {
      platform: 'google',
      rating,
      reviewCount,
      mostRecentReviewISO,
      sampleSize: sampled,
      ...(sampled >= 10 ? { ownerResponseRate: ownerResponses / sampled } : {}),
    };

    return { ok: true, result: { stats, reviewTexts } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    try {
      await page.close();
    } catch {
      // already closed
    }
  }
}
