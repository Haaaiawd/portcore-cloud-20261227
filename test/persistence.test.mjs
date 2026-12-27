import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCaseController, DEFAULT_DEMO_NOW, DEMO_STORAGE_KEY} from '../src/app/controller.ts'

const casesData = JSON.parse(readFileSync(new URL('../fixtures/cases.json', import.meta.url), 'utf8'))
const flowSeedsData = JSON.parse(readFileSync(new URL('../fixtures/flow-seeds.json', import.meta.url), 'utf8'))

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null
    },
    setItem(k, v) {
      map.set(k, String(v))
    },
    removeItem(k) {
      map.delete(k)
    },
    dump() {
      return Object.fromEntries(map.entries())
    },
  }
}

test('default controller starts with all cases collapsed and no automatic execution on READY', () => {
  const storage = makeMemoryStorage()
  const ctl = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})
  assert.equal(ctl.expandedCaseId, null)
  // BK-2418 is READY / 05 loaded by default, yet must never auto-execute
  const s0 = ctl.caseSummary(0)
  assert.equal(s0.caseId, 'BK-2418')
  assert.equal(s0.verdictCode, 'READY')
  assert.equal(ctl.flowFor().executions?.length ?? 0, 0)
  // BK-2436 summary shows both HBL-2436 and HBL-2436B under the same case/box
  const s1 = ctl.caseSummary(1)
  assert.equal(s1.caseId, 'BK-2436')
  assert.deepEqual(
    s1.bills.map((b) => b.billId),
    ['HBL-2436', 'HBL-2436B']
  )
  assert.equal(s1.box, 'PCOU 362436 2')
})

test('versioned persistence restores manual route, authorizations, review, receipt, evidence, cursor and theme across reload', () => {
  const storage = makeMemoryStorage({'unrelated.app.key': 'preserve-me'})
  const ctl1 = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})

  // Expand BK-2436
  ctl1.toggleExpand(1)
  assert.equal(ctl1.expandedCaseId, 'BK-2436')

  // Confirm manual route 04
  ctl1.openRoute()
  ctl1.updateAnswer(0, 'false')
  ctl1.updateAnswer(1, 'true')
  ctl1.updateReason('船公司书面确认未装船，码头确认重箱已在场内，按 04 分流。')
  assert.equal(ctl1.submitRoute().ok, true)

  // Execution review blocks before full auth
  ctl1.openFlow('execute')
  ctl1.updateFlowField('check', true)
  ctl1.updateFlowField('note', '授权未齐前尝试执行复核，验证阻断留痕。')
  const blockedRes = ctl1.submitFlow()
  assert.equal(blockedRes.ok, false)
  assert.match(blockedRes.error, /复核阻断/)
  ctl1.cancelFlow()

  // Authorize both HBL-2436 and HBL-2436B
  for (const bill of ['HBL-2436', 'HBL-2436B']) {
    ctl1.openFlow('auth', bill)
    ctl1.updateFlowField('check', true)
    ctl1.updateFlowField('note', `${bill} 客户书面确认船期、费用与操作范围。`)
    assert.equal(ctl1.submitFlow().ok, true)
  }

  // Execution review allows after full auth, and does NOT auto-record receipt
  ctl1.openFlow('execute')
  ctl1.updateFlowField('check', true)
  ctl1.updateFlowField('note', '两票授权、预算报价、舱位和四项许可均已逐票核对。')
  assert.equal(ctl1.submitFlow().ok, true)
  assert.equal(ctl1.flowView().receiptAction, null, 'READY/allowed review must not auto-execute')

  // Register execution receipt
  ctl1.openFlow('receipt')
  ctl1.updateFlowField('check', true)
  ctl1.updateFlowField('note', '报关行与码头返回实际操作号 OP-2436-01。')
  assert.equal(ctl1.submitFlow().ok, true)

  // Append LOADED evidence -> stale signoff detected
  ctl1.openFlow('evidence')
  ctl1.updateFlowField('kind', 'LOADED')
  ctl1.updateFlowField('occur', '2026-12-23T12:10')
  ctl1.updateFlowField('check', true)
  ctl1.updateFlowField('note', '船公司补传实际装船回执，确认已装上续程船。')
  assert.equal(ctl1.submitFlow().ok, true)
  assert.equal(ctl1.flowNow().manualStatus.reviewRequired, true)

  // Set dark theme
  ctl1.setTheme('dark')

  // Verify storage wrote ONLY PortCore versioned key while leaving unrelated key intact
  const dumped = storage.dump()
  assert.equal(dumped['unrelated.app.key'], 'preserve-me')
  assert.ok(dumped[DEMO_STORAGE_KEY])
  const parsed = JSON.parse(dumped[DEMO_STORAGE_KEY])
  assert.equal(parsed.schemaVersion, 1)

  // Simulate reload with a brand new controller using the same storage
  const ctl2 = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})
  assert.equal(ctl2.expandedCaseId, 'BK-2436')
  assert.equal(ctl2.c.id, 'BK-2436')
  assert.equal(ctl2.theme, 'dark')
  assert.equal(ctl2.c.events.length, 7)
  assert.equal(ctl2.flowNow().manualStatus.reviewRequired, true)
  assert.equal(ctl2.flowView().fullBills, 2)
  assert.equal(ctl2.flowView().receiptAction?.event?.operationId, 'OP-2436-01')

  // Earlier replay cursor never reveals appended future LOADED receipt
  ctl2.seekAndStop(5)
  assert.equal(ctl2.rows().length, 6)
  assert.equal(ctl2.flowNow().manualStatus.reviewRequired, false)

  // Reset clears ONLY PortCore key and restores exact seeded state
  ctl2.resetDemo()
  assert.equal(storage.getItem(DEMO_STORAGE_KEY), null)
  assert.equal(storage.getItem('unrelated.app.key'), 'preserve-me')
  assert.equal(ctl2.expandedCaseId, null)
  assert.equal(ctl2.cases[1].events.length, 6)
  assert.equal(ctl2.caseSummary(1).fullAuthCount, 0)
  assert.equal(ctl2.caseSummary(1).hasConflict, true)
})

