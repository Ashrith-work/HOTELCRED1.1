// Reviews pillar (the heaviest): volume-adjusted rating, count, recency,
// cross-platform presence, owner-response rate, aspect sentiment.
//
// The Google component reuses the BASELINE scoreReputation() unchanged —
// given Google-only data (no response rate, no aspects, no other platforms)
// this pillar scores IDENTICALLY to the baseline Reputation pillar.

import { adjustedRating, scoreReputation } from '@/lib/scoring/compute';
import type { ReviewsData } from '@/types/pillars';
import type { SubScore } from '@/types/report';
import { clamp, normalizeSubScores, type GapCandidate, type ScoredPillar } from './shared';

export function scoreReviewsPillar(data: ReviewsData, now: Date): ScoredPillar | null {
  const subScores: SubScore[] = [];
  const gaps: GapCandidate[] = [];
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const flags: string[] = [];

  const google = data.platforms.find((p) => p.platform === 'google');
  const others = data.platforms.filter(
    (p) => p.platform !== 'google' && p.rating !== null && p.reviewCount !== null
  );

  // --- Google component (baseline-identical), 60 pts ---
  if (google && google.rating !== null && google.reviewCount !== null) {
    const base = scoreReputation(
      {
        rating: google.rating,
        reviewCount: google.reviewCount,
        mostRecentReviewISO: google.mostRecentReviewISO,
      },
      now
    );
    flags.push(...base.flags);
    subScores.push({
      name: 'Google rating / volume / recency',
      points: Math.round((base.score / 100) * 60 * 10) / 10,
      maxPoints: 60,
      evidence: `${google.rating}★ across ${google.reviewCount} reviews (volume-adjusted ${adjustedRating(google.rating, google.reviewCount).toFixed(2)}★)`,
    });
    if (base.score >= 85) strengths.push(`Strong Google reputation: ${google.rating}★ across ${google.reviewCount} reviews with recent activity`);
    if (base.flags.includes('stale-reviews')) {
      weaknesses.push('No recent Google reviews — the profile looks dormant to prospective guests');
      gaps.push({
        pillar: 'reviews',
        problem: 'Most recent Google review is old (or recency unknown)',
        impact: 'Guests read recency as liveness; stale reviews push bookers to OTAs with fresher activity',
        pillarPointsRecoverable: 20 * 0.6, // recency component scaled into the 60-pt slot
        fixable: true,
      });
    }
    if (base.flags.includes('low-review-volume')) {
      weaknesses.push(`Only ${google.reviewCount} Google reviews — too few to look established`);
      gaps.push({
        pillar: 'reviews',
        problem: `Low Google review volume (${google.reviewCount})`,
        impact: 'Low volume weakens the credibility of even a high rating',
        pillarPointsRecoverable: 8,
        fixable: true,
      });
    }
  } else if (data.platforms.length === 0) {
    return null; // nothing usable — pillar not assessed
  }

  // --- Cross-platform presence + quality, 20 pts ---
  // Counted only when other platforms were actually checked; otherwise this
  // component is excluded so unchecked ≠ absent (and Google-only baseline
  // input keeps scoring identically to the baseline Reputation pillar).
  if (others.length > 0 || data.otherPlatformsChecked) {
    const presencePts = Math.min(others.length, 3) * 4; // up to 12
    let qualityPts = 0;
    if (others.length > 0) {
      const avgAdj =
        others.reduce((s, p) => s + adjustedRating(p.rating as number, p.reviewCount as number), 0) /
        others.length;
      qualityPts = clamp(((avgAdj - 3.0) / 2.0) * 8, 0, 8);
    }
    subScores.push({
      name: 'Cross-platform presence (TripAdvisor / OTA)',
      points: Math.round((presencePts + qualityPts) * 10) / 10,
      maxPoints: 20,
      evidence:
        others.length > 0
          ? others.map((p) => `${p.platform}: ${p.rating}★ (${p.reviewCount})`).join(', ')
          : 'no non-Google platforms found',
    });
    if (others.length === 0) {
      weaknesses.push('No visible TripAdvisor/OTA review presence — single-platform reputation is fragile');
      gaps.push({
        pillar: 'reviews',
        problem: 'Reviews concentrated on a single platform (Google only)',
        impact: 'Guests cross-check platforms; absence elsewhere reads as unestablished',
        pillarPointsRecoverable: 12,
        fixable: true,
      });
    } else if (others.length >= 2) {
      strengths.push(`Reviewed across ${others.length + (google ? 1 : 0)} platforms — reputation is corroborated`);
    }
  }

  // --- Owner response rate, 10 pts (excluded when unknown) ---
  const withResponse = data.platforms.find((p) => typeof p.ownerResponseRate === 'number');
  if (withResponse) {
    const r = withResponse.ownerResponseRate as number;
    const pts = r >= 0.8 ? 10 : r >= 0.5 ? 7 : r >= 0.2 ? 4 : r > 0 ? 2 : 0;
    subScores.push({
      name: 'Owner response rate',
      points: pts,
      maxPoints: 10,
      evidence: `${Math.round(r * 100)}% of sampled reviews answered (${withResponse.platform}, n=${withResponse.sampleSize ?? '?'})`,
    });
    if (r < 0.5) {
      weaknesses.push(`Owner answers only ${Math.round(r * 100)}% of reviews`);
      gaps.push({
        pillar: 'reviews',
        problem: `Low owner response rate (${Math.round(r * 100)}%)`,
        impact: 'Unanswered reviews — especially negative ones — signal an absent operator',
        pillarPointsRecoverable: 10 - pts,
        fixable: true,
      });
    } else if (r >= 0.8) {
      strengths.push('Owner responds to most reviews — visible, engaged management');
    }
  }

  // --- Aspect sentiment balance, 10 pts (excluded when unknown) ---
  if (data.aspects && data.aspects.length > 0) {
    const mentions = data.aspects.reduce((s, a) => s + a.mentions, 0);
    const negatives = data.aspects.reduce((s, a) => s + a.negative, 0);
    const negShare = mentions === 0 ? 0 : negatives / mentions;
    const pts = negShare <= 0.1 ? 10 : negShare <= 0.2 ? 8 : negShare <= 0.35 ? 5 : negShare <= 0.5 ? 2 : 0;
    const worst = [...data.aspects].sort((a, b) => b.negative - a.negative)[0];
    subScores.push({
      name: 'Guest sentiment balance',
      points: pts,
      maxPoints: 10,
      evidence: `${Math.round(negShare * 100)}% of aspect mentions negative across ${mentions} mentions`,
    });
    if (negShare > 0.2 && worst && worst.negative > 0) {
      flags.push(`recurring-complaint:${worst.aspect}`);
      weaknesses.push(`Recurring guest complaints about ${worst.aspect} (${worst.negative} negative mentions)`);
      gaps.push({
        pillar: 'reviews',
        problem: `Recurring complaints about ${worst.aspect}`,
        impact: 'A repeated named complaint is the first thing comparison shoppers find',
        pillarPointsRecoverable: 10 - pts,
        fixable: true,
      });
    }
  }

  if (subScores.length === 0) return null;

  return {
    result: {
      pillar: 'reviews',
      assessed: true,
      score: normalizeSubScores(subScores),
      weight: 0, // engine fills weights
      subScores,
      flags,
    },
    gaps,
    strengths,
    weaknesses,
  };
}
