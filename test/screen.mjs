import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createCaseController} from '../src/app/controller.ts'

const cases=JSON.parse(readFileSync(new URL('../fixtures/cases.json',import.meta.url),'utf8'))
const flowSeeds=JSON.parse(readFileSync(new URL('../fixtures/flow-seeds.json',import.meta.url),'utf8'))
const ctl=createCaseController({cases,flowSeeds})

// BK-2436 starts with a same-number conflict: two paired source texts, five voyage nodes and a blocking triage state.
assert.equal(ctl.c.id,'BK-2436')
assert.equal(ctl.decisionView().compare.length,2)
assert.equal(ctl.decisionView().alert,'block')
assert.equal(ctl.decisionView().legs.length,5)
ctl.inspectReceipt(ctl.decisionView().compare[0])
assert.equal(ctl.activeTab,'evidence')
assert.equal(ctl.detailView().rows.length,2)

// The same H01/H02 answers and responsibility note produce the 04 manual route through the real flow kernel.
ctl.openRoute()
ctl.updateAnswer(0,'false')
ctl.updateAnswer(1,'true')
ctl.updateReason('码头确认已进场且未装')
const submitted=ctl.submitRoute()
assert.equal(submitted.ok,true)
assert.match(ctl.decisionView().title,/04/)
assert.equal(ctl.decisionView().compare.length,0)
assert.equal(ctl.decisionView().alert,'done')
assert.equal(ctl.flowNow().stage,'04')

// Historical cursors still change the visible confirmation state rather than merely changing evidence selection.
ctl.seek(2)
assert.equal(ctl.decisionView().alert,'wait')
ctl.seek(5)
assert.equal(ctl.decisionView().alert,'done')

// BK-2451 keeps the confirmed connection miss as a blocking state; BK-2418 remains unconfirmed until signed off.
ctl.openCase(2)
assert.match(ctl.decisionView().title,/接驳失约/)
assert.equal(ctl.decisionView().alert,'block')
ctl.openCase(0)
assert.equal(ctl.decisionView().alert,'wait')
assert.ok(ctl.observations.some(o=>o.step==='submit'&&o.ref==='04'))
assert.ok(ctl.observations.some(o=>o.step==='open'))
console.log('Screen controller OK, DOM-independent business flow')
