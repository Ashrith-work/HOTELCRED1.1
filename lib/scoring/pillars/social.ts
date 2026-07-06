// Social pillar. The core mapping reuses the BASELINE scoreInstagram()
// unchanged; extended fields (last post age, apparent engagement) apply
// ADDITIVE modifiers only when present — so baseline-shaped observations
// score IDENTICALLY to the baseline Social pillar.

import { scoreInstagram } from '@/lib/scoring/compute';
import type { SocialSignalData } from '@/types/pillars';
import type { SubScore } from '@/types/report';
import { clamp, type GapCandidate, type ScoredPillar } from './shared';

export function scoreSocialPillar(data: SocialSignalData, now: Date): ScoredPillar | null {
  if (!data.instagram) return null;
  const ig = data.instagram;

  const base = scoreInstagram(ig);
  let score = base.score;
  const flags = [...base.flags];
  const gaps: GapCandidate[] = [];
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  const subScores: SubScore[] = [
    {
      name: 'Instagram aesthetic / cohesion / branding (vision)',
      points: base.score,
      maxPoints: 100,
      evidence: `aesthetic ${ig.aestheticQuality}/5, cohesion ${ig.gridCohesion}/5, branding ${ig.branding}/5, cadence ${ig.postingCadence}`,
    },
  ];

  // --- Extended, additive modifiers (absent fields change nothing) ---
  if (ig.lastPostISO) {
    const days = Math.floor((now.getTime() - new Date(ig.lastPostISO).getTime()) / 86_400_000);
    if (days > 90 && ig.postingCadence !== 'inactive') {
      score = clamp(score - 10);
      flags.push('stale-account');
      weaknesses.push(`Last Instagram post is ${days} days old`);
      gaps.push({
        pillar: 'social',
        problem: `Instagram dormant for ${days} days`,
        impact: 'A dead feed suggests a property no longer worth photographing — guests notice',
        pillarPointsRecoverable: 10,
        fixable: true,
      });
    }
  }
  if (ig.apparentEngagement === 'low') {
    score = clamp(score - 5);
    flags.push('low-engagement');
  } else if (ig.apparentEngagement === 'high') {
    score = clamp(score + 5);
    strengths.push('Visibly high engagement on recent posts');
  }

  if (base.flags.includes('incomplete-bio')) {
    weaknesses.push('Instagram bio incomplete (missing location/booking link/contact)');
    gaps.push({
      pillar: 'social',
      problem: 'Incomplete Instagram bio',
      impact: 'The bio is the only clickable path from Instagram to a direct booking',
      pillarPointsRecoverable: 8,
      fixable: true,
    });
  }
  if (base.flags.includes('inactive-account') || base.flags.includes('sporadic-posting')) {
    weaknesses.push(`Posting cadence is ${ig.postingCadence}`);
    gaps.push({
      pillar: 'social',
      problem: `Instagram posting is ${ig.postingCadence}`,
      impact: 'Irregular posting undercuts the "alive and cared-for" impression social exists to create',
      pillarPointsRecoverable: ig.postingCadence === 'inactive' ? 20 : 8,
      fixable: true,
    });
  }
  if (ig.aestheticQuality >= 4 && ig.gridCohesion >= 4) {
    strengths.push('Cohesive, high-quality Instagram grid');
  }

  return {
    result: {
      pillar: 'social',
      assessed: true,
      score: Math.round(score),
      weight: 0,
      subScores,
      flags,
    },
    gaps,
    strengths,
    weaknesses,
  };
}
