// Version B — Business Profile pillar: Google Maps profile scrape
// (completeness), best-effort NAP comparison, and HUMAN-ASSISTED price
// integrity (the person reads direct vs OTA price for the same room/date —
// automation-proof and more reliable than scraping OTA prices).

import type { Browser } from 'playwright';
import type { HotelRef } from '@/types';
import type { BusinessProfileSignal, SourceAttribution, BusinessProfileData } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { gotoWithCaptchaGuard, launchHeadedBrowser } from './browser';

async function scrapeProfileCompleteness(
  browser: Browser,
  hotel: HotelRef,
  ctx: CollectContext
): Promise<{ ok: true; completeness: BusinessProfileData['completeness'] } | { ok: false; error: string }> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const query = encodeURIComponent([hotel.name, hotel.city].filter(Boolean).join(' '));
    const url = hotel.placeId
      ? `https://www.google.com/maps/place/?q=place_id:${hotel.placeId}`
      : `https://www.google.com/maps/search/${query}`;
    if (!(await gotoWithCaptchaGuard(page, url, 'businessProfile', ctx))) {
      return { ok: false, error: 'blocked before the Maps profile' };
    }
    await page.waitForTimeout(3000);

    // TODO(human-verify): all selectors below against live Google Maps.
    const has = async (selector: string): Promise<boolean> => {
      try {
        return (await page.locator(selector).count()) > 0;
      } catch {
        return false;
      }
    };

    const hasHours = await has('[data-item-id="oh"], [aria-label*="Hours"], table[class*="hours" i]');
    const hasPhone = await has('[data-item-id^="phone"], [aria-label*="Phone"], a[href^="tel:"]');
    const hasWebsite = await has('[data-item-id="authority"], a[aria-label*="Website"], a[data-tooltip="Open website"]');
    const hasDescription = await has('[class*="description" i], [data-attrid*="description"]');

    let photoCount: number | null = null;
    try {
      const label = await page
        .locator('button[aria-label*="photo" i]')
        .first()
        .getAttribute('aria-label', { timeout: 4000 });
      const m = label?.match(/([0-9][0-9.,\s]*)\s*photo/i);
      if (m) photoCount = parseInt(m[1].replace(/[.,\s]/g, ''), 10);
    } catch {
      // photo count stays null (not readable ≠ zero photos)
    }

    return {
      ok: true,
      completeness: {
        hasHours,
        hasPhone,
        hasWebsite,
        hasDescription,
        categoryCorrect: 'unknown', // category text scrape too brittle to trust — human check
        photoCount,
      },
    };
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

export const businessProfileManualSource: PillarDataSource<BusinessProfileSignal> = {
  pillar: 'businessProfile',
  version: 'manual',
  label: 'Business profile — Maps scrape + human price check',

  async collect(hotel: HotelRef, ctx: CollectContext): Promise<BusinessProfileSignal | null> {
    const sources: SourceAttribution[] = [];
    let completeness: BusinessProfileData['completeness'] | null = null;

    const launched = await launchHeadedBrowser();
    if (launched.ok) {
      const scraped = await scrapeProfileCompleteness(launched.browser, hotel, ctx);
      try {
        await launched.browser.close();
      } catch {
        // already closed
      }
      if (scraped.ok) {
        completeness = scraped.completeness;
        sources.push({ source: 'scrape:maps-profile', ok: true });
      } else {
        sources.push({ source: 'scrape:maps-profile', ok: false, error: scraped.error });
      }
    } else {
      sources.push({ source: 'scrape:maps-profile', ok: false, error: launched.error });
    }

    // --- Human-assisted price integrity ---
    // The human checks the same room + dates on the hotel site and one OTA and
    // reports both numbers. Skipped cleanly when unanswered.
    let priceIntegrity: BusinessProfileData['priceIntegrity'];
    if (ctx.interaction) {
      try {
        const resp = await ctx.interaction.request({
          kind: 'confirm-page',
          pillar: 'businessProfile',
          instructions: `Price check for ${hotel.name}: open the hotel's own booking page and one OTA (Booking.com / MakeMyTrip / Agoda) for the SAME room and dates. Enter JSON: {"direct": <number>, "ota": <number>, "currency": "INR", "otaPlatform": "booking"} — or leave empty to skip.`,
        });
        if (resp.payload) {
          const parsed = JSON.parse(resp.payload) as {
            direct?: number;
            ota?: number;
            currency?: string;
            otaPlatform?: string;
          };
          if (typeof parsed.direct === 'number' && typeof parsed.ota === 'number') {
            priceIntegrity = {
              directPrice: parsed.direct,
              otaMinPrice: parsed.ota,
              currency: parsed.currency ?? 'INR',
              directIsCheaperOrEqual: parsed.direct <= parsed.ota,
              otaPlatform: parsed.otaPlatform,
            };
            sources.push({ source: 'human:price-check', ok: true });
          }
        }
      } catch (err) {
        sources.push({
          source: 'human:price-check',
          ok: false,
          error: `invalid/missing price input: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    if (!completeness && !priceIntegrity) {
      ctx.log('Business profile (manual): nothing collected — not assessed');
      return null;
    }

    return {
      pillar: 'businessProfile',
      version: 'manual',
      collectedAt: new Date().toISOString(),
      sources,
      data: {
        // completeness stays undefined when unreadable — excluded from the
        // score, never zeroed (a fabricated zero is worse than a gap).
        completeness: completeness ?? undefined,
        priceIntegrity,
        // napConsistency: needs multi-platform reads — left to a future
        // iteration; component is excluded from scoring when absent.
      },
    };
  },
};