test('corrupted or mismatched schemaVersion storage falls back safely to seeded state', () => {
  const badJsonStorage = makeMemoryStorage({[DEMO_STORAGE_KEY]: '{not-valid-json'})
  const ctlA = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage: badJsonStorage})
  assert.equal(ctlA.expandedCaseId, null)
  assert.equal(ctlA.cases[1].events.length, 6)

  const wrongVersionStorage = makeMemoryStorage({
    [DEMO_STORAGE_KEY]: JSON.stringify({schemaVersion: 999, expandedCaseId: 'BK-2418'}),
  })
  const ctlB = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage: wrongVersionStorage})
  assert.equal(ctlB.expandedCaseId, null)
})

test('demo clock defaults to 2026-12-23 12:10 (+08:00), filters future events without rewriting history, persists and resets', () => {
  const storage = makeMemoryStorage()
  const ctl = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})

  // 1. Default demo clock is 2026-12-23T12:10:00+08:00
  assert.equal(ctl.demoNow, DEFAULT_DEMO_NOW)
  assert.equal(ctl.demoNow, '2026-12-23T12:10:00+08:00')

  // 2. Future events (> 12:10) do not leak on BK-2418 (13:00 dup) or BK-2451 (13:30 pending, 14:00 missed)
  const s0At1210 = ctl.caseSummary(0)
  assert.equal(s0At1210.receiptCount, 5, 'BK-2418 hides 13:00 duplicate at 12:10')
  const s2At1210 = ctl.caseSummary(2)
  assert.equal(s2At1210.receiptCount, 3, 'BK-2451 hides 13:30 and 14:00 receipts at 12:10')
  assert.equal(s2At1210.hasMissed, false, 'BK-2451 must not leak future MISSED at 12:10')

  // 3. Advancing demo clock past 13:00 deadline (to 13:05) triggers overdue-unverified via pure deadline check
  ctl.openCase(2)
  assert.equal(ctl.flowNow().tracking.connection.state, 'planned')
  ctl.setDemoNow('2026-12-23T13:05')
  assert.equal(ctl.demoNow, '2026-12-23T13:05:00+08:00')
  assert.equal(ctl.flowNow().tracking.connection.state, 'overdue-unverified')
  assert.equal(ctl.caseSummary(0).receiptCount, 6, 'BK-2418 reveals 13:00 receipt at 13:05')

  // 4. Advancing demo clock to 14:00 reveals 14:00 MISSED without mutating history
  ctl.setDemoNow('2026-12-23T14:00')
  assert.equal(ctl.caseSummary(2).receiptCount, 5)
  assert.equal(ctl.caseSummary(2).hasMissed, true)

  // 5. Moving demo clock back to 12:10 hides future records again without rewriting history
  ctl.setDemoNow('2026-12-23T12:10')
  assert.equal(ctl.caseSummary(2).receiptCount, 3)
  assert.equal(ctl.caseSummary(2).hasMissed, false)
  ctl.setDemoNow('2026-12-23T14:00')
  assert.equal(ctl.caseSummary(2).receiptCount, 5)
  assert.equal(ctl.caseSummary(2).hasMissed, true)

  // 6. Demo clock persists across reload and reset restores default 12:10
  const ctlReloaded = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})
  assert.equal(ctlReloaded.demoNow, '2026-12-23T14:00:00+08:00')
  ctlReloaded.resetDemo()
  assert.equal(ctlReloaded.demoNow, DEFAULT_DEMO_NOW)
})

