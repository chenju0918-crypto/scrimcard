# Junie & JetBrains Air Engineering Guidelines — ScrimCard

These rules govern every automated edit, refactor, and test written in WebStorm / JetBrains Air / Junie for **ScrimCard**.

## 1. Strict GRID Data License Boundary
- **Never** read or commit raw `.zst`, `.jsonl`, `meta/*.csv`, or derived per-event extracts into this repository.
- Always resolve the official GRID starter repository from `process.env.STL_DATA_DIR` (defaulting to `../stl-hackathon-2026-grid-starter`).
- Only aggregated tactical summaries (counts, rates, zone densities, leave-one-series-out verdicts) may be exported to `web/public/data/scrimcard_aggregates.json`.
- Always run `npm run verify-export` after regenerating aggregates.

## 2. Observable Denominator & Statistical Honesty Invariants
- Never compute utility rates over unobservable rounds (`missing_both` or `gap_exceeded` supplement frames where cast telemetry is missing).
- Never infer Operator buy rates from kill-only events; always read true `round-ended-freezetime` inventory (`items` containing `operator`).
- Always track independent series counts (`seriesCount`) alongside round counts (`numerator / denominator`), and compute exact **Leave-One-Series-Out (LOSO)** robustness before issuing a `CONFIRMED` drill verdict.
- Keep circuits separated (`Game Changers NA · 5 Hz` vs `VCT Americas · 1 Hz/5 Hz`) so sampling rates and meta contexts are never silently conflated.

## 3. Verification Before Completion
- Run `npm test` (synthetic fixture unit tests) and `npm run verify-export` before committing.
- Verify `web:build` compiles with zero TypeScript errors.
