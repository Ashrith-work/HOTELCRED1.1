// REGRESSION CHECK (Stage 1).
// A) The untouched baseline engine still reproduces the exact score snapshot
//    captured on `main` (scripts/fixtures/baseline-score.json).
// B) The NEW extended engine, fed baseline-shaped data only, produces pillar
//    scores identical to the baseline pillars (reviews↔reputation,
//    websiteDesign↔website, social↔social).
// Exits non-zero on any mismatch.

import { readFileSync } from 'fs';
import { join } from 'path';
import { computeScore } from '../lib/scoring/compute';
import { computeCredibility } from '../lib/scoring/engine';
import { DEMO_INPUT, DEMO_NOW } from '../lib/demo-data';
import type { PillarSignal } from '../types/pillars';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`PASS  ${name}`);
  } else {
    failures++;
    console.error(`FAIL  ${name}\n  expected: ${e}\n  actual:   ${a}`);
  }
}

// ---- A: baseline engine vs main fixture ----
const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'baseline-score.json'), 'utf8').replace(/^﻿/, '')
);
const baselineNow = computeScore(DEMO_INPUT, DEMO_NOW);
check('A: baseline engine output identical to main fixture', baselineNow, fixture);

// ---- B: extended engine on baseline-shaped data ----
const rep = DEMO_INPUT.reputation!;
const web = DEMO_INPUT.website!;
const ig = DEMO_INPUT.social!.instagram!;

const signals: PillarSignal[] = [
  {
    pillar: 'reviews',
    version: 'api',
    collectedAt: DEMO_NOW.toISOString(),
    sources: [{ source: 'test', ok: true }],
    data: {
      platforms: [
        {
          platform: 'google',
          rating: rep.rating,
          reviewCount: rep.reviewCount,
          mostRecentReviewISO: rep.mostRecentReviewISO,
        },
      ],
      // baseline-shaped: no other platforms checked, no aspects, no response rate
    },
  },
  {
    pillar: 'websiteDesign',
    version: 'api',
    collectedAt: DEMO_NOW.toISOString(),
    sources: [{ source: 'test', ok: true }],
    data: { lighthouse: web.lighthouse, pageSpeedScore: web.pageSpeedScore },
  },
  {
    pillar: 'social',
    version: 'api',
    collectedAt: DEMO_NOW.toISOString(),
    sources: [{ source: 'test', ok: true }],
    data: { instagram: { ...ig } }, // no extended fields
  },
];

const report = computeCredibility({ signals, failures: [], version: 'api', now: DEMO_NOW });
const byPillar = new Map(report.pillars.map((p) => [p.pillar, p]));

const baseByPillar = new Map(fixture.pillars.map((p: { pillar: string; score: number }) => [p.pillar, p.score]));

check(
  'B: reviews pillar (google-only) == baseline reputation score',
  byPillar.get('reviews')?.score,
  baseByPillar.get('reputation')
);
check(
  'B: websiteDesign pillar (lighthouse-only) == baseline website score',
  byPillar.get('websiteDesign')?.score,
  baseByPillar.get('website')
);
check(
  'B: social pillar (baseline observations) == baseline social score',
  byPillar.get('social')?.score,
  baseByPillar.get('social')
);
check('B: businessProfile honestly not assessed', byPillar.get('businessProfile')?.assessed, false);
check('B: coverage 3 of 4 core pillars', report.coverage, {
  ...report.coverage,
  assessed: 3,
  total: 4,
});
check('B: flags preserved (slow-page-speed on websiteDesign)',
  byPillar.get('websiteDesign')?.flags.includes('slow-page-speed'), true);

if (failures > 0) {
  console.error(`\n${failures} regression check(s) FAILED`);
  process.exit(1);
}
console.log('\nAll regression checks passed.');
