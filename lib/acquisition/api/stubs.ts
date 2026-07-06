// Gated-API stubs (Version A).
// These integrations need partner approval / account connection that cannot
// be obtained in-sandbox. Each is stubbed BEHIND the same interface so the
// real implementation slots in without touching callers, and each returns
// null-equivalent results ("not available") until its env key exists AND the
// TODO is implemented. They must never fabricate data.

import type { ReviewPlatformStats, AspectSentiment } from '@/types/pillars';

// ---------------------------------------------------------------------------
// Google Business Profile API — FULL review threads (incl. owner replies).
// Requires: OAuth connection to the hotel's GBP account.
// Env: GBP_ACCESS_TOKEN (per-hotel OAuth token, not a static key)
// TODO(human): implement Business Profile APIs `accounts.locations.reviews.list`,
//   compute ownerResponseRate = replied / total, and aspect sentiment over full
//   review texts via the observation extractor (lib/acquisition/vision/aspects).
// ---------------------------------------------------------------------------
export async function fetchGbpFullReviews(_placeId: string): Promise<{
  available: boolean;
  stats?: ReviewPlatformStats;
  aspects?: AspectSentiment[];
  reason: string;
}> {
  if (!process.env.GBP_ACCESS_TOKEN) {
    return { available: false, reason: 'GBP_ACCESS_TOKEN not set (needs hotel GBP OAuth connection)' };
  }
  return {
    available: false,
    reason: 'GBP full-reviews integration not implemented (stub) — see TODO in lib/acquisition/api/stubs.ts',
  };
}

// ---------------------------------------------------------------------------
// TripAdvisor Content API — partner-gated.
// Env: TRIPADVISOR_API_KEY
// TODO(human): implement /location/search + /location/{id}/details for
//   rating, num_reviews, ranking; map into ReviewPlatformStats.
// ---------------------------------------------------------------------------
export async function fetchTripAdvisorContent(_hotelName: string, _city?: string): Promise<{
  available: boolean;
  stats?: ReviewPlatformStats;
  reason: string;
}> {
  if (!process.env.TRIPADVISOR_API_KEY) {
    return { available: false, reason: 'TRIPADVISOR_API_KEY not set (partner-gated API)' };
  }
  return {
    available: false,
    reason: 'TripAdvisor Content API integration not implemented (stub) — see TODO in lib/acquisition/api/stubs.ts',
  };
}

// ---------------------------------------------------------------------------
// Instagram Graph API — requires the hotel's IG Business account connected
// to a Facebook app with instagram_basic + pages_show_list.
// Env: INSTAGRAM_GRAPH_ACCESS_TOKEN
// TODO(human): implement GET /{ig-user-id}?fields=followers_count,media_count,
//   biography and /media?fields=timestamp,like_count,comments_count to fill
//   followerCount / lastPostISO / apparentEngagement; the grid image
//   observations still come from the shared vision grader.
// ---------------------------------------------------------------------------
export async function fetchInstagramGraph(_handle: string): Promise<{
  available: boolean;
  followerCount?: number;
  lastPostISO?: string;
  reason: string;
}> {
  if (!process.env.INSTAGRAM_GRAPH_ACCESS_TOKEN) {
    return { available: false, reason: 'INSTAGRAM_GRAPH_ACCESS_TOKEN not set (account-connected API)' };
  }
  return {
    available: false,
    reason: 'Instagram Graph integration not implemented (stub) — see TODO in lib/acquisition/api/stubs.ts',
  };
}
