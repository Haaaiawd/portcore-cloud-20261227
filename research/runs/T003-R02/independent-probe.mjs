import assert from 'node:assert/strict'
process.chdir('/home/haa/sites/portcore-task003')
const {reviewExecution, recordExecution} = await import('/home/haa/sites/portcore-task003/src/core.ts')
const {makeExecutionSnapshot, makeExecutionRequest, makePreparationRequest} = await import('/home/haa/sites/portcore-task003/test/execution-fixture.mjs')

const cases = []
const probe = (name, fn) => { try { fn(); cases.push({name, pass: true}) } catch (error) { cases.push({name, pass: false, error: error.message}); process.exitCode = 1 } }

probe('full authorization does not override missing affected-bill scope', () => {
  const s = makeExecutionSnapshot(); s.bills = s.bills.map(b => ({...b, affected: false}))
  const result = reviewExecution(s, makeExecutionRequest())
  assert.equal(result.allowed, false)
  assert.ok(result.missingEvidence.some(x => x.includes('受影响分提单范围')))
})
probe('shared execute cannot omit declared bill coverage silently', () => {
  const s = makeExecutionSnapshot(); const r = {...makeExecutionRequest(), billIds: ['H1']}
  const result = reviewExecution(s, r)
  // The server may evaluate all affected bills for safety, but the declared coverage must be explicit.
  assert.equal(result.allowed, false)
  assert.ok(result.missingEvidence.some(x => x.includes('全部受影响')))
})
probe('duplicate request bill identifiers are rejected', () => {
  const s = makeExecutionSnapshot(); const r = {...makeExecutionRequest(), billIds: ['H1','H1','H2']}
  assert.throws(() => reviewExecution(s, r), /BAD_INPUT/)
})
probe('unversioned execute cannot bypass stale request detection', () => {
  const s = makeExecutionSnapshot(); const r = {...makeExecutionRequest(), proposalVersion: null}
  assert.equal(reviewExecution(s, r).allowed, false)
})
probe('request after snapshot time is rejected', () => {
  const s = makeExecutionSnapshot(); const r = {...makeExecutionRequest(), submittedAt: '2026-12-24T16:05:00+08:00'}
  assert.equal(reviewExecution(s, r).allowed, false)
})
probe('receipt for a different plan version cannot satisfy idempotency', () => {
  const s = makeExecutionSnapshot(); const r = makeExecutionRequest()
  const event = {type:'receipt', operationId:'OP-X', requestKey:r.key, receiptId:'EX-X', at:'2026-12-23T16:20:00+08:00', evidenceId:'EX-X', planVersion:999}
  const after = recordExecution(s,event)
  const result = reviewExecution(after,r)
  assert.equal(result.duplicate, false)
  assert.equal(result.allowed, true)
})
probe('prepare cannot mutate execution history by using an existing execute key', () => {
  const s = makeExecutionSnapshot(); const execute = makeExecutionRequest()
  const after = recordExecution(s,{type:'receipt',operationId:'OP-1',requestKey:execute.key,receiptId:'EX-1',at:'2026-12-23T16:20:00+08:00',evidenceId:'EX-1',planVersion:1})
  const prep = {...makePreparationRequest(), key:execute.key}
  assert.equal(reviewExecution(after,prep).duplicate, false)
})
console.log(JSON.stringify({cases, passed: cases.filter(x=>x.pass).length, total: cases.length}, null, 2))
