// Google Business Profile + price integrity pillar.
// Availability-normalized: NAP and price components are excluded (not zeroed)
// when they could not be checked.

import type { BusinessProfileData } from '@/types/pillars';
import type { SubScore } from '@/types/report';
import { normalizeSubScores, type GapCandidate, type ScoredPillar } from './shared';

export function scoreBusinessProfilePillar(data: BusinessProfileData): ScoredPillar | null {
  const subScores: SubScore[] = [];
  const gaps: GapCandidate[] = [];
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const flags: string[] = [];

  // --- Profile completeness, up to 50 pts (absent = excluded, not zeroed) ---
  let compPts = 0;
  let compMax = 0;
  const missing: string[] = [];
  const c = data.completeness;
  if (c) {
    const boolItem = (present: boolean, pts: number, label: string) => {
      compMax += pts;
      if (present) compPts += pts;
      else missing.push(label);
    };
    boolItem(c.hasHours, 8, 'opening hours');
    boolItem(c.hasPhone, 8, 'phone number');
    boolItem(c.hasWebsite, 10, 'website link');
    boolItem(c.hasDescription, 8, 'business description');
    if (c.categoryCorrect !== 'unknown') {
      compMax += 6;
      if (c.categoryCorrect) compPts += 6;
      else {
        missing.push('correct category');
        flags.push('wrong-gbp-category');
      }
    }
    if (c.photoCount !== null) {
      compMax += 10;
      const p = c.photoCount;
      compPts += p >= 50 ? 10 : p >= 20 ? 8 : p >= 10 ? 5 : p >= 1 ? 2 : 0;
      if (p < 10) {
        weaknesses.push(`Only ${p} photos on the Google Business Profile`);
        gaps.push({
          pillar: 'businessProfile',
          problem: `Sparse GBP photos (${p})`,
          impact: 'The GBP photo grid is the first visual impression in Maps — sparse photos read as a marginal property',
          pillarPointsRecoverable: 10 - (p >= 20 ? 8 : p >= 10 ? 5 : p >= 1 ? 2 : 0),
          fixable: true,
        });
      }
    }
  }
  if (compMax > 0) {
    subScores.push({
      name: 'Profile completeness',
      points: compPts,
      maxPoints: compMax,
      evidence: missing.length > 0 ? `missing: ${missing.join(', ')}` : 'all checked fields present',
    });
    if (missing.length > 0) {
      weaknesses.push(`Google Business Profile missing: ${missing.join(', ')}`);
      gaps.push({
        pillar: 'businessProfile',
        problem: `Incomplete GBP (missing ${missing.join(', ')})`,
        impact: 'Incomplete profiles rank lower in Maps and look less legitimate than OTA listings',
        pillarPointsRecoverable: compMax - compPts,
        fixable: true,
      });
    } else {
      strengths.push('Google Business Profile fully filled out');
    }
  }

  // --- NAP consistency, up to 25 pts ---
  if (data.napConsistency && data.napConsistency.platformsChecked > 0) {
    const n = data.napConsistency;
    const ratio = n.consistent / n.platformsChecked;
    const pts = ratio >= 1 ? 25 : ratio >= 0.75 ? 18 : ratio >= 0.5 ? 10 : 4;
    subScores.push({
      name: 'NAP consistency (name / address / phone)',
      points: pts,
      maxPoints: 25,
      evidence: `${n.consistent}/${n.platformsChecked} platforms consistent${n.mismatches.length ? `; mismatches: ${n.mismatches.join('; ')}` : ''}`,
    });
    if (ratio < 1) {
      flags.push('nap-inconsistency');
      weaknesses.push(`Name/address/phone differs across platforms (${n.mismatches.join('; ') || 'see details'})`);
      gaps.push({
        pillar: 'businessProfile',
        problem: 'Inconsistent NAP across platforms',
        impact: 'Conflicting contact details make guests doubt which listing is real — and hurt local SEO',
        pillarPointsRecoverable: 25 - pts,
        fixable: true,
      });
    } else {
      strengths.push('Contact details consistent everywhere they were checked');
    }
  }

  // --- Price integrity (direct vs OTA), up to 25 pts ---
  if (data.priceIntegrity && data.priceIntegrity.directIsCheaperOrEqual !== null) {
    const p = data.priceIntegrity;
    const ok = p.directIsCheaperOrEqual === true;
    subScores.push({
      name: 'Price integrity (direct vs OTA)',
      points: ok ? 25 : 5,
      maxPoints: 25,
      evidence: `direct ${p.directPrice ?? '?'} ${p.currency} vs OTA ${p.otaMinPrice ?? '?'} ${p.currency}${p.otaPlatform ? ` (${p.otaPlatform})` : ''}`,
    });
    if (!ok) {
      flags.push('direct-pricier-than-ota');
      weaknesses.push('Direct-site price is HIGHER than the OTA price for the same room');
      gaps.push({
        pillar: 'businessProfile',
        problem: 'Direct price undercut by OTA',
        impact: 'A guest who finds direct pricier never books direct again — the single fastest trust breaker',
        pillarPointsRecoverable: 20,
        fixable: true,
      });
    } else {
      strengths.push('Direct price matches or beats OTA — best-rate promise holds');
    }
  }

  if (subScores.length === 0) return null;

  return {
    result: {
      pillar: 'businessProfile',
      assessed: true,
      score: normalizeSubScores(subScores),
      weight: 0,
      subScores,
      flags,
    },
    gaps,
    strengths,
    weaknesses,
  };
}
