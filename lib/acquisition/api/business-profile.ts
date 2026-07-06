// Version A — Business Profile pillar via Google Places API.
// Completeness only: NAP consistency and price integrity need multi-platform
// reads that the API version does not have yet (manual version covers them);
// those components are simply absent → excluded from the denominator.

import type { HotelRef } from '@/types';
import type { BusinessProfileSignal, SourceAttribution } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { fetchPlaceDetails } from './google-places';

export const businessProfileApiSource: PillarDataSource<BusinessProfileSignal> = {
  pillar: 'businessProfile',
  version: 'api',
  label: 'Business profile — Google Places API',

  async collect(hotel: HotelRef, ctx: CollectContext): Promise<BusinessProfileSignal | null> {
    const sources: SourceAttribution[] = [];

    const place = await fetchPlaceDetails(hotel);
    if (!place.ok) {
      ctx.log(`Business profile: Places failed (${place.error}) — not assessed`);
      return null;
    }
    sources.push({ source: 'google-places-api', ok: true });
    const d = place.details;

    const isLodging =
      (d.types ?? []).some((t) =>
        ['lodging', 'hotel', 'resort_hotel', 'bed_and_breakfast', 'guest_house', 'inn'].includes(t)
      ) || false;

    return {
      pillar: 'businessProfile',
      version: 'api',
      collectedAt: new Date().toISOString(),
      sources,
      data: {
        completeness: {
          hasHours: !!d.regularOpeningHours,
          hasPhone: !!(d.nationalPhoneNumber || d.internationalPhoneNumber),
          hasWebsite: !!d.websiteUri,
          hasDescription: !!d.editorialSummary?.text,
          categoryCorrect: (d.types ?? []).length > 0 ? isLodging : 'unknown',
          photoCount: d.photos ? d.photos.length : null,
        },
        // napConsistency / priceIntegrity: not collectable via Places alone —
        // omitted (excluded from score), not zeroed.
      },
    };
  },
};
