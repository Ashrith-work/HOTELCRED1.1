// Extended, version-agnostic scoring core.
// Input: normalized PillarSignals (from EITHER acquisition version) +
// failures. Output: full CredibilityReport. Fully deterministic.
//
// Backward compatibility: the baseline engine (lib/scoring/compute.ts) is
// untouched, and this engine REUSES its exported functions for the baseline
// sub-signals, so existing pillars score identically (proved by
// scripts/regression-scoring.ts).

import type {
  AcquisitionVersion,
  PillarFailure,
  PillarKey,
  PillarSignal,
} from '@/types/pillars';
import type { CoverageDetail, CredibilityReport, PillarResult, RankedFix } from '@/types/report';
import { scoreReviewsPillar } from './pillars/reviews';
import { scoreWebsiteDesignPillar } from './pillars/website-design';
import { scoreBusinessProfilePillar } from './pillars/business-profile';
import { scoreSocialPillar } from './pillars/social';
import { assessThreads, type ThreadsAssessment } from './pillars/threads';
import type { ScoredPillar } from './pillars/shared';

/** Core pillar weights. Threads is a bonus, never weighted. */
export const CORE_PILLAR_WEIGHTS: Record<Exclude<PillarKey, 'threads'>, number> = {
  reviews: 35,
  websiteDesign: 25,
  businessProfile: 20,
  social: 20,
};

const CORE_PILLARS: Exclude<PillarKey, 'threads'>[] = [
  'reviews',
  'websiteDesign',
  'businessProfile',
  'social',
];

export interface EngineInput {
  signals: PillarSignal[];
  failures: PillarFailure[];
  version: AcquisitionVersion;
  now?: Date;
}

export function computeCredibility(input: EngineInput): CredibilityReport {
  const now = input.now ?? new Date();
  const scored = new Map<PillarKey, ScoredPillar>();
  let threads: ThreadsAssessment | null = null;
  let threadsCollected = false;

  for (const signal of input.signals) {
    switch (signal.pillar) {
      case 'reviews': {
        const s = scoreReviewsPillar(signal.data, now);
        if (s) scored.set('reviews', s);
        break;
      }
      case 'websiteDesign': {
        const s = scoreWebsiteDesignPillar(signal.data);
        if (s) scored.set('websiteDesign', s);
        break;
      }
      case 'businessProfile': {
        const s = scoreBusinessProfilePillar(signal.data);
        if (s) scored.set('businessProfile', s);
        break;
      }
      case 'social': {
        const s = scoreSocialPillar(signal.data, now);
        if (s) scored.set('social', s);
        break;
      }
      case 'threads': {
        threadsCollected = true;
        threads = assessThreads(signal.data);
        break;
      }
    }
  }

  // --- Fold core pillars into the overall (normalized over assessed only) ---
  const failureByPillar = new Map(input.failures.map((f) => [f.pillar, f.reason]));
  const pillars: PillarResult[] = [];
  const coverage: CoverageDetail[] = [];
  let weightSum = 0;
  let weighted = 0;

  for (const key of CORE_PILLARS) {
    const s = scored.get(key);
    if (s && typeof s.result.score === 'number') {
      const weight = CORE_PILLAR_WEIGHTS[key];
      weightSum += weight;
      weighted += s.result.score * weight;
      pillars.push({ ...s.result, weight });
      coverage.push({ pillar: key, assessed: true });
    } else {
      const reason =
        failureByPillar.get(key) ??
        'No usable data collected for this pillar — not assessed (never scored from absent data).';
      pillars.push({
        pillar: key,
        assessed: false,
        weight: 0,
        flags: [],
        notAssessedReason: reason,
      });
      coverage.push({ pillar: key, assessed: false, reason });
    }
  }

  const baseOverall = weightSum === 0 ? 0 : Math.round(weighted / weightSum);

  // --- Threads bonus (informational; +0..+3) ---
  let bonus: CredibilityReport['bonus'];
  if (threadsCollected && threads) {
    bonus = { points: threads.bonusPoints, note: threads.note };
    coverage.push({ pillar: 'threads', assessed: true, reason: threads.note });
  } else {
    const reason = failureByPillar.get('threads') ?? 'Independent-mention search not run.';
    coverage.push({ pillar: 'threads', assessed: false, reason });
  }
  const overall = Math.min(100, baseOverall + (bonus?.points ?? 0));

  // --- Strengths / weaknesses / ranked fixes ---
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const fixCandidates: { pillar: PillarKey; problem: string; impact: string; gain: number }[] = [];

  scored.forEach((s, key) => {
    strengths.push(...s.strengths);
    weaknesses.push(...s.weaknesses);
    if (key === 'threads') return;
    const weight = CORE_PILLAR_WEIGHTS[key as Exclude<PillarKey, 'threads'>];
    for (const gap of s.gaps) {
      if (!gap.fixable) continue;
      // pillar-scale points → overall-scale points
      const gain = weightSum === 0 ? 0 : (gap.pillarPointsRecoverable * weight) / weightSum;
      fixCandidates.push({ pillar: gap.pillar, problem: gap.problem, impact: gap.impact, gain });
    }
  });
  if (threads) {
    strengths.push(...threads.strengths);
    weaknesses.push(...threads.weaknesses);
  }

  fixCandidates.sort((a, b) => b.gain - a.gain);
  const fixes: RankedFix[] = fixCandidates.map((f, i) => ({
    rank: i + 1,
    pillar: f.pillar,
    problem: f.problem,
    impact: f.impact,
    estimatedPointGain: Math.round(f.gain * 10) / 10,
  }));

  const potential = Math.min(
    100,
    Math.round(overall + fixCandidates.reduce((s, f) => s + f.gain, 0))
  );

  const assessedCount = coverage.filter((c) => c.pillar !== 'threads' && c.assessed).length;

  return {
    overall,
    potential,
    pillars,
    strengths,
    weaknesses,
    fixes,
    coverage: { assessed: assessedCount, total: CORE_PILLARS.length, details: coverage },
    version: input.version,
    generatedAt: now.toISOString(),
    bonus,
  };
}
