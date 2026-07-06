# BUILD_LOG — HotelCred two-version data-acquisition build

Branch: `two-version-build` (baseline on `main`, tagged `handover-working`).

## ⚠️ Critical context: greenfield reconstruction

**The original HotelCred repository could not be found anywhere on this machine
or in the owner's public GitHub repos** (searched: all local git repos, Downloads/
Desktop/Documents/OneDrive, and all 16 public repos under `Ashrith-work` — the
closest matches were HotelTrack/SAAS-PROJECT and testhotelwebsitr-e, both
different products). The user was asked and did not answer.

Decision (logged per the autonomy instruction): **reconstruct the described
baseline from its spec, commit it to `main`, tag it `handover-working`, then
execute all stages on `two-version-build` exactly as specified.** All
guarantees (main untouched, additive changes, regression-identical baseline
scoring) hold within this repo. If the real repo surfaces, the acquisition
layer (`lib/acquisition/`, `types/pillars.ts`, `types/report.ts`, `types/run.ts`)
and the extended scoring core are portable — they only touch the baseline via
imports of its exported scoring functions.

## Baseline (main, tag `handover-working`) — commit dffe9c9

Reconstructed the described working product:

- `lib/scoring/compute.ts` — deterministic engine: Reputation (Bayesian
  volume-adjusted rating 0–60 pts, log-volume 0–20, recency 0–20), Website
  (mean of Lighthouse SEO/BestPractices/Accessibility; page-speed <50 is a
  FLAG, never scored), Social (Instagram observe-then-score: model observations
  → fixed point map). LLM never computes scores.
- `lib/cache.ts` — 24h file-backed source cache; `hotelCacheKey()` keyed by
  place_id (dedupe rule).
- `types/index.ts`, `components/report/` (ScoreCard, PillarBreakdown),
  `app/api/score/route.ts`, demo page with fixture data (runs with zero keys).
- Baseline demo score snapshot: **overall 78** (reputation 83, website 78,
  social 68) at fixed reference date 2026-07-01 — saved to
  `scripts/fixtures/baseline-score.json` as the Stage 1 regression fixture.

Verified: `npx tsc --noEmit` exit 0; `next build` exit 0 (4 routes).

## Stage 0 — architecture scaffold (branch `two-version-build`)

Built (all ADDITIVE — zero edits to baseline files):

- `types/pillars.ts` — `AcquisitionVersion` (`'api' | 'manual'`), `PillarKey`
  (reviews, websiteDesign, businessProfile, social, threads), typed observation
  schemas for every pillar (review platform stats + aspect sentiment, website
  design observations, GBP completeness/NAP/price-integrity, extended Instagram
  observations, thread mentions), normalized `PillarSignal` union with
  per-source attribution (`SourceAttribution` records every attempted source
  including failures), `PillarFailure`.
- `lib/acquisition/types.ts` — `PillarDataSource` interface
  (`collect(hotel, ctx) => Promise<Signal | null>`; **null = not assessed,
  never fabricated**), `CollectContext`, `ManualInteractionBridge` +
  `HumanInteractionRequest/Response` (CAPTCHA / screenshot hand-off contract),
  `PillarSourcePair` (apiSource + manualSource per pillar).
- `lib/acquisition/registry.ts` — pillar → source-pair registry; placeholders
  return null ("not assessed") until Stages 2–4 fill them.
- `lib/acquisition/run.ts` — version-agnostic runner: picks the adapter by
  version, isolates each pillar in try/catch (one failed pillar never kills the
  run), accumulates signals + failures + timestamped log.
- `types/report.ts` — extended `CredibilityReport` (overall, potential,
  per-pillar sub-scores, strengths/weaknesses, ranked fixes with
  `estimatedPointGain`, prominent coverage, version tag, threads bonus).
- `types/run.ts` + `lib/run-store.ts` — run model (status incl.
  `awaiting-human`), in-memory + file-snapshot persistence, run ids.

