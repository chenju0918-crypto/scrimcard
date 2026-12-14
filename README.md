# ScrimCard — Pre-Scrim VALORANT Tactical Card & Robustness Verifier

**Built for Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Category 1 (VALORANT / Game Changers)**

- **Live Demo:** https://chenju0918-crypto.github.io/scrimcard/
- **Repository:** https://github.com/chenju0918-crypto/scrimcard
- **AI Engineering Workflow Showcase (Bonus Prize):** [AI_SHOWCASE.md](AI_SHOWCASE.md)

ScrimCard turns official **GRID** professional VALORANT match telemetry and 3D ability spatial supplements into a **5-second pre-scrim tactical card** with an interactive **Leave-One-Series-Out (LOSO) robustness stress-test**.

Instead of burying coaches under unverified heatmaps or opaque "threat scores," every ScrimCard answers three coaching questions immediately:
1. **What should we drill today?** One concrete, zone-anchored pre-scrim drill backed by exact round-level evidence (`x / y` observable rounds across `n` independent series).
2. **Does it actually collide with our gameplan?** One-click **Self-Scout Overlap** (e.g., `Cloud9 GC` vs `Shopify Rebellion Gold` / `FlyQuest Red` on Game Changers NA, or `Cloud9` vs `G2 Esports` / `Sentinels` on VCT Americas).
3. **Should I trust this card or was it one outlier match?** One-click **Drop Top Series** removes the single most influential series from both the calibrated tactical map and denominator in real time — automatically downgrading single-match skew from **Confirmed** to **Monitor Next Match**.

---

## Core Engineering Highlights

- **Verified Spatial Semantics (No Ballistic Hallucination):**
  - Strictly distinguishes **Placeable Cast Origin** (Cypher Trapwire/Cyber Cage, Killjoy Alarmbot/Turret/Nanoswarm, Vyse Shear/Arc Rose, Chamber Trademark), **Cast Origin + 3D Aim Ray** (interpolated 5 Hz `position` + normalized `view` direction vector from `val-ability-supplements`), and **Verified Operator Inventory + Contact Sightlines**.
  - Map coordinates are calibrated directly against official Riot/VALORANT world projection constants and verified on GRID `player-completed-plantBomb` events on **Haven** and **Lotus**.
- **True Operator Inventory Profiling:**
  - Reads exact `round-ended-freezetime` `inventory.items` to measure true Operator buy rates on full-buy rounds (never inflating/biasing estimates with kill-only proxies), paired with opening Operator kill sightlines and round win rates.
- **Observable Denominator & Circuit Integrity:**
  - Excludes rounds with missing or `gap_exceeded` supplement frames from utility denominators and explicitly surfaces excluded counts.
  - Keeps **Game Changers NA (5 Hz)** and **VCT Americas (1 Hz / 5 Hz Masters)** separated by circuit with sampling-rate badges.
- **Zero-Backend Static Deployment & Strict GRID License Compliance:**
  - Raw GRID `.zst` files, `.jsonl` feeds, and `meta/*.csv` tables are **never** committed or bundled.
  - `pipeline/validateExport.ts` enforces a strict allowlist check rejecting raw event fields before export.

---

## JetBrains Tooling Integration

ScrimCard is structured as a TypeScript monorepo designed for **JetBrains WebStorm / IntelliJ IDEA**, **JetBrains Air**, and **Junie**:
- **Shared Run Configurations (`.idea/runConfigurations/`):**
  - `Build_GRID_Aggregates.xml` — streams official GRID `.jsonl.zst` feeds from `STL_DATA_DIR` and validates aggregated output.
  - `Run_Unit_Tests.xml` — runs synthetic fixture verification tests (`tests/analytics.test.ts`).
  - `Run_ScrimCard_Web.xml` — launches the React + Vite tactical interface locally.
- **Agent Engineering Guardrails (`.junie/guidelines.md`):**
  - Codifies GRID license boundaries, observable denominator invariants, Operator inventory rules, and pre-commit verification checks for Junie / JetBrains Air.
- **Workflow Case Study (`AI_SHOWCASE.md`):**
  - Documents our end-to-end JetBrains + AI-assisted engineering workflow, including concrete streaming, denominator, and export-guard bugs caught and verified with regression tests.

---

## Quick Start

### Prerequisites
- **Node.js >= 22.15** (uses built-in `zlib.createZstdDecompress()` and native TypeScript stripping — zero external zstd binary required).

### 1. Run Unit Tests (Synthetic Fixtures — No GRID Data Required)
```bash
npm test
npm run verify-export
```

### 2. Launch the Web Interface (Pre-computed Aggregated Demo)
```bash
npm --prefix web install
npm run web:dev
```

### 3. Rebuild Aggregates Locally from Official GRID Starter Data
Clone the official hackathon data repository **outside** this project directory:
```bash
# Expected sibling directory (or set STL_DATA_DIR)
export STL_DATA_DIR=../stl-hackathon-2026-grid-starter
npm run pipeline
npm run verify-export
```

---

## Data Attribution & License

- **Source Code:** MIT License ([LICENSE](LICENSE)).
- **Match Telemetry:** Powered by **GRID** (`stl-hackathon-2026-grid-starter`). Raw GRID data files are proprietary and are **not** included in this repository. Only aggregated statistics, zone densities, and tactical summaries are served in the demo in accordance with Section 4(b) of the hackathon Data License.
- VALORANT is a trademark of Riot Games, Inc. This project is not endorsed by Riot Games, Cloud9, or JetBrains.
