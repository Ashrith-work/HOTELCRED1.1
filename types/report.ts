// Extended report types (ADDITIVE — the baseline ScoreBreakdown in types/index.ts
// is untouched and still produced by the baseline engine).

import type { AcquisitionVersion, PillarKey } from './pillars';

export interface SubScore {
  name: string;
  points: number;
  maxPoints: number;
  /** Concrete evidence backing the points, e.g. "4.6★ across 182 reviews". */
  evidence?: string;
}

export interface PillarResult {
  pillar: PillarKey;
  assessed: boolean;
  /** 0–100. Present ONLY when assessed — never fabricated for missing data. */
  score?: number;
  /** Weight used when folding into the overall (0 if not assessed). */
  weight: number;
  subScores?: SubScore[];
  flags: string[];
  notAssessedReason?: string;
}

export interface RankedFix {
  rank: number;
  pillar: PillarKey;
  /** The concrete problem, specific to this hotel. */
  problem: string;
  /** Why it matters for credibility / direct bookings. */
  impact: string;
  /** Overall points recoverable if fixed — drives POTENTIAL score. */
  estimatedPointGain: number;
}

export interface CoverageDetail {
  pillar: PillarKey;
  assessed: boolean;
  reason?: string;
}

export interface CredibilityReport {
  /** 0–100, computed from assessed pillars only. */
  overall: number;
  /** Score if all identified, fixable gaps were closed. */
  potential: number;
  pillars: PillarResult[];
  strengths: string[];
  weaknesses: string[];
  fixes: RankedFix[];
  /** Shown prominently: a partial score must read as partial. */
  coverage: { assessed: number; total: number; details: CoverageDetail[] };
  version: AcquisitionVersion;
  generatedAt: string;
  /** Threads bonus is additive on top of the pillar-weighted overall (max +3). */
  bonus?: { points: number; note: string };
}
