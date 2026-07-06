// Shared internals for the extended pillar scorers.
//
// Availability-normalized scoring: a pillar's score is
//   (points earned across AVAILABLE sub-components) / (their combined max) * 100.
// Sub-components whose data was not collected are excluded from the
// denominator instead of silently scoring 0 — missing data must never
// masquerade as bad data (or vice versa).

import type { PillarKey } from '@/types/pillars';
import type { PillarResult, SubScore } from '@/types/report';

export interface GapCandidate {
  pillar: PillarKey;
  problem: string;
  impact: string;
  /** Points recoverable on the PILLAR's 0–100 scale. Engine rescales to overall. */
  pillarPointsRecoverable: number;
  /** Only fixable gaps feed the POTENTIAL score (a low rating is not "fixable" overnight). */
  fixable: boolean;
}

export interface ScoredPillar {
  result: PillarResult;
  gaps: GapCandidate[];
  strengths: string[];
  weaknesses: string[];
}

export const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

/** Fold available sub-scores into a 0–100 pillar score. */
export function normalizeSubScores(subScores: SubScore[]): number {
  const max = subScores.reduce((s, x) => s + x.maxPoints, 0);
  if (max === 0) return 0;
  const pts = subScores.reduce((s, x) => s + x.points, 0);
  return Math.round(clamp((pts / max) * 100));
}
