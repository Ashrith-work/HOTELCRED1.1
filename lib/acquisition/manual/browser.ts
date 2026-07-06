// Version B browser session: a VISIBLE (headed) Chromium window so the human
// can solve CAPTCHAs directly in it. The run pauses via the interaction
// bridge and resumes when the human confirms.
//
// ⚠️ UNVERIFIABLE IN SANDBOX: this whole module needs a real display, a real
// browser, and a person. Built defensively; see HUMAN_VALIDATION.md for the
// verification script.

import type { Browser, Page } from 'playwright';
import type { CollectContext } from '../types';
import type { PillarKey } from '@/types/pillars';

export async function launchHeadedBrowser(): Promise<
  { ok: true; browser: Browser } | { ok: false; error: string }
> {
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({
      headless: false, // the human must be able to see and interact
      args: ['--disable-blink-features=AutomationControlled'],
    });
    return { ok: true, browser };
  } catch (err) {
    return {
      ok: false,
      error: `headed browser launch failed: ${err instanceof Error ? err.message : String(err)} (needs a desktop session + npx playwright install chromium)`,
    };
  }
}

/** Heuristics for "this page is a CAPTCHA / anti-bot interstitial". */
export async function looksLikeCaptcha(page: Page): Promise<boolean> {
  try {
    const url = page.url();
    if (/\/sorry\/|captcha|challenge/i.test(url)) return true;
    const html = (await page.content()).slice(0, 20000);
    return (
      /recaptcha|g-recaptcha|hcaptcha|cf-challenge|unusual traffic|are you a robot|press and hold/i.test(
        html
      )
    );
  } catch {
    return false;
  }
}

/**
 * CAPTCHA interception: detect → notify the human (with a screenshot of the
 * challenge) → wait for them to solve it IN THE VISIBLE WINDOW → verify the
 * challenge is gone. Returns false if it could not be cleared.
 */
export async function interceptCaptcha(
  page: Page,
  pillar: PillarKey,
  ctx: CollectContext
): Promise<boolean> {
  if (!(await looksLikeCaptcha(page))) return true;

  ctx.log(`CAPTCHA detected on ${page.url()} — requesting human help`);
  if (!ctx.interaction) {
    ctx.log('No interaction bridge (not a manual run?) — cannot clear CAPTCHA');
    return false;
  }

  let artifactBase64: string | undefined;
  try {
    artifactBase64 = (await page.screenshot({ type: 'png' })).toString('base64');
  } catch {
    // screenshot is a nice-to-have
  }

  await ctx.interaction.request({
    kind: 'captcha',
    pillar,
    instructions:
      'A CAPTCHA is blocking the automated browser. Solve it in the visible browser window, wait for the page to load, then click "Done" here.',
    artifactBase64,
  });

  // Human said done — verify, allowing a moment for the redirect.
  try {
    await page.waitForTimeout(1500);
  } catch {
    // page may have navigated; fine
  }
  const cleared = !(await looksLikeCaptcha(page));
  ctx.log(cleared ? 'CAPTCHA cleared by human' : 'CAPTCHA still present after human confirmation');
  return cleared;
}

/** goto + captcha interception in one defensive step. */
export async function gotoWithCaptchaGuard(
  page: Page,
  url: string,
  pillar: PillarKey,
  ctx: CollectContext
): Promise<boolean> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  } catch (err) {
    ctx.log(`navigation to ${url} failed: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
  return interceptCaptcha(page, pillar, ctx);
}
