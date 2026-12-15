# AI-Powered Engineering Workflow Showcase — ScrimCard

**Bonus Category Submission: Best AI-Powered Workflow Story**  
**Project:** ScrimCard (Category 1 — VALORANT / Game Changers Tactical Scouting)  
**JetBrains Tooling:** JetBrains WebStorm / IntelliJ IDEA project workspace (`.idea/runConfigurations/`), Junie engineering guardrails (`.junie/guidelines.md`), and AI-assisted architecture & code review.

---

## Why This Story Matters to Coaches & Engineers

In esports analytics, the most dangerous bugs are **silent statistical bugs**: code that compiles cleanly and renders a pretty heatmap, yet misleads a coach into rehearsing the wrong counter-strategy.

Throughout building **ScrimCard**, we used JetBrains workspace configurations (`.idea/runConfigurations/`), explicit `.junie/guidelines.md` invariants, and an AI-augmented verify-first loop to catch and prove three high-impact engineering flaws before shipping.

---

## Engineering Catch #1: Uncompressed 1 GB GRID Feeds Breaking In-Memory Parsing

- **What happened:** Official GRID `.jsonl.zst` files are compact on disk (~1–3 MB), but decompress 50–150× to up to ~1 GB per Bo3 match. Our initial prototype called `zlib.zstdDecompressSync(...).toString('utf8')`, which immediately crashed with `ERR_STRING_TOO_LONG` on multi-map pro series.
- **How our JetBrains + AI workflow fixed it:**
  1. We encoded a strict streaming rule in `.junie/guidelines.md` and refactored `pipeline/parseSeries.ts` to use Node's native streaming `fs.createReadStream().pipe(zlib.createZstdDecompress())` + `readline`.
  2. We added a fast substring pre-filter (`round-ended-freezetime`, `player-used-ability`, `player-killed-player`, `team-won-round`, `series-!started-game`) before `JSON.parse`, skipping high-frequency damage/clock ticks.
- **Verified outcome:** Streaming all 92 target VALORANT pro series (Game Changers NA + VCT Americas on Lotus & Haven) completed cleanly with low memory overhead and zero crashes.

---

## Engineering Catch #2: Preventing Silent Denominator & Operator Proxy Bias

- **What happened:** Naive scouting scripts often commit two silent coaching errors:
  1. Counting rounds where the ability supplement is missing (`missing_both` / `gap_exceeded`) as "0 utility used," artificially deflating opponent tendency rates.
  2. Estimating Operator frequency from `player-killed-player` weapon logs, which systematically drops every round where an Operator was bought and held without securing a kill.
- **How our JetBrains + AI workflow fixed it:**
  1. In `pipeline/parseSeries.ts`, we inspected `round-ended-freezetime` `includesFullState` snapshots and verified that `player.inventory.items` explicitly records `'operator'` alongside `team.loadoutValue` — giving us **true round-start Operator inventory** and exact buy tiers.
  2. We added synthetic regression tests in `tests/analytics.test.ts` (`Run_Unit_Tests.xml` in `.idea/runConfigurations/`) that explicitly assert:
     - Unobservable rounds are excluded from `observableRounds` and surfaced in `excludedUnobservableRounds`.
     - Operator buy rate equals `opHeldRounds / fullBuyRounds` (50% in our fixture even when only half of held rounds produce a kill).
     - Leave-One-Series-Out (`computeLoso`) automatically downgrades a single-match outlier (`8/10` in Series 1, `1/10` in Series 2 & 3) from `confirmed` to non-confirmed.

---

## Engineering Catch #3: Automated GRID License & Allowlist Guardrail

- **What happened:** Hackathon data rules strictly forbid redistributing raw GRID event envelopes or metadata tables in public repos or demos.
- **How our JetBrains + AI workflow fixed it:**
  1. We wrote `.junie/guidelines.md` and `.gitignore` to keep `STL_DATA_DIR` strictly external.
  2. We implemented `pipeline/validateExport.ts` (`npm run verify-export`), which recursively scans the exported JSON for forbidden raw GRID fields (`events`, `sequenceNumber`, `seriesState`, `frame_before`, `frame_after`, `grid_event_id`, `inventory`) and verifies mathematical bounds (`hits <= observableRounds`, `0 <= rate <= 1`).
  3. A dedicated unit test in `tests/analytics.test.ts` verifies that injecting `seriesState` causes `validateDatasetAllowlist` to fail immediately.

---

