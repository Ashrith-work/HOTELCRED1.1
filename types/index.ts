// Core domain types for HotelCred.
// Baseline pillars: Reputation (Google), Website (Lighthouse), Social (Instagram).

export interface HotelRef {
  id: string;
  name: string;
  /** Google place_id — hotels are de-duplicated by this. */
  placeId?: string;
  websiteUrl?: string;
  instagramHandle?: string;
  tripadvisorUrl?: string;
  city?: string;
}

// ---------- Reputation (Google) ----------

export interface ReputationData {
  /** Google rating 0–5 */
  rating: number;
  reviewCount: number;
  /** ISO date of the most recent sampled review, if known */
  mostRecentReviewISO?: string;
}

// ---------- Website (Lighthouse) ----------

export interface WebsiteData {
  lighthouse: {
    seo: number; // 0–100
    bestPractices: number; // 0–100
    accessibility: number; // 0–100
  };
  /** Shown as a flag in the report; intentionally NOT part of the score. */
  pageSpeedScore?: number;
}

// ---------- Social (Instagram, observe-then-score) ----------

/**
 * Structured observations emitted by the vision grader.
 * The model NEVER emits a score — deterministic code maps these to points.
 */
export interface InstagramObservations {
  aestheticQuality: 1 | 2 | 3 | 4 | 5;
  gridCohesion: 1 | 2 | 3 | 4 | 5;
  branding: 1 | 2 | 3 | 4 | 5;
  bioComplete: boolean;
  postingCadence: 'inactive' | 'sporadic' | 'regular' | 'frequent';
}

export interface SocialData {
  instagram?: InstagramObservations;
}

// ---------- Scoring output ----------

export interface PillarScore {
  pillar: 'reputation' | 'website' | 'social';
  score: number; // 0–100
  details: Record<string, number | string | boolean>;
  flags: string[];
}

export interface ScoreBreakdown {
  overall: number; // 0–100
  pillars: PillarScore[];
  /** pillars assessed / pillars known to the engine */
  coverage: { assessed: number; total: number };
}

export interface ScoreInput {
  reputation?: ReputationData;
  website?: WebsiteData;
  social?: SocialData;
}
