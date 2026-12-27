# PortCore R10 — MSC-style UI, OOCL-style expansion, demo chain

First read `PORTCORE-SHEET-STATUS.md` and `design/sheet-style/R10-DEMO-ADDENDUM.md`. You are the only writer in this worktree. Implement, test, capture screenshots and commit. Do not deploy, merge main, modify `.skeinn/`, touch another worktree, access real accounts/data/credentials, or use destructive git commands.

## Latest user instruction
> UI按照MSC做，展开学习OOCL

## References — open all three before coding
1. `design/interaction/r11/reference-msc-ui.jpg` — **UI authority**. Match the clean MSC carrier-site visual and interaction language: white background, simple quiet header, restrained controls, aligned list rows, clear typography and spacing, vessel/voyage plus ETA/service composition, clear detail affordance. Do not copy MSC logo/brand or imply affiliation.
2. `design/interaction/r11/reference-carrier-ux.jpg` — **Expansion authority**. Match the OOCL interaction: compact schedule list; click one record; expand just that record into a vertical timeline with concise dated milestones and inline details. Do not use actor swimlanes.
3. `design/interaction/r11/reference-excel-logic-only.jpg` — logic only. Learn one record per row, useful summary fields and scan-friendly relationships. Do NOT turn the UI into an Excel grid/spreadsheet skin.

The previous spreadsheet-skin brief is superseded. Do not combine Excel grid styling, old swimlanes or floating hero cards with this direction.

## Required UI
- Default page: MSC-like case schedule/list. One case per row, clean white surface, thin subtle separators, strong hierarchy, compact but readable rows, quiet toolbar and restrained status color.
- Show useful summary fields: case/booking, status, affected B/L, POD, vessel/voyage, ETA/current milestone, and a clear expand/detail affordance. Use actual fixtures only.
- Sorting/filtering may be added only if simple and useful; do not add admin/dashboard clutter.
- All visible business text >=14px. Do not achieve density with tiny type.
- Mobile must remain clear, with no page-level horizontal overflow.

## Required expansion
- Clicking a case expands only that row in place; collapse is obvious.
- OOCL-style vertical timeline on one axis: normal milestones, anomaly/conflict points, late/duplicate receipts, planned connection and human gates.
- Anomaly selection shows source, occurredAt vs receivedAt, verbatim receipts and consequence.
- Case details are connected and progressively disclosed: identity, itinerary, proposal, authorization per bill, permits, evidence/history, next action/owner.
- Replay hides future receipts. Case switching never leaks state.

## Preserve framework and semantics
- Keep React + Vite + Tailwind v4 + Shadcn new-york + Lucide; no new runtime dependency.
- Preserve controller/kernel/domain rules and all existing actions: manual signoff, authorization, execution review, receipt, evidence, pause/resume, reassessment, close, replay, export.
- READY stays human-gated.
- Keep Tailwind scanning scoped to source and verify three-state build SHA equality.

## Demo chain and screenshots
- Fulfill `design/sheet-style/R10-DEMO-ADDENDUM.md`: local persistence, reset-only-PortCore-key, full BK-2436 chain, negative checks.
- Capture 10 real-product screenshots under `design/interaction/r11/` using the filenames/scenarios in the addendum. The default screenshot must clearly look like the MSC list reference; expanded screenshots must clearly follow OOCL.
- Write `demo-evidence.json`, Chinese `report-captions.md`, and `implementation-notes.md` in the same directory.

## Tests and commit
- Pass `npm test`, `npm run typecheck`, `npm run build`, existing view/browser-flow tests and new persistence/chain tests.
- Do not weaken business assertions; update obsolete layout selectors only with equivalent coverage.
- Commit: `feat: MSC-style case UI with OOCL timeline and demo chain (R10)`.
- Report HEAD, changed files, exact test/chain results, screenshots and unverified items. Stop after commit; parent reviews and deploys. Keep R7 online.