test('demo clock rejects occurredAt later than now and accepts equal-time occurredAt', () => {
  const storage = makeMemoryStorage()
  const ctl = createCaseController({cases: casesData, flowSeeds: flowSeedsData, storage})
  ctl.openCase(1) // BK-2436

  // Confirm 04 route first so LOADED evidence option is available
  ctl.openRoute()
  ctl.updateAnswer(0, 'false')
  ctl.updateAnswer(1, 'true')
  ctl.updateReason('船公司回复未装船，码头确认重箱已在场内。')
  assert.equal(ctl.submitRoute().ok, true)

  // Reject occurredAt later than demoNow (2026-12-25 16:00 > 2026-12-23 12:10)
  ctl.openFlow('evidence')
  ctl.updateFlowField('kind', 'LOADED')
  ctl.updateFlowField('occur', '2026-12-25T16:00')
  ctl.updateFlowField('check', true)
  ctl.updateFlowField('note', '模拟补录未来时间的装船回执，应被系统时间拒绝。')
  const futureRes = ctl.submitFlow()
  assert.equal(futureRes.ok, false)
  assert.match(futureRes.error, /不能晚于当前系统时间/)

  // Reject 1 minute after demoNow (2026-12-23 12:11 > 2026-12-23 12:10)
  ctl.updateFlowField('occur', '2026-12-23T12:11')
  const plus1MinRes = ctl.submitFlow()
  assert.equal(plus1MinRes.ok, false)
  assert.match(plus1MinRes.error, /不能晚于当前系统时间/)

  // Accept equal-time occurredAt (2026-12-23 12:10 === 2026-12-23 12:10)
  ctl.updateFlowField('occur', '2026-12-23T12:10')
  const equalRes = ctl.submitFlow()
  assert.equal(equalRes.ok, true, equalRes.error)

  // Advance demo clock to 2026-12-25 16:00 -> now 2026-12-25 16:00 equal-time ARRIVED is accepted
  ctl.setDemoNow('2026-12-25T16:00')
  ctl.openFlow('evidence')
  ctl.updateFlowField('kind', 'ARRIVED')
  ctl.updateFlowField('occur', '2026-12-25T16:00')
  ctl.updateFlowField('check', true)
  ctl.updateFlowField('note', '系统时间调至 12/25 16:00 后补录同点到港回执。')
  const equalFutureRes = ctl.submitFlow()
  assert.equal(equalFutureRes.ok, true, equalFutureRes.error)

  // Moving clock back to 2026-12-23 12:10 hides the 12/25 ARRIVED receipt without deleting history
  ctl.setDemoNow('2026-12-23T12:10')
  assert.equal(ctl.visibleEvents().some((r) => r.kind === 'ARRIVED'), false)
  ctl.setDemoNow('2026-12-25T16:00')
  assert.equal(ctl.visibleEvents().some((r) => r.kind === 'ARRIVED'), true)
})