Verified: `npx tsc --noEmit` exit 0; `next build` exit 0.

## Stage 1 — extended scoring core + regression check

One shared, version-agnostic scoring core (`lib/scoring/engine.ts` →
`computeCredibility(signals, failures, version)` → `CredibilityReport`).
All pillars optional; absent pillars are "not assessed" and reduce COVERAGE —
never scored from missing data.

- `lib/scoring/pillars/shared.ts` — availability-normalized scoring: a
  sub-component whose data wasn't collected is EXCLUDED from the denominator
  (missing ≠ bad). `GapCandidate` carries fixable point-recovery for POTENTIAL.
- `pillars/reviews.ts` (weight 35) — Google component (60 pts) **reuses
  baseline `scoreReputation()` verbatim**; cross-platform presence/quality
  (20, counted only when `otherPlatformsChecked` — "checked, none found" ≠
  "never checked"); owner-response rate (10); aspect-sentiment balance (10).
- `pillars/website-design.ts` (weight 25) — DESIGN dominant (80 pts from
  typed vision observations → fixed point map; stricter than Lighthouse by
  design); Lighthouse table stakes (20 pts, **reuses baseline
  `scoreWebsite()`**); page speed remains a flag, never scored.
- `pillars/business-profile.ts` (weight 20) — completeness (≤50), NAP
  consistency (≤25), price integrity (≤25; direct pricier than OTA → 5 pts +
  `direct-pricier-than-ota` flag). Unchecked components excluded.
- `pillars/social.ts` (weight 20) — **reuses baseline `scoreInstagram()`**;
  extended fields (last-post age, apparent engagement) are additive modifiers
  applied only when present.
- `pillars/threads.ts` — BONUS only (+0..+3 overall), never weighted; empty →
  "no significant independent discussion found"; negative mentions flag
  `negative-press-found`.
- Engine outputs: overall, POTENTIAL (overall + fixable gains, capped 100),
  per-pillar sub-scores with evidence, strengths/weaknesses, ranked fixes with
  `estimatedPointGain` (pillar-scale gains rescaled by weight), coverage
  details, version tag, threads bonus.

**REGRESSION CHECK (`npm run test:scoring` / `scripts/regression-scoring.ts`)
— all 7 checks PASS:**
- A: untouched baseline engine output byte-identical to the `main` fixture.
- B: extended engine on baseline-shaped data → reviews==83 (baseline
  reputation), websiteDesign==78 (baseline website), social==68 (baseline
  social); businessProfile honestly not assessed; coverage 3/4; flags preserved.

Verified: `npx tsc --noEmit` exit 0; `next build` exit 0; regression exit 0.

## Stage 2 — Version A (API) adapters + gated stubs

Usable-now adapters (each degrades to `null` = "not assessed" without its key;
nothing is ever fabricated):

- `lib/acquisition/api/http.ts` — timeout + never-throw JSON fetch envelope.
- `api/google-places.ts` — Places API (New): text-search place_id resolution +
  details (rating, userRatingCount, 5-review sample, hours/phone/website/
  description/photos/types). 24h cache keyed by place_id. Key:
  `GOOGLE_PLACES_API_KEY`.
- `api/reviews.ts` — Reviews pillar: Places sample now; GBP + TripAdvisor via
  stubs. Aspects intentionally omitted in Places-only mode (a 5-review sample
  is too thin for honest sentiment). `otherPlatformsChecked` true only when a
  non-Google source actually responded.
