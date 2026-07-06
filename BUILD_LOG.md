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
