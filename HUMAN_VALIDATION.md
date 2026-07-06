# HUMAN_VALIDATION — what a person must check, supply, or verify

Nothing in this file is optional. Items here could NOT be verified in the
build sandbox and are NOT claimed as working. The build's honesty contract:
anything unverified degrades to "not assessed" at runtime rather than
fabricating data — but degrading gracefully is not the same as working.

## 0. Locate / reconcile the original repository ⚠️ FIRST

This build reconstructed the baseline from its spec because the original
HotelCred repo was not found on this machine or in the owner's public GitHub
(see BUILD_LOG "Critical context"). **If the original repo exists elsewhere:**

1. Diff `main` here against the real baseline — in particular
   `lib/scoring/compute.ts` point mappings (Bayesian prior 4.0/20, rating
   0–60 / volume 0–20 / recency 0–20 split, Instagram point map) were
   reconstructed from the description, not copied. Real constants may differ.
2. Port the branch: everything under `lib/acquisition/`, `lib/scoring/pillars/`,
   `lib/scoring/engine.ts`, `types/pillars.ts`, `types/report.ts`, `types/run.ts`,
   `lib/run-store.ts`, `lib/run-executor.ts`, `lib/acquisition/interaction.ts`,
   `app/api/runs/**`, `app/run/**`, `components/report/FullReport.tsx` is
   additive and imports the baseline only via its exported scoring functions.
3. Re-run `npm run test:scoring` after porting — regenerate
   `scripts/fixtures/baseline-score.json` from the REAL main first
   (`npx tsx scripts/print-baseline.ts > scripts/fixtures/baseline-score.json`
   on main), then confirm all checks pass on the branch.

## 1. Environment / one-time setup

- [ ] `cp .env.example .env` and paste real keys. Every key is optional;
      each absent key = that source honestly "not assessed".
- [ ] `npm install` then **`npx playwright install chromium`** (screenshots +
      Version B need the browser binary; not installed in sandbox).
- [ ] `ANTHROPIC_API_KEY` — required for ALL vision/observation paths
      (website design, Instagram, TripAdvisor read, aspects, sentiment).
- [ ] `GOOGLE_PLACES_API_KEY` — Places API (New) must be enabled on the
      Google Cloud project (this build uses `places.googleapis.com/v1`,
      not the legacy endpoint).

## 2. Version A (API) — live verification with keys

- [ ] Run Fast/API on a hotel you know (e.g. The Hallery, Coorg). Confirm:
      rating/review count match the live Google listing; coverage reflects
      exactly which pillars had working sources; nothing shows a number for
      a source that failed (check the collection log).
- [ ] PageSpeed Insights: first call can take 30–60s; confirm the Lighthouse
      sub-score appears and page-speed shows as a FLAG only.
- [ ] Reddit public JSON endpoint often 403s from datacenter IPs (it did in
      the sandbox). If so, register a Reddit app and implement the OAuth path
      (TODO in `lib/acquisition/api/threads.ts`).
- [ ] Known data caveat: Places API caps `photos` at 10 → GBP photoCount is
      a floor. Treat the "sparse photos" weakness as reliable only when the
      real count is confirmed (manual run or GBP API).

## 3. Gated APIs — approvals to obtain (stubbed until then)

| Integration | Env var | What unlocks | Where the TODO lives |
|---|---|---|---|
| Google Business Profile API | `GBP_ACCESS_TOKEN` (per-hotel OAuth) | FULL reviews → owner-response rate + honest aspect sentiment in Version A | `lib/acquisition/api/stubs.ts` |
| TripAdvisor Content API | `TRIPADVISOR_API_KEY` (partner program) | TA rating/count in Version A without scraping | `lib/acquisition/api/stubs.ts` |
| Instagram Graph API | `INSTAGRAM_GRAPH_ACCESS_TOKEN` (account-connected FB app) | Exact follower count / last-post date / engagement | `lib/acquisition/api/stubs.ts` |

## 4. Version B (Deep/Manual) — needs a real browser + a person

**None of this ran in the sandbox. Treat all of it as unverified code.**

