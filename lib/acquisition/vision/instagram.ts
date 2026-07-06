// Social / Instagram pillar — reuses the existing grader pattern:
// profile screenshot → typed observations → deterministic scoring.
//
// Version A: Instagram Graph API stub for exact fields (follower count, last
// post) when connected; screenshot-vision fallback for the grid observations.
// Version B: screenshot-vision of the public profile; if headless capture is
// blocked (IG frequently walls logged-out views), the human uploads a
// screenshot via the interaction bridge.

import type { HotelRef } from '@/types';
import type { SocialSignal, SourceAttribution } from '@/types/pillars';
import type { CollectContext, PillarDataSource } from '../types';
import { fetchInstagramGraph } from '../api/stubs';
import { observeWithVision, OBSERVER_PREAMBLE } from './anthropic';
import { capturePageScreenshot } from './screenshot';
import { validateInstagram } from './validators';

const IG_SCHEMA_PROMPT = `Observe the Instagram profile screenshot and return JSON:
{
  "aestheticQuality": 1-5,     // photo quality across the visible grid
  "gridCohesion": 1-5,         // does the grid read as one deliberate feed
  "branding": 1-5,             // recognizable identity (logo, tone, consistency)
  "bioComplete": boolean,      // name, location, link, contact present
  "postingCadence": "inactive" | "sporadic" | "regular" | "frequent",  // judge from visible dates if shown; if not visible use "sporadic" only with evidence, else "regular"
  "followerCount": number,     // OMIT if not readable in the screenshot
  "lastPostISO": "YYYY-MM-DD", // OMIT if no post dates are visible
  "apparentEngagement": "low" | "moderate" | "high" | "unknown"  // from visible like/comment counts; "unknown" if none visible
}
Be strict: a phone-camera feed with no consistent style is a 2, not a 3.`;

function makeSource(version: 'api' | 'manual'): PillarDataSource<SocialSignal> {
  return {
    pillar: 'social',
    version,
    label:
      version === 'api'
        ? 'Instagram — Graph API (stub) + screenshot vision'
        : 'Instagram — screenshot vision (human-assisted)',

    async collect(hotel: HotelRef, ctx: CollectContext): Promise<SocialSignal | null> {
      if (!hotel.instagramHandle) {
        ctx.log('Social: no Instagram handle — not assessed');
        return null;
      }
      const sources: SourceAttribution[] = [];
      const profileUrl = `https://www.instagram.com/${hotel.instagramHandle.replace(/^@/, '')}/`;

      // --- Graph API exact fields (Version A, gated stub) ---
      let graphFollowers: number | undefined;
      let graphLastPost: string | undefined;
      if (version === 'api') {
        const graph = await fetchInstagramGraph(hotel.instagramHandle);
        if (graph.available) {
          graphFollowers = graph.followerCount;
          graphLastPost = graph.lastPostISO;
          sources.push({ source: 'instagram-graph-api', ok: true });
        } else {
          sources.push({ source: 'instagram-graph-api', ok: false, error: graph.reason });
        }
      }

      // --- Profile screenshot: headless attempt, then human upload (manual) ---
      let screenshotBase64: string | null = null;
      const shot = await capturePageScreenshot(profileUrl, { width: 1200, height: 1400 });
      if (shot.ok) {
        screenshotBase64 = shot.base64;
        sources.push({ source: 'screenshot:headless', ok: true });
      } else {
        sources.push({ source: 'screenshot:headless', ok: false, error: shot.error });
        ctx.log(`IG headless capture failed (expected — IG walls logged-out views): ${shot.error}`);
        if (version === 'manual' && ctx.interaction) {
          const resp = await ctx.interaction.request({
            kind: 'screenshot-upload',
            pillar: 'social',
            instructions: `Open ${profileUrl} while logged in, and upload a screenshot showing the bio and the top of the grid (PNG).`,
          });
          if (resp.payload) {
            screenshotBase64 = resp.payload;
            sources.push({ source: 'screenshot:human-upload', ok: true });
          } else {
            sources.push({ source: 'screenshot:human-upload', ok: false, error: 'no screenshot supplied' });
          }
        }
      }

      if (!screenshotBase64) {
        ctx.log('Social: no profile screenshot obtainable — not assessed');
        return null;
      }

      // --- Vision observations (model observes; scoring code scores) ---
      const obs = await observeWithVision({
        system: OBSERVER_PREAMBLE,
        userText: IG_SCHEMA_PROMPT,
        images: [{ base64: screenshotBase64, mediaType: 'image/png', label: `instagram.com/${hotel.instagramHandle}` }],
        validate: validateInstagram,
      });
      if (!obs.ok) {
        sources.push({ source: 'vision:instagram', ok: false, error: obs.error });
        ctx.log(`IG vision observation failed: ${obs.error} — not assessed`);
        return null;
      }
      sources.push({ source: 'vision:instagram', ok: true });

      const instagram = { ...obs.observations };
      // Graph API exact fields override screenshot reads when available.
      if (typeof graphFollowers === 'number') instagram.followerCount = graphFollowers;
      if (graphLastPost) instagram.lastPostISO = graphLastPost;

      return {
        pillar: 'social',
        version,
        collectedAt: new Date().toISOString(),
        sources,
        data: { instagram },
      };
    },
  };
}

export const socialApiSource = makeSource('api');
export const socialManualSource = makeSource('manual');
