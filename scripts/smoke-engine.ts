// Smoke: full engine over rich synthetic signals (all pillars present).
import { computeCredibility } from '../lib/scoring/engine';
import type { PillarSignal } from '../types/pillars';
const now = new Date('2026-07-01T00:00:00Z');
const iso = now.toISOString();
const sig = (pillar: string, data: unknown): PillarSignal => ({ pillar, data, version: 'manual', collectedAt: iso, sources: [{ source: 'test', ok: true }] } as PillarSignal);
const report = computeCredibility({
  version: 'manual', now,
  failures: [],
  signals: [
    sig('reviews', { otherPlatformsChecked: true, platforms: [
      { platform: 'google', rating: 4.3, reviewCount: 96, mostRecentReviewISO: '2026-06-25T00:00:00Z', ownerResponseRate: 0.3, sampleSize: 30 },
      { platform: 'tripadvisor', rating: 4.0, reviewCount: 41 } ],
      aspects: [ { aspect: 'service', mentions: 20, positive: 14, negative: 3 }, { aspect: 'rooms', mentions: 15, positive: 5, negative: 7 } ] }),
    sig('websiteDesign', { design: { overallPolish: 3, professionalism: 3, imageQuality: 4, bespokeVsTemplate: 'customized-template', bookingCta: 'visible', bookingEngine: 'third-party-redirect', mobileImpression: 2, trustSignals: { showsRealPhotos: true, hasContactInfo: true, hasPolicies: false, hasSocialProof: false }, datedDesignElements: ['carousel with stretched photos'], strengths: [] }, lighthouse: { seo: 82, bestPractices: 75, accessibility: 68 }, pageSpeedScore: 41 }),
    sig('businessProfile', { completeness: { hasHours: true, hasPhone: true, hasWebsite: true, hasDescription: false, categoryCorrect: true, photoCount: 34 }, priceIntegrity: { directPrice: 5400, otaMinPrice: 4900, currency: 'INR', directIsCheaperOrEqual: false, otaPlatform: 'booking' } }),
    sig('social', { instagram: { aestheticQuality: 4, gridCohesion: 4, branding: 3, bioComplete: false, postingCadence: 'sporadic', lastPostISO: '2026-02-01', apparentEngagement: 'low' } }),
    sig('threads', { mentions: [ { source: 'reddit', url: 'https://reddit.com/x', sentiment: 'positive', snippet: 'loved it' } ] }),
  ],
});
console.log(JSON.stringify({ overall: report.overall, potential: report.potential, coverage: report.coverage.assessed + '/' + report.coverage.total, bonus: report.bonus, pillarScores: report.pillars.map(p => p.pillar + '=' + (p.assessed ? p.score : 'n/a')), topFixes: report.fixes.slice(0, 5).map(f => `#${f.rank} ${f.problem} (+${f.estimatedPointGain})`) }, null, 2));
