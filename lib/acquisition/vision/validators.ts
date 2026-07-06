// Hand-rolled validators for model-emitted observation JSON.
// Strict: any unexpected shape → null → the source fails ("not assessed").

import type {
  InstagramExtendedObservations,
  ThreadMention,
  WebsiteDesignObservations,
} from '@/types/pillars';

const isInt15 = (v: unknown): v is 1 | 2 | 3 | 4 | 5 =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isStrArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');
const oneOf = <T extends string>(v: unknown, opts: readonly T[]): v is T =>
  typeof v === 'string' && (opts as readonly string[]).includes(v);

export function validateWebsiteDesign(parsed: unknown): WebsiteDesignObservations | null {
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  const t = p.trustSignals as Record<string, unknown> | undefined;
  if (
    !isInt15(p.overallPolish) ||
    !isInt15(p.professionalism) ||
    !isInt15(p.imageQuality) ||
    !oneOf(p.bespokeVsTemplate, ['clearly-template', 'customized-template', 'bespoke'] as const) ||
    !oneOf(p.bookingCta, ['none-found', 'hard-to-find', 'visible', 'prominent'] as const) ||
    !oneOf(p.bookingEngine, ['none', 'third-party-redirect', 'integrated'] as const) ||
    !t ||
    !isBool(t.showsRealPhotos) ||
    !isBool(t.hasContactInfo) ||
    !isBool(t.hasPolicies) ||
    !isBool(t.hasSocialProof) ||
    !isStrArray(p.datedDesignElements) ||
    !isStrArray(p.strengths)
  ) {
    return null;
  }
  const obs: WebsiteDesignObservations = {
    overallPolish: p.overallPolish,
    professionalism: p.professionalism,
    imageQuality: p.imageQuality,
    bespokeVsTemplate: p.bespokeVsTemplate,
    bookingCta: p.bookingCta,
    bookingEngine: p.bookingEngine,
    trustSignals: {
      showsRealPhotos: t.showsRealPhotos as boolean,
      hasContactInfo: t.hasContactInfo as boolean,
      hasPolicies: t.hasPolicies as boolean,
      hasSocialProof: t.hasSocialProof as boolean,
    },
    datedDesignElements: p.datedDesignElements,
    strengths: p.strengths,
  };
  if (isInt15(p.mobileImpression)) obs.mobileImpression = p.mobileImpression;
  if (typeof p.checkoutSteps === 'number' && Number.isInteger(p.checkoutSteps) && p.checkoutSteps >= 1) {
    obs.checkoutSteps = p.checkoutSteps;
  }
  return obs;
}

export function validateInstagram(parsed: unknown): InstagramExtendedObservations | null {
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  if (
    !isInt15(p.aestheticQuality) ||
    !isInt15(p.gridCohesion) ||
    !isInt15(p.branding) ||
    !isBool(p.bioComplete) ||
    !oneOf(p.postingCadence, ['inactive', 'sporadic', 'regular', 'frequent'] as const)
  ) {
    return null;
  }
  const obs: InstagramExtendedObservations = {
    aestheticQuality: p.aestheticQuality,
    gridCohesion: p.gridCohesion,
    branding: p.branding,
    bioComplete: p.bioComplete,
    postingCadence: p.postingCadence,
  };
  if (typeof p.followerCount === 'number') obs.followerCount = p.followerCount;
  if (typeof p.lastPostISO === 'string') obs.lastPostISO = p.lastPostISO;
  if (oneOf(p.apparentEngagement, ['low', 'moderate', 'high', 'unknown'] as const)) {
    obs.apparentEngagement = p.apparentEngagement;
  }
  return obs;
}

/** TripAdvisor page stats read from a screenshot. */
export interface TripAdvisorScreenObservations {
  rating: number | null; // 0–5
  reviewCount: number | null;
  looksLikeCorrectHotel: boolean;
}

export function validateTripAdvisor(parsed: unknown): TripAdvisorScreenObservations | null {
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  const ratingOk =
    p.rating === null || (typeof p.rating === 'number' && p.rating >= 0 && p.rating <= 5);
  const countOk =
    p.reviewCount === null || (typeof p.reviewCount === 'number' && p.reviewCount >= 0);
  if (!ratingOk || !countOk || !isBool(p.looksLikeCorrectHotel)) return null;
  return {
    rating: p.rating as number | null,
    reviewCount: p.reviewCount as number | null,
    looksLikeCorrectHotel: p.looksLikeCorrectHotel as boolean,
  };
}

/** Sentiment labels for independent mentions (threads pillar). */
export function validateMentionSentiments(
  parsed: unknown,
  expectedCount: number
): ThreadMention['sentiment'][] | null {
  if (!Array.isArray(parsed) || parsed.length !== expectedCount) return null;
  const ok = parsed.every((s) => oneOf(s, ['positive', 'neutral', 'negative', 'mixed'] as const));
  return ok ? (parsed as ThreadMention['sentiment'][]) : null;
}
