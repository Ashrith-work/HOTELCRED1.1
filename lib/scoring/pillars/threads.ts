// Threads (Reddit/Quora/blogs) — BONUS signal only, never a core pillar.
// Empty is the honest common case: "no significant independent discussion
// found" — no score is invented.

import type { ThreadsData } from '@/types/pillars';

export interface ThreadsAssessment {
  /** +0..+3 on the overall. */
  bonusPoints: number;
  note: string;
  flags: string[];
  strengths: string[];
  weaknesses: string[];
}

export function assessThreads(data: ThreadsData): ThreadsAssessment {
  if (data.mentions.length === 0) {
    return {
      bonusPoints: 0,
      note: 'No significant independent discussion found (common for individual hotels).',
      flags: [],
      strengths: [],
      weaknesses: [],
    };
  }

  const positive = data.mentions.filter((m) => m.sentiment === 'positive').length;
  const negative = data.mentions.filter((m) => m.sentiment === 'negative').length;

  const flags: string[] = [];
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  let bonus = Math.min(positive, 3);
  if (negative > 0) {
    bonus = Math.max(0, bonus - negative);
    flags.push('negative-press-found');
    weaknesses.push(
      `${negative} negative independent mention(s) found (${data.mentions
        .filter((m) => m.sentiment === 'negative')
        .map((m) => m.source)
        .join(', ')}) — see report evidence for URLs`
    );
  }
  if (positive > 0) {
    strengths.push(`${positive} positive independent mention(s) on Reddit/blogs — rare, strong credibility signal`);
  }

  return {
    bonusPoints: bonus,
    note: `${data.mentions.length} independent mention(s): ${positive} positive, ${negative} negative.`,
    flags,
    strengths,
    weaknesses,
  };
}