## Engineering Catch #4: Synchronizing LOSO State Across Headline Copy, Share Tables & Nested Export Validation

- **What happened:** During our pre-submission cross-audit (reviewing screenshots and live DOM transitions), we caught a subtle state desynchronization bug when clicking **Drop Top Series**: the evidence strip updated dynamically (`31/107` → `24/98`, `Confirmed` → `Monitor Next Match`), while the prose description above it and the per-series `Share %` column still reflected baseline totals. Simultaneously, we noticed `validateExport.ts` only blocked top-level raw GRID keys without recursively rejecting granular round/coordinate identifiers (`roundNumber`, `gameId`, `playerId`, `worldX`, `items`, `timestamp`).
- **How our JetBrains + AI workflow fixed it:**
  1. In `web/src/components/DrillCard.tsx`, `App.tsx`, and `ScrimBriefModal.tsx`, we unified all rendered copy, variant pills, series breakdown shares (`Share %`), and pinned brief items around the same active LOSO state (`activeHits`, `activeRounds`, `activeVerdict`), distinguishing active filtered counts from baseline counts.
  2. In `pipeline/validateExport.ts`, `pipeline/analytics.ts`, and `tests/analytics.test.ts`, we aggregated `castVectors` into coarse quantized (`0.02` step) zone-direction flow clusters (`(seriesId, zoneId, ability, octant)`) and `sightlines` into quantized (`0.025` step) sightline clusters (removing `playerName` from individual sightlines), expanded `FORBIDDEN_KEYS` to block `roundNumber`, `gameId`, `playerId`, `playerName`, `worldX/Y/Z`, `items`, and `timestamp`, and added nested-leak + `100/101` / `40/41` cap regression assertions (`npm test` + `npm run verify-export`).
- **Verified outcome:** Re-ran the 92-series streaming GRID pipeline (`91` TacticalCards, `2038.4 KB`, `0` forbidden raw fields), verified `@media print` 1-page handout rendering, and confirmed `0` console/page errors on the live GitHub Pages deployment.

---

## Engineering Catch #5: Eliminating Duplicated Type Contracts & Sub-Pixel CSS Drift via WebStorm 2026.3.1 Inspect

- **What happened:** Running JetBrains **WebStorm 2026.3.1 (`build WS-263.8311.213`)** (`inspect.bat` with `Project Default` profile) across the repository surfaced two real maintainability warnings that TypeScript's compiler (`tsc -b`) alone did not catch:
  1. `DuplicatedCode.json` flagged 114 lines of duplicated dataset interfaces (`SeriesContribution`, `ZoneDensityBucket`, `LosoImpactResult`, `SelfScoutOverlap`, `TacticalCard`, `PipelineAuditStats`, `ScrimCardDataset`) copied between `pipeline/types.ts` (lines 98–212) and `web/src/types.ts` (lines 9–123) — creating schema-drift risk whenever pipeline fields evolve.
  2. `CssNonIntegerLengthInPixels.json` flagged 18 fractional pixel lengths (`11.5px`–`16.5px`, `1.5px`) in `web/src/styles.css` that render inconsistently across display DPI scales.
- **How our JetBrains + AI workflow fixed it:**
  1. Replaced the duplicated definitions in `web/src/types.ts` with a single-source type-only re-export from `../../pipeline/types.ts`.
  2. Normalized all fractional lengths in `web/src/styles.css` to crisp integer pixel values (`12px`–`17px`, `2px`).
- **Verified outcome:** Re-running WebStorm `inspect.bat` (`Project Default`) eliminated both `DuplicatedCode.json` and `CssNonIntegerLengthInPixels.json` completely (`0` duplicate-code or sub-pixel warnings), followed by passing `npm test` (`4/4`), `npm run verify-export` (`91` cards, `2023.9 KB`, `0` raw GRID fields), and `npm run web:build` (`0` TypeScript errors).

---

## Summary of Workflow Acceleration

By pairing **JetBrains WebStorm 2026.3.1** (shared `.idea/runConfigurations/` + automated `inspect.bat` quality gates), **explicit Junie/Air guardrails** (`.junie/guidelines.md`), **JetBrains Air CLI (`v3.2.0`)**, and **automated synthetic fixture tests** (`npm test` + `npm run verify-export`), a solo engineer went from raw `.jsonl.zst` GRID event feeds to a calibrated, license-compliant, coach-ready VALORANT tactical web application with verified Leave-One-Series-Out robustness.
