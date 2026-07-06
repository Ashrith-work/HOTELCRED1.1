// Two-version data-acquisition types (ADDITIVE — nothing in types/index.ts changes).
//
// Design rule everywhere: OBSERVE-THEN-SCORE. Any LLM/vision judgment is
// captured here as typed observations; deterministic code in lib/scoring
// maps observations to points. Models never emit scores.

import type { InstagramObservations } from './index';

/** Which acquisition implementation produced a run. Stored with the report, shown in the UI. */
export type AcquisitionVersion = 'api' | 'manual';

/** The five pillars of the extended product. */
export type PillarKey =
  | 'reviews' // Google + TripAdvisor + OTA — the heaviest pillar
  | 'websiteDesign' // screenshot + vision (dominant) + Lighthouse (table stakes)
  | 'businessProfile' // GBP completeness, NAP consistency, price integrity
  | 'social' // Instagram
  | 'threads'; // Reddit/Quora/blogs — BONUS signal, never a core pillar

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export type ReviewPlatform =
  | 'google'
  | 'tripadvisor'
  | 'booking'
  | 'makemytrip'
  | 'agoda'
  | 'other';

export interface ReviewPlatformStats {
  platform: ReviewPlatform;
  /** Normalized to 0–5 regardless of the platform's native scale. */
  rating: number | null;
  reviewCount: number | null;
  mostRecentReviewISO?: string;
  /** 0–1. Only present when full review threads were available (e.g. GBP API). */
  ownerResponseRate?: number;
  /** How many individual reviews were actually inspected for this platform. */
  sampleSize?: number;
}

export type ReviewAspect =
  | 'cleanliness'
  | 'service'
  | 'location'
  | 'food'
  | 'value'
  | 'rooms'
  | 'amenities'
  | 'other';

/** Structured observation of review texts (what guests praise/complain about). */
export interface AspectSentiment {
  aspect: ReviewAspect;
  mentions: number;
  positive: number;
  negative: number;
}

export interface ReviewsData {
  platforms: ReviewPlatformStats[];
  aspects?: AspectSentiment[];
  /**
   * True only when the acquisition actually LOOKED for non-Google platforms.
   * Distinguishes "checked TripAdvisor/OTA and found nothing" (a real gap)
   * from "never checked" (not assessable — excluded from the score).
   */
  otherPlatformsChecked?: boolean;
}

// ---------------------------------------------------------------------------
// Website design (screenshot + vision) — same method for both versions
// ---------------------------------------------------------------------------

/** Typed observations from the vision model. No scores — evidence only. */
export interface WebsiteDesignObservations {
  overallPolish: 1 | 2 | 3 | 4 | 5;
  professionalism: 1 | 2 | 3 | 4 | 5;
  imageQuality: 1 | 2 | 3 | 4 | 5;
  bespokeVsTemplate: 'clearly-template' | 'customized-template' | 'bespoke';
  bookingCta: 'none-found' | 'hard-to-find' | 'visible' | 'prominent';
  bookingEngine: 'none' | 'third-party-redirect' | 'integrated';
  /** Steps observed to reach payment, if the booking page was reachable. */
  checkoutSteps?: number;
  /** From a mobile-viewport screenshot, when captured. */
  mobileImpression?: 1 | 2 | 3 | 4 | 5;
  trustSignals: {
    showsRealPhotos: boolean;
    hasContactInfo: boolean;
    hasPolicies: boolean;
    hasSocialProof: boolean;
  };
  /** Concrete evidence strings, e.g. "hero image is a stretched stock photo". */
  datedDesignElements: string[];
  strengths: string[];
}

export interface WebsiteSignalData {
  design?: WebsiteDesignObservations;
  /** Table-stakes component — small weight next to design. */
  lighthouse?: { seo: number; bestPractices: number; accessibility: number };
  /** Still a flag, never scored. */
  pageSpeedScore?: number;
}

// ---------------------------------------------------------------------------
// Google Business Profile + price integrity
// ---------------------------------------------------------------------------

export interface BusinessProfileData {
  /** Absent = completeness could not be read (excluded from score, not zeroed). */
  completeness?: {
    hasHours: boolean;
    hasPhone: boolean;
    hasWebsite: boolean;
    hasDescription: boolean;
    categoryCorrect: boolean | 'unknown';
    photoCount: number | null;
  };
  /** NAP = name/address/phone consistency across platforms checked. */
  napConsistency?: {
    platformsChecked: number;
    consistent: number;
    mismatches: string[];
  };
  /** Direct-site price vs OTA price for the same room/date, when both were readable. */
  priceIntegrity?: {
    directPrice: number | null;
    otaMinPrice: number | null;
    currency: string;
    /** null = could not compare (one side unreadable) — never guessed. */
    directIsCheaperOrEqual: boolean | null;
    otaPlatform?: string;
  };
}

// ---------------------------------------------------------------------------
// Social
// ---------------------------------------------------------------------------

/** Baseline observations plus additive extended fields. */
export interface InstagramExtendedObservations extends InstagramObservations {
  followerCount?: number | null;
  lastPostISO?: string | null;
  apparentEngagement?: 'low' | 'moderate' | 'high' | 'unknown';
}

export interface SocialSignalData {
  instagram?: InstagramExtendedObservations;
}

// ---------------------------------------------------------------------------
// Threads (bonus signal)
// ---------------------------------------------------------------------------

export interface ThreadMention {
  source: 'reddit' | 'quora' | 'blog' | 'news' | 'other';
  url: string;
  sentiment: 'positive' | 'neutral' | 'negative' | 'mixed';
  snippet?: string;
}

export interface ThreadsData {
  /** Usually empty for individual hotels — that is the honest common case. */
  mentions: ThreadMention[];
}

// ---------------------------------------------------------------------------
// Normalized signals — the contract between acquisition and scoring
// ---------------------------------------------------------------------------

export interface SourceAttribution {
  /** e.g. 'google-places-api', 'lighthouse', 'vision:homepage-screenshot', 'scrape:google-reviews' */
  source: string;
  ok: boolean;
  /** Present when ok=false — why this source contributed nothing. */
  error?: string;
}

interface PillarSignalBase<K extends PillarKey, D> {
  pillar: K;
  data: D;
  collectedAt: string; // ISO
  version: AcquisitionVersion;
  /** Every source that was attempted for this pillar, including failures. */
  sources: SourceAttribution[];
}

export type ReviewsSignal = PillarSignalBase<'reviews', ReviewsData>;
export type WebsiteDesignSignal = PillarSignalBase<'websiteDesign', WebsiteSignalData>;
export type BusinessProfileSignal = PillarSignalBase<'businessProfile', BusinessProfileData>;
export type SocialSignal = PillarSignalBase<'social', SocialSignalData>;
export type ThreadsSignal = PillarSignalBase<'threads', ThreadsData>;

export type PillarSignal =
  | ReviewsSignal
  | WebsiteDesignSignal
  | BusinessProfileSignal
  | SocialSignal
  | ThreadsSignal;

/** A pillar that could not be assessed, and why. Shown in COVERAGE. */
export interface PillarFailure {
  pillar: PillarKey;
  reason: string;
  at: string; // ISO
}
