// Website design & UX pillar — screenshot + vision, SAME method both versions.
// Pipeline: render screenshots → vision model returns typed observations →
// deterministic code (lib/scoring/pillars/website-design.ts) maps to points.
// Lighthouse rides along as the table-stakes component (API fetch, cheap).
//
// Manual runs: if headless capture fails (blocked / no browser), the human is
// asked to upload a screenshot via the interaction bridge instead.

import type { HotelRef } from '@/types';
import type { SourceAttribution, WebsiteDesignSignal } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { runLighthouse } from '../api/lighthouse';
import { observeWithVision, OBSERVER_PREAMBLE } from './anthropic';
import { captureWebsiteScreenshots, type ScreenshotSet } from './screenshot';
import { validateWebsiteDesign } from './validators';

const DESIGN_SCHEMA_PROMPT = `Observe the hotel-website screenshot(s) and return JSON:
{
  "overallPolish": 1-5,            // visual design quality of the page as a whole
  "professionalism": 1-5,          // does it read as a professionally run property
  "imageQuality": 1-5,             // photography quality (stock/stretched/low-res = low)
  "bespokeVsTemplate": "clearly-template" | "customized-template" | "bespoke",
  "bookingCta": "none-found" | "hard-to-find" | "visible" | "prominent",
  "bookingEngine": "none" | "third-party-redirect" | "integrated",  // from the booking page if provided, else best evidence on homepage
  "checkoutSteps": integer >= 1,   // OMIT unless a booking flow screenshot shows it
  "mobileImpression": 1-5,         // OMIT unless a mobile screenshot is provided
  "trustSignals": {
    "showsRealPhotos": boolean,    // real property photos vs stock imagery
    "hasContactInfo": boolean,
    "hasPolicies": boolean,        // cancellation/privacy/T&C visible or linked
    "hasSocialProof": boolean      // guest quotes, ratings badges, press logos
  },
  "datedDesignElements": ["specific evidence strings"],
  "strengths": ["specific evidence strings"]
}
Be strict: an unremarkable, dated or generic site is a 2-3, not a 4.`;

async function observeDesign(shots: ScreenshotSet) {
  const images = [
    { base64: shots.desktopBase64, mediaType: 'image/png' as const, label: 'homepage desktop' },
  ];
  if (shots.mobileBase64) {
    images.push({ base64: shots.mobileBase64, mediaType: 'image/png', label: 'homepage mobile' });
  }
  if (shots.bookingBase64) {
    images.push({ base64: shots.bookingBase64, mediaType: 'image/png', label: 'booking page' });
  }
  return observeWithVision({
    system: OBSERVER_PREAMBLE,
    userText: DESIGN_SCHEMA_PROMPT,
    images,
    validate: validateWebsiteDesign,
  });
}

function makeSource(version: 'api' | 'manual'): PillarDataSource<WebsiteDesignSignal> {
  return {
    pillar: 'websiteDesign',
    version,
    label: 'Website design & UX — screenshot + vision (+ Lighthouse)',

    async collect(hotel: HotelRef, ctx: CollectContext): Promise<WebsiteDesignSignal | null> {
      if (!hotel.websiteUrl) {
        ctx.log('Website design: hotel has no website URL — not assessed');
        return null;
      }
      const sources: SourceAttribution[] = [];

      // --- Screenshots: headless first; manual fallback = human upload ---
      let shots: ScreenshotSet | null = null;
      const captured = await captureWebsiteScreenshots(hotel.websiteUrl);
      if (captured.ok) {
        shots = captured.shots;
        sources.push({ source: 'screenshot:headless', ok: true });
      } else {
        sources.push({ source: 'screenshot:headless', ok: false, error: captured.error });
        ctx.log(`Headless capture failed: ${captured.error}`);
        if (version === 'manual' && ctx.interaction) {
          const resp = await ctx.interaction.request({
            kind: 'screenshot-upload',
            pillar: 'websiteDesign',
            instructions: `Automatic capture of ${hotel.websiteUrl} failed. Open the homepage in your browser and upload a full-window screenshot (PNG).`,
          });
          if (resp.payload) {
            shots = { desktopBase64: resp.payload };
            sources.push({ source: 'screenshot:human-upload', ok: true });
          } else {
            sources.push({ source: 'screenshot:human-upload', ok: false, error: 'no screenshot supplied' });
          }
        }
      }

      // --- Vision observations (only if we actually have a screenshot) ---
      let design;
      if (shots) {
        const obs = await observeDesign(shots);
        if (obs.ok) {
          design = obs.observations;
          sources.push({ source: 'vision:website-design', ok: true });
          ctx.log(`Design observed: polish ${design.overallPolish}/5, ${design.bespokeVsTemplate}`);
        } else {
          sources.push({ source: 'vision:website-design', ok: false, error: obs.error });
          ctx.log(`Vision observation failed: ${obs.error}`);
        }
      }

      // --- Lighthouse (table stakes; same official API both versions) ---
      let lighthouse;
      let pageSpeedScore: number | undefined;
      const lh = await runLighthouse(hotel.websiteUrl);
      if (lh.ok) {
        lighthouse = {
          seo: lh.result.seo,
          bestPractices: lh.result.bestPractices,
          accessibility: lh.result.accessibility,
        };
        pageSpeedScore = lh.result.performance;
        sources.push({ source: 'pagespeed-insights', ok: true });
      } else {
        sources.push({ source: 'pagespeed-insights', ok: false, error: lh.error });
        ctx.log(`Lighthouse failed: ${lh.error}`);
      }

      if (!design && !lighthouse) {
        ctx.log('Website design: no component yielded data — not assessed');
        return null;
      }

      return {
        pillar: 'websiteDesign',
        version,
        collectedAt: new Date().toISOString(),
        sources,
        data: { design, lighthouse, pageSpeedScore },
      };
    },
  };
}

export const websiteDesignApiSource = makeSource('api');
export const websiteDesignManualSource = makeSource('manual');
