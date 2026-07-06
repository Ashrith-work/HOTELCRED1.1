// TripAdvisor summary via screenshot-vision (used by the manual reviews
// adapter in Stage 4; also usable whenever a human supplies a TA screenshot).
// The model READS rating/review-count as observations; if the page doesn't
// clearly show the right hotel, the result is discarded.

import type { ReviewPlatformStats } from '@/types/pillars';
import { observeWithVision, OBSERVER_PREAMBLE } from './anthropic';
import { validateTripAdvisor } from './validators';

const TA_SCHEMA_PROMPT = (hotelName: string) => `This should be the TripAdvisor page for "${hotelName}". Return JSON:
{
  "rating": number 0-5 or null,        // the bubble rating shown; null if not readable
  "reviewCount": number or null,       // total review count shown; null if not readable
  "looksLikeCorrectHotel": boolean     // false if the page is a different property, a search page, or a CAPTCHA/interstitial
}`;

export async function extractTripAdvisorStats(
  screenshotBase64: string,
  hotelName: string
): Promise<{ ok: true; stats: ReviewPlatformStats } | { ok: false; error: string }> {
  const obs = await observeWithVision({
    system: OBSERVER_PREAMBLE,
    userText: TA_SCHEMA_PROMPT(hotelName),
    images: [{ base64: screenshotBase64, mediaType: 'image/png', label: 'tripadvisor page' }],
    validate: validateTripAdvisor,
  });
  if (!obs.ok) return { ok: false, error: obs.error };
  if (!obs.observations.looksLikeCorrectHotel) {
    return { ok: false, error: 'screenshot does not show the expected hotel page' };
  }
  if (obs.observations.rating === null || obs.observations.reviewCount === null) {
    return { ok: false, error: 'rating/review count not readable in screenshot' };
  }
  return {
    ok: true,
    stats: {
      platform: 'tripadvisor',
      rating: obs.observations.rating,
      reviewCount: obs.observations.reviewCount,
    },
  };
}
