// Deterministic scoring engine.
// Takes real, normalized data and outputs a stable score + breakdown.
// LLM/vision models never compute scores — they only emit structured
// observations that the functions below map to points.

import type {
  InstagramObservations,
  PillarScore,
  ReputationData,
  ScoreBreakdown,
  ScoreInput,
  WebsiteData,
} from '@/types';

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

// Pillar weights (normalized over the pillars that were actually assessed).
export const PILLAR_WEIGHTS: Record<PillarScore['pillar'], number> = {
  reputation: 45,
  website: 30,
  social: 25,
};

// ---------- Reputation ----------

/** Bayesian volume-adjusted rating: pulls low-volume ratings toward a 4.0 prior. */
export function adjustedRating(rating: number, count: number): number {
  const PRIOR_MEAN = 4.0;
  const PRIOR_WEIGHT = 20;
  return (rating * count + PRIOR_MEAN * PRIOR_WEIGHT) / (count + PRIOR_WEIGHT);
}

export function scoreReputation(data: ReputationData, now: Date = new Date()): PillarScore {
  const adj = adjustedRating(data.rating, data.reviewCount);
  // 3.0 → 0 pts, 5.0 → 60 pts
  const ratingPoints = clamp(((adj - 3.0) / 2.0) * 60, 0, 60);

  // log volume: 500+ reviews saturates at 20 pts
  const volumePoints = clamp(
    (Math.log10(data.reviewCount + 1) / Math.log10(500)) * 20,
    0,
    20
  );

  let recencyPoints = 0;
  let daysSinceReview: number | 'unknown' = 'unknown';
  if (data.mostRecentReviewISO) {
    const days = Math.floor(
      (now.getTime() - new Date(data.mostRecentReviewISO).getTime()) / 86_400_000
    );
    daysSinceReview = days;
    if (days <= 30) recencyPoints = 20;
    else if (days <= 90) recencyPoints = 14;
    else if (days <= 180) recencyPoints = 8;
    else if (days <= 365) recencyPoints = 4;
  }

  const flags: string[] = [];
  if (data.reviewCount < 25) flags.push('low-review-volume');
  if (daysSinceReview === 'unknown' || (typeof daysSinceReview === 'number' && daysSinceReview > 180)) {
    flags.push('stale-reviews');
  }

  return {
    pillar: 'reputation',
    score: Math.round(clamp(ratingPoints + volumePoints + recencyPoints)),
    details: {
      rating: data.rating,
      reviewCount: data.reviewCount,
      adjustedRating: Math.round(adj * 100) / 100,
      ratingPoints: Math.round(ratingPoints * 10) / 10,
      volumePoints: Math.round(volumePoints * 10) / 10,
      recencyPoints,
      daysSinceReview,
    },
    flags,
  };
}

// ---------- Website (Lighthouse) ----------

export function scoreWebsite(data: WebsiteData): PillarScore {
  const { seo, bestPractices, accessibility } = data.lighthouse;
  const score = Math.round((seo + bestPractices + accessibility) / 3);

  const flags: string[] = [];
  // Page speed is deliberately a flag, never part of the score.
  if (typeof data.pageSpeedScore === 'number' && data.pageSpeedScore < 50) {
    flags.push('slow-page-speed');
  }

  return {
    pillar: 'website',
    score: clamp(score),
    details: {
      seo,
      bestPractices,
      accessibility,
      pageSpeedScore: data.pageSpeedScore ?? 'not measured',
    },
    flags,
  };
}

// ---------- Social (Instagram, observe-then-score) ----------

export function scoreInstagram(obs: InstagramObservations): PillarScore {
  // 5/5/5 observations map to 40 + 30 + 30 = 100 base points.
  let score = obs.aestheticQuality * 8 + obs.gridCohesion * 6 + obs.branding * 6;

  const flags: string[] = [];
  if (!obs.bioComplete) {
    score -= 8;
    flags.push('incomplete-bio');
  }
  if (obs.postingCadence === 'inactive') {
    score -= 20;
    flags.push('inactive-account');
  } else if (obs.postingCadence === 'sporadic') {
    score -= 8;
    flags.push('sporadic-posting');
  }

  return {
    pillar: 'social',
    score: Math.round(clamp(score)),
    details: {
      aestheticQuality: obs.aestheticQuality,
      gridCohesion: obs.gridCohesion,
      branding: obs.branding,
      bioComplete: obs.bioComplete,
      postingCadence: obs.postingCadence,
    },
    flags,
  };
}

// ---------- Overall ----------

/**
 * Computes the credibility breakdown from whatever pillar data is present.
 * Absent pillars are NOT scored — they reduce coverage instead. Never
 * fabricate a number from missing data.
 */
export function computeScore(input: ScoreInput, now: Date = new Date()): ScoreBreakdown {
  const pillars: PillarScore[] = [];

  if (input.reputation) pillars.push(scoreReputation(input.reputation, now));
  if (input.website) pillars.push(scoreWebsite(input.website));
  if (input.social?.instagram) pillars.push(scoreInstagram(input.social.instagram));

  const totalWeight = pillars.reduce((s, p) => s + PILLAR_WEIGHTS[p.pillar], 0);
  const overall =
    totalWeight === 0
      ? 0
      : Math.round(
          pillars.reduce((s, p) => s + p.score * PILLAR_WEIGHTS[p.pillar], 0) / totalWeight
        );

  return {
    overall,
    pillars,
    coverage: { assessed: pillars.length, total: 3 },
  };
}
