// Website pillar: DESIGN is the dominant signal (80 pts, from vision
// observations); Lighthouse is table stakes (20 pts, reusing the baseline
// scoreWebsite unchanged). Page speed stays a flag, never scored.
//
// Deliberately stricter than Lighthouse: a genuinely mediocre site should
// land 40–55 overall, a strong one 75–90 (calibration against labeled
// examples is a required human step — see HUMAN_VALIDATION.md).

import { scoreWebsite } from '@/lib/scoring/compute';
import type { WebsiteSignalData } from '@/types/pillars';
import type { SubScore } from '@/types/report';
import { clamp, normalizeSubScores, type GapCandidate, type ScoredPillar } from './shared';

const BESPOKE_PTS = { 'clearly-template': 0, 'customized-template': 5, bespoke: 9 } as const;
const CTA_PTS = { 'none-found': 0, 'hard-to-find': 2, visible: 5, prominent: 7 } as const;
const ENGINE_PTS = { none: 0, 'third-party-redirect': 4, integrated: 8 } as const;

export function scoreWebsiteDesignPillar(data: WebsiteSignalData): ScoredPillar | null {
  const subScores: SubScore[] = [];
  const gaps: GapCandidate[] = [];
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const flags: string[] = [];

  // --- Design (vision observations → deterministic points), 80 pts ---
  if (data.design) {
    const d = data.design;
    let pts =
      (d.overallPolish - 1) * 7 + // 0–28
      (d.professionalism - 1) * 4 + // 0–16
      (d.imageQuality - 1) * 3 + // 0–12
      BESPOKE_PTS[d.bespokeVsTemplate] + // 0–9
      CTA_PTS[d.bookingCta] + // 0–7
      ENGINE_PTS[d.bookingEngine]; // 0–8

    const missingTrust: string[] = [];
    if (!d.trustSignals.showsRealPhotos) missingTrust.push('real property photos');
    if (!d.trustSignals.hasContactInfo) missingTrust.push('contact info');
    if (!d.trustSignals.hasPolicies) missingTrust.push('policies (cancellation/privacy)');
    if (!d.trustSignals.hasSocialProof) missingTrust.push('social proof');
    pts -= missingTrust.length * 3;

    if (typeof d.mobileImpression === 'number' && d.mobileImpression <= 2) {
      pts -= 6;
      flags.push('poor-mobile-experience');
      weaknesses.push('Site makes a poor impression on mobile — where most hotel research happens');
      gaps.push({
        pillar: 'websiteDesign',
        problem: 'Poor mobile experience',
        impact: 'Most direct-booking research is on a phone; a broken mobile impression sends guests to the OTA app',
        pillarPointsRecoverable: 6,
        fixable: true,
      });
    }
    if (typeof d.checkoutSteps === 'number' && d.checkoutSteps >= 4) {
      pts -= 4;
      flags.push('high-checkout-friction');
      gaps.push({
        pillar: 'websiteDesign',
        problem: `Booking checkout takes ${d.checkoutSteps} steps`,
        impact: 'Every extra step loses bookers to the 2-tap OTA checkout they already trust',
        pillarPointsRecoverable: 4,
        fixable: true,
      });
    }

    pts = clamp(pts, 0, 80);
    subScores.push({
      name: 'Visual design & booking UX (vision)',
      points: Math.round(pts * 10) / 10,
      maxPoints: 80,
      evidence: `polish ${d.overallPolish}/5, ${d.bespokeVsTemplate}, booking CTA ${d.bookingCta}, engine ${d.bookingEngine}`,
    });

    if (d.bespokeVsTemplate === 'clearly-template') {
      weaknesses.push('Website is recognizably an unmodified template — undermines the "established hotel" impression');
      gaps.push({
        pillar: 'websiteDesign',
        problem: 'Unmodified template website',
        impact: 'A generic site reads as a generic property; guests default to the OTA listing instead',
        pillarPointsRecoverable: 9,
        fixable: true,
      });
    }
    if (d.bookingCta === 'none-found' || d.bookingCta === 'hard-to-find') {
      weaknesses.push('Booking call-to-action is missing or hard to find on the homepage');
      gaps.push({
        pillar: 'websiteDesign',
        problem: 'No prominent "Book now" path on the homepage',
        impact: 'Direct bookings die when the booking path is not obvious within seconds',
        pillarPointsRecoverable: 7 - CTA_PTS[d.bookingCta],
        fixable: true,
      });
    }
    if (d.bookingEngine === 'none') {
      weaknesses.push('No online booking engine — guests are forced to OTAs to book at all');
      gaps.push({
        pillar: 'websiteDesign',
        problem: 'No integrated booking engine',
        impact: 'Without direct booking capability, every commission-free booking is impossible',
        pillarPointsRecoverable: 8,
        fixable: true,
      });
    }
    if (missingTrust.length > 0) {
      weaknesses.push(`Missing trust signals on site: ${missingTrust.join(', ')}`);
      gaps.push({
        pillar: 'websiteDesign',
        problem: `Missing trust signals: ${missingTrust.join(', ')}`,
        impact: 'Guests paying direct need more reassurance than on an OTA — absent trust signals break that',
        pillarPointsRecoverable: missingTrust.length * 3,
        fixable: true,
      });
    }
    if (d.overallPolish >= 4 && d.bespokeVsTemplate === 'bespoke') {
      strengths.push('Distinctive, polished website design — reads as an established, cared-for property');
    }
    if (d.bookingCta === 'prominent' && d.bookingEngine === 'integrated') {
      strengths.push('Clear, integrated direct-booking path from the homepage');
    }
    for (const s of d.strengths) strengths.push(s);
    for (const w of d.datedDesignElements) weaknesses.push(`Dated design element: ${w}`);
  }

  // --- Lighthouse table stakes (baseline-identical component), 20 pts ---
  if (data.lighthouse) {
    const base = scoreWebsite({ lighthouse: data.lighthouse, pageSpeedScore: data.pageSpeedScore });
    flags.push(...base.flags);
    subScores.push({
      name: 'Technical health (Lighthouse SEO / Best Practices / Accessibility)',
      points: Math.round((base.score / 100) * 20 * 10) / 10,
      maxPoints: 20,
      evidence: `SEO ${data.lighthouse.seo}, Best Practices ${data.lighthouse.bestPractices}, Accessibility ${data.lighthouse.accessibility}`,
    });
    if (base.score < 60) {
      weaknesses.push('Weak technical SEO/accessibility basics');
      gaps.push({
        pillar: 'websiteDesign',
        problem: 'Lighthouse technical scores below 60',
        impact: 'Weak SEO basics mean the hotel loses the brand-name search to OTA listings',
        pillarPointsRecoverable: 20 - (base.score / 100) * 20,
        fixable: true,
      });
    }
    if (base.flags.includes('slow-page-speed')) {
      weaknesses.push('Slow page load (flagged, not scored) — hurts both UX and Google ranking');
    }
  }

  if (subScores.length === 0) return null;

  return {
    result: {
      pillar: 'websiteDesign',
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