Verification script (do this start-to-finish once):

1. `npm run dev`, open `/run`, pick **Deep / Manual**, enter a real hotel,
   start. A visible Chromium window must open (fails on a headless server —
   Version B requires a desktop session).
2. Google reviews scrape: watch the Maps navigation. When Google shows a
   CAPTCHA, the run page must flip to "awaiting-human" with a screenshot of
   the challenge; solve it in the Chromium window, click "Done"; the run
   must resume. If it never triggers, test by hammering a few runs.
3. **Selectors** (all marked `TODO(human-verify)`): confirm against live DOM —
   - `lib/acquisition/manual/google-reviews.ts`: place header rating/count
     aria-labels; reviews-tab button; `div[data-review-id]` cards; review
     text `span.wiI7pd`; "Response from the owner" marker.
   - `lib/acquisition/manual/business-profile.ts`: `[data-item-id="oh"]`,
     `[data-item-id^="phone"]`, `[data-item-id="authority"]`, photo-count
     aria-label.
   - `lib/acquisition/manual/tripadvisor.ts`: `a[href*="Hotel_Review"]` on
     search results (the page read itself is vision-based by design).
   Expect breakage on first contact; fix selectors, not the architecture.
4. Screenshot-upload fallback: kill Chromium mid-run or use a hotel whose
   site blocks headless — the run must ask for a screenshot upload; upload a
   PNG; the vision observation must proceed from it.
5. Price-integrity hand-off: the run pauses with the JSON prompt
   (`{"direct":…,"ota":…}`). Enter real prices for the same room/dates;
   verify `direct-pricier-than-ota` flags only when direct > OTA. Also test
   Skip → component simply absent from the score.
6. Interaction timeout: leave a CAPTCHA unanswered 10 min → that SOURCE
   fails, the run continues and completes with reduced coverage.
7. Instagram: logged-out IG usually walls the profile — confirm the manual
   run asks for an upload instead of silently failing.

## 5. Calibration — REQUIRED before quoting any score to a prospect

The point mappings are reasoned first guesses. **No accuracy is claimed
anywhere, and none should be until this is done:**

- [ ] Assemble 10–15 hotels you can rank by gut feel: 3–4 clearly credible,
      3–4 clearly weak, the rest mid.
- [ ] Run each (both versions where possible). Compare tool ranking vs yours.
- [ ] Tune, in this order (constants live in `lib/scoring/`):
      1. Website design point map (`pillars/website-design.ts` — the 28/16/12/
         9/7/8 split + trust/mobile/checkout penalties): mediocre must land
         40–55, strong 75–90.
      2. Vision prompt strictness (`vision/website-design.ts`,
         `vision/instagram.ts`): run the same screenshot 3–5×; if observations
         wobble more than ±1 level, tighten prompt anchors.
      3. Reviews sub-weights (60/20/10/10) and the Bayesian prior (4.0, 20).
      4. Pillar weights (`engine.ts` CORE_PILLAR_WEIGHTS 35/25/20/20).
- [ ] Re-run `npm run test:scoring` after ANY constant change: if you change
      BASELINE-reused mappings (reputation/lighthouse/instagram), scores on
      main and branch must move together or the fixture must be regenerated
      deliberately — never let them drift apart silently.
- [ ] Verify stability: same hotel twice within 24h must produce the
      identical score (cache) ; after cache expiry, drift should be
      explainable by real data changes only.

## 6. Product-level checks

- [ ] PDF export: print from `/run/[id]` on a completed report — white theme,
      no buttons/log, panels not split across pages, readable in B/W.
- [ ] Mobile: form and report at 390px width.
- [ ] COVERAGE honesty: run with deliberately missing inputs (no website, no
      IG handle) and confirm the report reads as partial, with reasons.
- [ ] Concurrency: the run store is in-memory + file; fine for one operator,
      NOT for multi-user deployment (move to Supabase before that).
- [ ] Legal/ToS: Google/TripAdvisor scraping in Version B likely violates
      their ToS. This is a business decision to make consciously — Version A
      exists precisely so the paid tier never needs to scrape.
