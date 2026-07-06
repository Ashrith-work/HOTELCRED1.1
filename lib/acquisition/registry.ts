// Pillar → { apiSource, manualSource } registry.
// Stages 2–4 replace the placeholders below with real adapters.
// A placeholder returns null = "not assessed" — honest by construction.

import type { HotelRef } from '@/types';
import type { PillarKey, PillarSignal } from '@/types/pillars';
import type { CollectContext, PillarDataSource, PillarSourcePair } from './types';
import { reviewsApiSource } from './api/reviews';
import { businessProfileApiSource } from './api/business-profile';
import { threadsApiSource } from './api/threads';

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
      apiSource: notImplementedSource('websiteDesign', 'api', 'Website design (vision) — pending Stage 3'),
      manualSource: notImplementedSource('websiteDesign', 'manual', 'Website design (vision) — pending Stage 3'),
    },
    businessProfile: {
      apiSource: businessProfileApiSource,
      manualSource: notImplementedSource('businessProfile', 'manual', 'Business profile (scrape) — pending Stage 4'),
    },
    social: {
      apiSource: notImplementedSource('social', 'api', 'Instagram (API/vision) — pending Stage 2/3'),
      manualSource: notImplementedSource('social', 'manual', 'Instagram (vision) — pending Stage 3'),
    },
    threads: {
      // Same API path serves both versions — Reddit/web search need no scraping.
      apiSource: threadsApiSource,
      manualSource: { ...threadsApiSource, version: 'manual' },
    },
  };
}
