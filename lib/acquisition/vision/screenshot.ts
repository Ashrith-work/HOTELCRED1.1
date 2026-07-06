// Headless screenshot capture (Playwright/Chromium).
// A screenshot is just an image — no scraping involved — so this path is
// SHARED by both versions. Fails gracefully: browser missing / navigation
// blocked → { ok:false }, and manual runs fall back to a human-supplied
// screenshot via the interaction bridge.
//
// NOTE: requires `npx playwright install chromium` once on the host
// (documented in HUMAN_VALIDATION.md — cannot be verified in this sandbox).

export interface ScreenshotSet {
  desktopBase64: string;
  mobileBase64?: string;
  bookingBase64?: string;
  bookingUrl?: string;
}

export async function captureWebsiteScreenshots(
  url: string
): Promise<{ ok: true; shots: ScreenshotSet } | { ok: false; error: string }> {
  let browser: import('playwright').Browser | null = null;
  try {
    const { chromium } = await import('playwright');
    browser = await chromium.launch({ headless: true });

    // Desktop
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await desktop.waitForTimeout(2500); // let hero images/fonts settle
    const desktopBuf = await desktop.screenshot({ fullPage: false, type: 'png' });

    // Try to find a booking page link before closing the desktop page.
    let bookingUrl: string | undefined;
    try {
      const href = await desktop
        .locator('a', { hasText: /book|reserve|availability|check rates/i })
        .first()
        .getAttribute('href', { timeout: 3000 });
      if (href) bookingUrl = new URL(href, url).toString();
    } catch {
      // no obvious booking link — fine
    }
    await desktop.close();

    // Mobile
    let mobileBase64: string | undefined;
    try {
      const mobile = await browser.newPage({
        viewport: { width: 390, height: 844 },
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      });
      await mobile.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await mobile.waitForTimeout(2000);
      mobileBase64 = (await mobile.screenshot({ fullPage: false, type: 'png' })).toString('base64');
      await mobile.close();
    } catch {
      // mobile shot is optional
    }

    // Booking page (optional)
    let bookingBase64: string | undefined;
    if (bookingUrl) {
      try {
        const booking = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await booking.goto(bookingUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await booking.waitForTimeout(2500);
        bookingBase64 = (await booking.screenshot({ fullPage: false, type: 'png' })).toString('base64');
        await booking.close();
      } catch {
        bookingBase64 = undefined;
      }
    }

    return {
      ok: true,
      shots: {
        desktopBase64: desktopBuf.toString('base64'),
        mobileBase64,
        bookingBase64,
        bookingUrl,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: `screenshot capture failed: ${err instanceof Error ? err.message : String(err)} (is Chromium installed? npx playwright install chromium)`,
    };
  } finally {
    try {
      await browser?.close();
    } catch {
      // already closed
    }
  }
}

/** Screenshot of an arbitrary public page (e.g. instagram.com/<handle>). */
export async function capturePageScreenshot(
  url: string,
  viewport: { width: number; height: number } = { width: 1440, height: 900 }
): Promise<{ ok: true; base64: string } | { ok: false; error: string }> {
  let browser: import('playwright').Browser | null = null;
  try {
    const { chromium } = await import('playwright');
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    const buf = await page.screenshot({ fullPage: false, type: 'png' });
    return { ok: true, base64: buf.toString('base64') };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    try {
      await browser?.close();
    } catch {
      // already closed
    }
  }
}