- `api/business-profile.ts` — GBP completeness from Places fields; NAP and
  price-integrity components omitted (API version can't check them yet) so
  they're excluded from the denominator, not zeroed. Note: Places caps photos
  at 10 → photoCount is a floor (logged for calibration).
- `api/lighthouse.ts` — Lighthouse via official PageSpeed Insights API
  (keyless at low volume; `PAGESPEED_API_KEY` optional). Performance category
  fetched only to drive the page-speed FLAG.
- `api/threads.ts` — Reddit public JSON search (OAuth TODO for production) +
  optional web search (`BRAVE_SEARCH_API_KEY` / `SERPAPI_KEY`). OTA/own-domain
  results filtered out (independent mentions only). Sentiment stays `neutral`
  until the Stage 3 observation extractor classifies it — never keyword-guessed.
  All-sources-failed → pillar not assessed; sources-ran-but-empty → honest
  empty result ("no significant independent discussion found").
- `api/stubs.ts` — GBP full reviews (`GBP_ACCESS_TOKEN`), TripAdvisor Content
  (`TRIPADVISOR_API_KEY`), Instagram Graph (`INSTAGRAM_GRAPH_ACCESS_TOKEN`):
  clear TODO(human) notes + env placeholders; return "not available" until
  implemented + approved.
- Registry wired: reviews/businessProfile/threads API sources live; threads
  shared by both versions (no scraping needed). `.env.example` extended.

Not verifiable in-sandbox: live API responses (no keys present). Adapter
behavior without keys (→ not assessed) is the exercised path.

Verified: `npx tsc --noEmit` exit 0; regression exit 0; `next build` exit 0.

## Stage 3 — screenshot + vision adapters (shared by both versions)

Observe-then-score everywhere: the model returns typed JSON observations,
strict validators reject anything off-schema (one retry, then the source
FAILS → not assessed), deterministic scorers from Stage 1 compute points.

- `lib/acquisition/vision/anthropic.ts` — Anthropic Messages API client
  (plain fetch, `ANTHROPIC_API_KEY`, model override `VISION_MODEL`, default
  claude-sonnet-4-6). `observeWithVision()` = images + schema prompt →
  validated observations. `OBSERVER_PREAMBLE` forbids scores/grades.
- `vision/screenshot.ts` — Playwright/Chromium capture: homepage desktop
  1440px + mobile 390px + booking page (auto-discovered via book/reserve link
  text). Graceful failure (missing browser, blocked site) → `{ok:false}`.
  Requires one-time `npx playwright install chromium` on the host (human step).
- `vision/validators.ts` — hand-rolled strict validators for
  WebsiteDesignObservations, InstagramExtendedObservations, TripAdvisor
  screen reads, mention-sentiment label arrays.
- `vision/website-design.ts` — the pillar adapter (api + manual variants of
  the SAME method): screenshots → design observations; Lighthouse rides along
  as the table-stakes component. Manual fallback: human uploads a screenshot
  through the interaction bridge when headless capture fails.
- `vision/instagram.ts` — social adapter both versions: Graph-API stub fields
  (exact follower count / last post) override screenshot reads when connected;
  public-profile screenshot → observations; manual fallback = human upload
  (IG walls logged-out views — expected).
- `vision/tripadvisor.ts` — `extractTripAdvisorStats(screenshot, hotelName)`:
  reads rating/review count; DISCARDS the result if the page isn't clearly the
  right hotel or numbers aren't readable.
- `vision/sentiment.ts` — mention-sentiment observation for threads; wired
  into the threads adapter. Without an LLM key labels stay `neutral` (no
  bonus/penalty) — never keyword-guessed.
- Registry: websiteDesign + social wired for BOTH versions.

Not verifiable in-sandbox: real vision calls (no ANTHROPIC_API_KEY), Chromium
capture (browser not installed). Both degrade to "not assessed" — exercised.

Verified: `npx tsc --noEmit` exit 0; regression exit 0; `next build` exit 0.

## Stage 4 — Version B scraping + CAPTCHA-interception (⚠️ unverified by design)

**None of this stage can be verified in this sandbox** (needs a real display,
Chromium, live Google/TripAdvisor, and a person). Built defensively; every
selector is marked `TODO(human-verify)`; verification script lives in
HUMAN_VALIDATION.md.

- `lib/acquisition/manual/browser.ts` — HEADED Chromium launch (human must
  see the window); `looksLikeCaptcha()` heuristics (URL + content markers for
  reCAPTCHA/hCaptcha/Cloudflare/press-and-hold); `interceptCaptcha()`:
  detect → send interaction request (kind `captcha`, with challenge
  screenshot) → human solves in the visible window → re-verify cleared;
  `gotoWithCaptchaGuard()` wraps navigation.
- `manual/google-reviews.ts` — Maps place page via place_id URL; rating/count
  from aria-labels (fallback chain); reviews tab scroll-sample up to 30 cards;
  owner-reply detection → ownerResponseRate only when sample ≥10. Selector
  misses degrade fields to undefined — never invented.
- `manual/tripadvisor.ts` — deliberately screenshot-VISION instead of DOM
  scraping (TA's DOM is obfuscated; the rendered rating block is stable).
  Distinguishes `checked=true` ("TA reachable, hotel genuinely absent" —
  counts against cross-platform presence) from blocked (excluded).
- `manual/reviews.ts` — composes Google scrape + TA vision + aspect-sentiment
  observation over scraped review texts (`vision/aspects.ts`, requires ≥5
  texts — refuses thin corpora). Pillar null only if NOTHING collected.
- `manual/business-profile.ts` — Maps completeness scrape + HUMAN price check
  (interaction kind `confirm-page`: person reads direct vs OTA price for the
  same room/dates → `directIsCheaperOrEqual`). Fixed a fabrication hazard:
  `completeness` is now optional — unreadable completeness is EXCLUDED, not
  scored as all-false.
- `lib/acquisition/interaction.ts` — in-process bridge: adapter awaits →
  run status `awaiting-human` + `pendingInteraction` persisted → UI polls →
  POST answer resumes adapter; 10-min timeout fails the SOURCE, not the run.
- Registry: all five pillars now have live api + manual sources.

Verified: `npx tsc --noEmit` exit 0; regression exit 0; `next build` exit 0.
NOT verified (needs human): every scrape selector, CAPTCHA flow end-to-end.

## Stage 5 — frontend: version selector, run flow, full report, PDF export

- `lib/run-executor.ts` — collecting → scoring → complete; orchestration
  errors mark the run `failed` with the reason (partial never masquerades as
  complete). Fire-and-forget server-side; UI polls.
- API routes: `POST/GET /api/runs` (create with version validation / list),
  `GET /api/runs/[id]` (status + pendingInteraction + report),
  `POST /api/runs/[id]/interact` (answers the pending human interaction; 409
  if it already timed out).
- `app/run/page.tsx` — new-run form with the VERSION selector (Fast/API vs
  Deep/Manual, each with honest descriptions of automation level and the
  "you must stay present" caveat for manual).
- `app/run/[id]/page.tsx` — 2s polling; CAPTCHA hand-off UI (challenge
  screenshot + "Done" button), screenshot-upload (file → base64), price-check
  JSON input, each with Skip; collection log viewer; renders FullReport when
  complete.
- `components/report/FullReport.tsx` — overall + POTENTIAL, version badge,
  coverage panel FIRST and bordered amber when partial ("this is a PARTIAL
  read"), per-pillar sub-score tables with evidence strings, what's working /
  what's hurting, ranked fixes with estimated point gains, threads bonus,
  calibration disclaimer footer. **0 pillars assessed renders "No score" —
  never a red 0/100.**
- `app/globals.css` — additive: version badges/options, form fields, tables,
  responsive two-column (collapses <720px), and a clean `@media print`
  stylesheet (white theme, hides buttons/nav/log, avoids panel page-breaks)
  → Export PDF = browser print-to-PDF.
- `app/page.tsx` — one additive link to `/run`; baseline demo untouched.

**Live smoke test (dev server, NO keys configured):**
- `POST /api/runs` (api version) → run completed with coverage **0/4**, every
  pillar honestly listed "not assessed" with its reason; overall shows
  "No score". Exactly the specified degrade-gracefully behavior.
- Engine smoke over rich synthetic 5-pillar signals → overall 55, potential
  73, coverage 4/4, mediocre website landed 48 (inside the 40–55 target
  band), "Direct price undercut by OTA" ranked fix #1, threads bonus +1.
- Pages `/`, `/run`, `/run/[id]` all render HTTP 200.

Verified: `npx tsc --noEmit` exit 0; `next build` exit 0; live smoke passed.

## Stage 6 — final verification + docs

- `git diff main..two-version-build`: **50 files, 4,596 insertions, 0
  deletions** — every change is additive.
- Baseline-core files (`lib/scoring/compute.ts`, `lib/cache.ts`,
  `lib/demo-data.ts`, `types/index.ts`, `components/report/ScoreCard.tsx`,
  `PillarBreakdown.tsx`, `app/api/score/route.ts`, `app/layout.tsx`) —
  **byte-identical to main**. Only `app/page.tsx` (one added link),
  `app/globals.css` (appended styles), `.env.example` (appended keys) and
  `package.json` (added deps/scripts) were extended, additively.
- `handover-working` tag == `main` HEAD (dffe9c9). The demo on `main` runs
  unchanged.
- HUMAN_VALIDATION.md written (repo reconciliation, env setup, Version A live
  checks, gated-API table, the full Version B verification script, PDF/mobile
  checks, ToS caveat).

## Calibration needed — scores are NOT trustworthy yet

**No accuracy is claimed for any score this tool currently produces.** Every
point mapping below is a reasoned first guess and must be tuned by running
known-good and known-bad real hotels and adjusting until tool output matches
human judgment (procedure in HUMAN_VALIDATION.md §5). Per pillar:

- **Reviews** — Bayesian prior (mean 4.0, weight 20), the 60/20/10/10
  sub-split, recency breakpoints (30/90/180/365d), response-rate and
  negative-share thresholds: all uncalibrated.
- **Website design** — the 80-pt observation map (28/16/12/9/7/8 + penalties)
  targets mediocre→40–55 / strong→75–90 and hit that band on ONE synthetic
  case only. Vision observation stability across repeated runs of the same
  screenshot is untested (no API key in sandbox).
- **Business profile** — completeness weights, photo-count bands (with the
  Places 10-photo cap caveat), the 25/5 price-integrity split: uncalibrated.
- **Social** — inherits the baseline Instagram map (itself reconstructed);
  the −10 stale / ±5 engagement modifiers are guesses.
- **Threads** — +1/positive mention (cap +3) is arbitrary; validate that it
  never dominates a report.
- **Pillar weights** (35/25/20/20) — plausibility only.

## What was NOT verified (summary — details in HUMAN_VALIDATION.md)

- Live API responses for every Version A adapter (no keys in sandbox).
- Chromium capture + all vision observations (no browser binary, no LLM key).
- The entire Version B path: scrape selectors, CAPTCHA interception,
  screenshot upload, price hand-off — needs a desktop + a person.
- Gated APIs (GBP / TripAdvisor Content / Instagram Graph) — stubs only.
- Calibration of every rubric (above).

## Verification matrix (what IS proven)

| Check | Result |
|---|---|
| `npx tsc --noEmit` after every stage | exit 0, 6/6 stages |
| `next build` after every stage | exit 0, 6/6 stages |
| Regression `npm run test:scoring` | 7/7 PASS (baseline fixture identical; extended engine reproduces baseline pillar scores 83/78/68 on baseline-shaped input) |
| Keyless live run (dev server) | completes, coverage 0/4, all reasons listed, "No score" shown — no fabrication |
| Rich synthetic run (engine smoke) | 55/100, potential 73, 4/4 coverage, sane ranked fixes, mediocre website in 40–55 band |
| Pages `/`, `/run`, `/run/[id]` | HTTP 200 |
| Additivity | 0 deletions vs main; baseline core byte-identical |
