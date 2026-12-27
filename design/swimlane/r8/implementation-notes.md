# PortCore R8 — Swimlane-First & Case-Centric Overhaul Notes

Date: 2026-12-27  
Branch: `feat/portcore-swimlane`  
Artifact: `dist/Case.html` (SHA-256 `075897c90baeacae1f9976c84422cbe24d0a8423a031351e1b6772c892787963`, verified deterministic across 3 builds: clean-first, clean-second, and feedback-third)

## What Changed

### 1. Removed Full-Width Top Navigation Bar (`src/app/App.tsx`, `src/index.css`)
- Deleted `.workbench-topbar` and all sticky full-width header chrome.
- Brand (`港序 / 案件工作台`), case switcher (`#list`), segmented view switch (`#tab-process`, `#tab-evidence`, `#tab-records`), cursor clock (`#date` / `#clock`), replay (`#play`), and export (`#export` / `#mobileExport`) now sit directly as quiet floating controls on the salt-mist canvas (`#F7F6F2` light / `#0E1318` dark).
- Result: zero full-width navbar band eating vertical space; the elevated floating Case Hero Sheet takes command immediately at `y = 71px` on desktop (`1440×900`).

### 2. Case-Centric Identity Cluster & Explicit Simulated Metadata (`fixtures/cases.json`, `src/app/controller.ts`, `src/app/swimlane-model.ts`, `src/app/ProcessPage.tsx`)
- Added explicit simulated display metadata to all three demo fixtures while retaining original `id`, `ship`, `box`, `port`, `code`, `transfer`, and `events` unchanged:
  - `BK-2418`: `bookingNo: "BK-2418-BKG"`, `vessel: "PACIFIC PINE"`, `voyage: "062E"`, `PCOU 362418 2`, `HBL-2418`
  - `BK-2436`: `bookingNo: "BK-2436-BKG"`, `vessel: "CORAL SEA"`, `voyage: "018E"`, `PCOU 362436 2`, `HBL-2436` + `HBL-2436B` (`同箱 2 票`)
  - `BK-2451`: `bookingNo: "BK-2451-BKG"`, `vessel: "OCEAN LARK"`, `voyage: "112E"`, `PCOU 362451 2`, `HBL-2451`
- Added optional display metadata fields (`bookingNo?`, `vessel?`, `voyage?`) to `CaseData` in `src/app/controller.ts` with zero business logic changes.
- Built the connected `#caseIdentity` cluster directly inside the top of the floating hero surface above the swimlane, visibly exposing `Case ID → Booking No`, `Vessel + Voyage`, `Container → All Affected House Bills`, and `Route + Target Delivery` at both `1440×900` and `390×844` without opening any menu.

### 3. Enlarged Hero Swimlane & Dark-Mode SVG Support (`src/app/SwimlaneChart.tsx`, `src/index.css`)
- Embedded `#swimlane` seamlessly into the floating Case Hero Sheet with enlarged desktop geometry (`laneHeights = [118, 118, 108, 114]`, `topM = 52`, full floating width `1382px × 608.5px` — **67.6% of the 1440×900 first screen**, bottom at `y = 845.5px–847.5px`).
- Migrated SVG `PALETTE` tokens to CSS custom properties (`var(--card)`, `var(--background)`, `var(--border)`, `var(--primary)`, `var(--ok)`, `var(--warn)`, `var(--bad)`, `var(--ai)`, etc.) so dark mode renders natively inside the swimlane canvas as well as surrounding surfaces.
- Kept all interactive node semantics (`data-node`, keyboard Arrow/Enter/Escape navigation, vertical tether pointer, `#nodeInspector`, `#prev`/`#range`/`#next`/`#count`, Stage-05 `#miles`).

