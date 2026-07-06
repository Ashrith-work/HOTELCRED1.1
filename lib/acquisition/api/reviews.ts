// Version A — Reviews pillar.
// Google Places API sample now; GBP full reviews + TripAdvisor Content API
// behind stubs. otherPlatformsChecked is true ONLY when a non-Google source
// actually responded — Places-only runs must not pretend TripAdvisor was
// checked and found empty.

import type { HotelRef } from '@/types';
import type { ReviewsSignal, ReviewPlatformStats, SourceAttribution } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { fetchPlaceDetails } from './google-places';
import { fetchGbpFullReviews, fetchTripAdvisorContent } from './stubs';

export const reviewsApiSource: PillarDataSource<ReviewsSignal> = {
  pillar: 'reviews',
  version: 'api',
  label: 'Reviews — Google Places API (+ GBP/TripAdvisor stubs)',

  async collect(hotel: HotelRef, ctx: CollectContext): Promise<ReviewsSignal | null> {
    const sources: SourceAttribution[] = [];
    const platforms: ReviewPlatformStats[] = [];

    // --- Google Places sample ---
    const place = await fetchPlaceDetails(hotel);
    if (place.ok) {
      const d = place.details;
      if (typeof d.rating === 'number' && typeof d.userRatingCount === 'number') {
        const newest = (d.reviews ?? [])
          .map((r) => r.publishTime)
          .filter((t): t is string => !!t)
          .sort()
          .pop();
        platforms.push({
          platform: 'google',
          rating: d.rating,
          reviewCount: d.userRatingCount,
          mostRecentReviewISO: newest,
          sampleSize: d.reviews?.length ?? 0,
        });
        sources.push({ source: 'google-places-api', ok: true });
        ctx.log(`Places: ${d.rating}★ / ${d.userRatingCount} reviews (sample ${d.reviews?.length ?? 0})`);
      } else {
        sources.push({ source: 'google-places-api', ok: false, error: 'no rating fields returned' });
      }
    } else {
      sources.push({ source: 'google-places-api', ok: false, error: place.error });
      ctx.log(`Places failed: ${place.error}`);
    }

    // --- GBP full reviews (gated stub) ---
    const gbp = await fetchGbpFullReviews(hotel.placeId ?? hotel.id);
    if (gbp.available && gbp.stats) {
      // Full GBP data supersedes the Places sample for the google platform.
      const idx = platforms.findIndex((p) => p.platform === 'google');
      if (idx >= 0) platforms[idx] = gbp.stats;
      else platforms.push(gbp.stats);
      sources.push({ source: 'gbp-api', ok: true });
    } else {
      sources.push({ source: 'gbp-api', ok: false, error: gbp.reason });
    }

    // --- TripAdvisor Content API (gated stub) ---
    const ta = await fetchTripAdvisorContent(hotel.name, hotel.city);
    let otherPlatformsChecked = false;
    if (ta.available && ta.stats) {
      platforms.push(ta.stats);
      otherPlatformsChecked = true;
      sources.push({ source: 'tripadvisor-content-api', ok: true });
    } else {
      sources.push({ source: 'tripadvisor-content-api', ok: false, error: ta.reason });
    }

    if (platforms.length === 0) {
      ctx.log('Reviews: no platform yielded data — pillar not assessed');
      return null;
    }

    return {
      pillar: 'reviews',
      version: 'api',
      collectedAt: new Date().toISOString(),
      sources,
      data: {
        platforms,
        otherPlatformsChecked,
        // aspects intentionally omitted: a 5-review Places sample is too thin
        // for honest aspect sentiment; GBP full reviews (stub) will supply it.
      },
    };
  },
};
