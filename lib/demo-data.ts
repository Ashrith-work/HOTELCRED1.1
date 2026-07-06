// Fixture hotel used by the demo report so the app runs with no API keys.

import type { HotelRef, ScoreInput } from '@/types';

export const DEMO_HOTEL: HotelRef = {
  id: 'demo-1',
  name: 'The Hallery, Coorg',
  placeId: 'demo_place_id_hallery',
  websiteUrl: 'https://example-hotel.test',
  instagramHandle: 'thehallerycoorg',
  city: 'Coorg',
};

export const DEMO_INPUT: ScoreInput = {
  reputation: {
    rating: 4.6,
    reviewCount: 182,
    mostRecentReviewISO: '2026-06-20T00:00:00.000Z',
  },
  website: {
    lighthouse: { seo: 85, bestPractices: 78, accessibility: 72 },
    pageSpeedScore: 43,
  },
  social: {
    instagram: {
      aestheticQuality: 4,
      gridCohesion: 3,
      branding: 3,
      bioComplete: true,
      postingCadence: 'regular',
    },
  },
};

/** Fixed reference date so the demo score is stable across days. */
export const DEMO_NOW = new Date('2026-07-01T00:00:00.000Z');
