// Version B — Reviews pillar: Google scrape (human CAPTCHA interception) +
// TripAdvisor screenshot-vision + aspect sentiment over scraped texts.
// Defensive composition: each source contributes independently; a failed
// source is recorded in attributions, and the pillar is null only when
// NOTHING was collected.

import type { HotelRef } from '@/types';
import type { ReviewsSignal, ReviewPlatformStats, SourceAttribution, AspectSentiment } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { extractAspectSentiment } from '../vision/aspects';
import { launchHeadedBrowser } from './browser';
import { scrapeGoogleReviews } from './google-reviews';
import { collectTripAdvisorStats } from './tripadvisor';

export const reviewsManualSource: PillarDataSource<ReviewsSignal> = {
  pillar: 'reviews',
  version: 'manual',
  label: 'Reviews — Google scrape + TripAdvisor vision (human-assisted)',

  async collect(hotel: HotelRef, ctx: CollectContext): Promise<ReviewsSignal | null> {
    const sources: SourceAttribution[] = [];
    const platforms: ReviewPlatformStats[] = [];
    let aspects: AspectSentiment[] | undefined;
    let otherPlatformsChecked = false;

    const launched = await launchHeadedBrowser();
    if (!launched.ok) {
      ctx.log(`Reviews (manual): ${launched.error} — not assessed`);
      return null;
    }
    const browser = launched.browser;

    try {
      // --- Google reviews scrape ---
      const google = await scrapeGoogleReviews(browser, hotel, ctx);
      if (google.ok) {
        platforms.push(google.result.stats);
        sources.push({ source: 'scrape:google-reviews', ok: true });

        // Aspect sentiment from real review texts (structured observation).
        const asp = await extractAspectSentiment(google.result.reviewTexts);
        if (asp.ok) {
          aspects = asp.aspects;
          sources.push({ source: 'llm:aspect-sentiment', ok: true });
        } else {
          sources.push({ source: 'llm:aspect-sentiment', ok: false, error: asp.error });
        }
      } else {
        sources.push({ source: 'scrape:google-reviews', ok: false, error: google.error });
      }

      // --- TripAdvisor (screenshot-vision) ---
      const ta = await collectTripAdvisorStats(browser, hotel, ctx);
      if (ta.ok) {
        platforms.push(ta.stats);
        otherPlatformsChecked = true;
        sources.push({ source: 'vision:tripadvisor', ok: true });
      } else {
        // checked=true means TA was reachable and the hotel truly isn't there —
        // a real absence, which SHOULD count against cross-platform presence.
        otherPlatformsChecked = otherPlatformsChecked || ta.checked;
        sources.push({ source: 'vision:tripadvisor', ok: false, error: ta.error });
      }
    } finally {
      try {
        await browser.close();
      } catch {
        // already closed
      }
    }

    if (platforms.length === 0) {
      ctx.log('Reviews (manual): nothing collected — not assessed');
      return null;
    }

    return {
      pillar: 'reviews',
      version: 'manual',
      collectedAt: new Date().toISOString(),
      sources,
      data: { platforms, aspects, otherPlatformsChecked },
    };
  },
};