### 4. Rebuilt Below-Graph Operational Story, Itinerary & Case Dossier (`src/app/swimlane-model.ts`, `src/app/ProcessPage.tsx`)
- Replaced the cluttered stack of dense capsule rows, 6-column admin strip, and detached metadata footer with three calm, editorial, human-readable zones:
  1. **Plain-Language Situation Story & Next Action**:
     - Left (`story-surface`): explains in plain Chinese what happened and why the process is frozen, alerted, or normal (e.g., for `BK-2436`, immediately explains that one receipt claims loaded while another says still in yard, paired with side-by-side `#compare` verbatim cards and clickable arrived written replies).
     - Right (`action-story-card`): states the exact next step, responsible owner (`#ownerText`), explicit human-gate boundary (clarifying `READY` never auto-executes), and readable operational constraints (`#blockerBox` / `#blockerText` + `#action`).
  2. **Voyage Itinerary & Physical Position (`本票行程与当前位置`)**:
     - Human-language itinerary narrative covering origin (`厦门`), transfer (`釜山` when applicable), destination (`洛杉矶 / 长滩 / 奥克兰` + UN/LOCODE), current physical stage, remaining legs, and target/latest delivery dates (`2027-01-19 / 2027-01-20`).
     - Connected horizontal milestone track (`提空箱 → 重箱进场 → 首程装船 → [中转接驳] → 目的港到港提货 → 送达与签收`), where linked stops select the corresponding swimlane node.
  3. **Structured Case Operational Dossier (`当前方案与作业条件` + `逐票客户授权` + collapsible rules & H13–H20 ledger)**:
     - Consolidates Skeinn case details (`proposalVersion`, `operation`, `scope`, `amount/currency/budget`, `payer`, `space`, 4 permits, per-bill authorization status with customer reply quotes such as `HBL-2436B`'s partial schedule-only consent, quiet 6-checkpoint `#phaseLine`, collapsible `#causalToggle` / `#causalDock` rules & verbatim receipts, and collapsible `#execDetails` / `#execGrid` H13–H20 ledger) plus quiet navigation links to Evidence and Records.

## How Itinerary Is Explained
- `buildSwimlaneModel()` computes `model.itinerary` from verified replay records (`BOOKED`, `PICKED`, `GATED`, `LOADED`, `MISSED`, `CONNECT`, `ARRIVED`, `AVAILABLE`, `DELIVERED`, `SIGN`) and flow proposal metadata (`deliveryDate`, `requiredBy`) without ever leaking future cursor records.
- In the hero header, `#heading` + UN/LOCODE + `#caseIdentity` establish the route (`厦门 → [釜山] → 目的港`), vessel/voyage, container, and delivery target immediately.
- Below the story, the dedicated `本票行程与当前位置` section pairs a plain-language paragraph explaining current physical location and remaining legs with an interactive multi-stop visual progress track synced to swimlane nodes.

## How the Next Action Is Communicated
- A **single unique primary CTA** in Deep Harbor Blue (`#183652` light / `#6AA2CE` dark) sits in the hero header beside the responsible owner (`#ownerText`) — `#editRoute` (`核对箱况并签认`) for `BK-2436`, `#authBtn` (`录入客户授权`) for `BK-2418`, `#reassessBtn` (`失约后重评`) for `BK-2451` — remaining above the fold on both desktop (`1440×900`) and mobile (`390×844`).
- The right-hand `下一步怎么做` card below the swimlane explains in plain language *what* clicking that action accomplishes, *who* owns it, *what* remains blocked, and explicitly reinforces that `READY` never triggers automatic execution.

## Test & Verification Results
- `npm run typecheck`: **PASS** (0 errors)
- `npm test`: **PASS** (`136/136` passed across `core`, `events`, `confirmation`, `execution`, `flow`, `research/recorder`)
- Deterministic 3-build SHA-256 check (`dist/Case.html` clean-1 / clean-2 / feedback-3): **PASS** (`075897c90baeacae1f9976c84422cbe24d0a8423a031351e1b6772c892787963` identical across all 3 builds; Tailwind v4 `source(".")` stays scoped to `src/`)
- `python3 test/view.py`: **PASS** (`1440 OK`, `1024 OK`, `390 OK` — verifies `>=14px` minimum font across all visible text, sole Deep Harbor Blue primary CTA, `#nodeInspector`, `#compare`, replay cursor, manual triage, export, and zero horizontal overflow)
- `python3 test/browser-flow.py`: **PASS** (`59` assertions, `27` snapshots, `0` console/page errors — verifies 02→03→04→05 progression, direct 04 entry, dual-bill authorization, execution gate, receipt, stale-signoff detection, missed-connection reassessment, pause/resume, closure gate, export parity, and mobile 390×844 primary CTA above fold)
- R8 identity & layout Playwright audit (`capture_r8.py`): **PASS** (verified `.workbench-topbar` absent, `#caseIdentity` visibly exposes case ID, bookingNo, vessel, voyage, container, and all affected HBLs without opening a menu at `1440×900` and `390×844`, zero cross-case leakage, `BK-2436` shows both `HBL-2436` and `HBL-2436B`, zero horizontal overflow)
- `python3 test/policy.py`: **PASS** (`31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`)
- `node --experimental-strip-types eval/gates.mjs`: **PASS** (`04 | false allows 0/9 | valid allows 3/3`)

## Screenshots Captured (`design/swimlane/r8/`)
- Desktop (`1440×900` full-page): `bk2418-desktop.png`, `bk2436-desktop.png`, `bk2451-desktop.png`
- Desktop (`1440×900` viewport hero proof): `bk2436-desktop-hero.png`
- Selected-node detail (`#nodeInspector`): `bk2436-node-detail.png`
- Action form (`#routeForm`): `bk2436-action-form.png`
- Dark mode verification: `bk2436-dark.png`
- Mobile (`390×844` full-page + hero proof): `bk2418-mobile.png`, `bk2436-mobile.png`, `bk2451-mobile.png`, `bk2436-mobile-hero.png`

## Known Limitations
- `bookingNo`, `vessel`, and `voyage` in `fixtures/cases.json` are simulated demo display metadata derived for clarity (`BK-2418-BKG`, `BK-2436-BKG`, `BK-2451-BKG`), not live carrier/ERP records.
- Dark mode is supported via the `.dark` root class and adaptive CSS custom properties (verified in `bk2436-dark.png`), while the default initial load remains Salt-Mist day mode without adding extra theme-switch chrome to the floating controls.
- Deployment to `portcore.byhaa.cc` and branch merge to `main` are intentionally left untouched per R8 instructions; backend/real AI integration remains out of scope for this UI round.
