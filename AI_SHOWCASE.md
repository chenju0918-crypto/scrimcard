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

## Summary of Workflow Acceleration

By pairing **JetBrains project run configurations** (`.idea/runConfigurations/`), **explicit Junie/Air guardrails** (`.junie/guidelines.md`), and **automated synthetic fixture tests** (`npm test` + `npm run verify-export`), a solo engineer went from raw `.jsonl.zst` GRID event feeds to a calibrated, license-compliant, coach-ready VALORANT tactical web application with verified Leave-One-Series-Out robustness in a single focused sprint.
