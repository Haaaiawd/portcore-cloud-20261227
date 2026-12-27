# PortCore R10 Demo Addendum — 模拟数据链路与报告截图

This addendum is mandatory. Read it with `PORTCORE-SHEET-STATUS.md` and `design/sheet-style/R10-BRIEF.md`.

## Goal
Deliver a reproducible front-end demo using demo data. The screenshot story must come from the real built product and the same simulated state that drives the table, timeline, evidence, records and export. Do not claim a real backend or real AI.

## Persistence and reset
- Add versioned browser-local persistence for demo flows, manual actions, appended receipts, authorization/review/receipt/closure state and replay position if practical.
- Reload must restore the last meaningful demo state.
- Provide a visible `重置演示数据` control. It clears only PortCore's versioned demo key and restores the exact seeded state. It must not clear unrelated site storage.
- If full persistence is technically incompatible with the controller, implement an explicit export/import snapshot and document the limitation. Never fake persistence in a screenshot.
- Clearly label the dataset as `模拟数据 / Demo` in the worksheet toolbar.

## Required BK-2436 walkthrough
Actually perform and verify:
1. Default case sheet shows `HBL-2436` and `HBL-2436B` under the same BK-2436 case/booking/container.
2. Expand BK-2436. One timeline shows loaded-vs-still-in-yard conflict and the human gate.
3. Select the anomaly. Source, occurredAt vs receivedAt and verbatim receipt text are visible.
4. Perform the manual route decision; decision, owner and next step update.
5. Show both bills' authorization states and enter the missing authorization from the seeded customer reply.
6. Execution review blocks with a readable reason before prerequisites are complete, then allows after completion.
7. Register the execution receipt and show it in timeline/records.
8. Append stage-advancing evidence; stale manual signoff is detected.
9. Explicit re-confirmation restores manual currency.
10. Close only after sign/receipt/authorization prerequisites pass; show closed read-only state.
11. Export JSON and verify real append order of manual actions, authorizations, reviews, receipts and evidence.
12. Reload after a meaningful action and prove restoration; reset and prove seeded state returns.

Negative checks:
- READY never auto-executes.
- Earlier replay cursor never reveals future receipts.
- Switching cases never mixes bills, boxes or flows.
- Reset leaves unrelated localStorage entries intact.
- An invalid/incomplete authorization or review produces visible, actionable feedback.

If a domain rule blocks a step with the current fixture, follow the valid prerequisite sequence and document it. Do not weaken business rules for the demo.

## Screenshot set (real built product)
Capture at 1440x900 unless noted:
- `01-case-records.png`: default compact spreadsheet-style case sheet.
- `02-bk2436-expanded.png`: expanded row with single timeline, anomaly and human gate.
- `03-conflict-detail.png`: contradictory original receipts and occurred/received metadata.
- `04-manual-decision.png`: manual decision form or confirmed decision state.
- `05-authorization.png`: per-bill authorization state/action.
- `06-execution-review.png`: readable block/allow result.
- `07-receipt-timeline.png`: new receipt visible in timeline and records.
- `08-closed-case.png`: closed state.
- `09-mobile-expanded.png`: 390x844 expanded case.
- `10-dark-mode.png`: dark-mode sheet or expanded case.

`demo-evidence.json` must map each file to scenario, prerequisites, visible values, viewport and source artifact SHA-256. `report-captions.md` must contain one factual Chinese caption per image. Clearly say simulated data; do not imply production or real-AI validation.

## Acceptance
- Main story uses visible UI controls. Test hooks may assist setup/verification but must not replace the visible walkthrough.
- Existing business assertions remain intact. Only obsolete actor-swimlane layout assertions may be updated, with equivalent replacement checks.
- Parent will independently rerun tests, inspect screenshots and execute the chain. Agent self-report is not acceptance.
