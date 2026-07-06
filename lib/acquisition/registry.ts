// Pillar → { apiSource, manualSource } registry.
// Stages 2–4 replace the placeholders below with real adapters.
// A placeholder returns null = "not assessed" — honest by construction.

import type { HotelRef } from '@/types';
import type { PillarKey, PillarSignal } from '@/types/pillars';
import type { CollectContext, PillarDataSource, PillarSourcePair } from './types';
import { reviewsApiSource } from './api/reviews';
import { businessProfileApiSource } from './api/business-profile';
import { threadsApiSource } from './api/threads';
import { websiteDesignApiSource, websiteDesignManualSource } from './vision/website-design';
import { socialApiSource, socialManualSource } from './vision/instagram';

export function notImplementedSource(
  pillar: PillarKey,
  version: 'api' | 'manual',
  label: string
): PillarDataSource {
  return {
    pillar,
    version,
    label,
    async collect(_hotel: HotelRef, ctx: CollectContext): Promise<PillarSignal | null> {
      ctx.log(`${label}: adapter not implemented yet — pillar not assessed`);
      return null;
    },
  };
}

export function getRegistry(): Record<PillarKey, PillarSourcePair> {
  return {
    reviews: {
      apiSource: reviewsApiSource,
      manualSource: notImplementedSource('reviews', 'manual', 'Reviews (scrape) — pending Stage 4'),
    },
    websiteDesign: {
      // Screenshot + vision — same method both versions (a screenshot is just an image).
      apiSource: websiteDesignApiSource,
      manualSource: websiteDesignManualSource,
    },
    businessProfile: {
      apiSource: businessProfileApiSource,
      manualSource: notImplementedSource('businessProfile', 'manual', 'Business profile (scrape) — pending Stage 4'),
    },
    social: {
      apiSource: socialApiSource,
      manualSource: socialManualSource,
    },
    threads: {
      // Same API path serves both versions — Reddit/web search need no scraping.
      apiSource: threadsApiSource,
      manualSource: { ...threadsApiSource, version: 'manual' },
    },
  };
}
