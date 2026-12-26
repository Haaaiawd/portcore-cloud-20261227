import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewExecution,recordExecution} from '../src/core.ts'
import {makeExecutionSnapshot,makeExecutionRequest,makePreparationRequest,executionReceipt} from './execution-fixture.mjs'

const review=(snapshot,request=makeExecutionRequest())=>reviewExecution(snapshot,request)
const has=(rows,part)=>rows.some(x=>x.includes(part))
const instant=(base,deltaMs=0)=>new Date(Date.parse(base)+deltaMs).toISOString()

test('complete per-bill authorization and separate verified resources allow first execution',()=>{
 const result=review(makeExecutionSnapshot())
 assert.equal(result.allowed,true)
 assert.equal(result.duplicate,false)
 assert.equal(result.operationId,null)
 assert.deepEqual(result.reasons,[])
 assert.deepEqual(result.missingEvidence,[])
 assert.equal(result.checks.manual,'pass')
 assert.equal(result.checks.quote,'pass')
 assert.equal(result.checks.space,'pass')
 assert.equal(result.checks.authorization,'pass')
 assert.deepEqual(result.checks.permits,{declaration:'pass',inspection:'pass',release:'pass',yard:'pass'})
})

test('shared execute allows the complete affected-bill declaration in any order',()=>{
 const snapshot=makeExecutionSnapshot()
 for(const billIds of [['H1','H2'],['H2','H1']]){
  const result=review(snapshot,{...makeExecutionRequest(),billIds})
  assert.equal(result.allowed,true)
  assert.deepEqual(result.reasons,[])
  assert.deepEqual(result.missingEvidence,[])
 }
})

for(const [label,billIds,reasonPart] of [
 ['omits an affected bill',['H1'],'H2'],
 ['is empty',[],'未显式声明']
]){
 test('shared execute declaration '+label+' and is rejected with the full-scope evidence gap',()=>{
  const snapshot=makeExecutionSnapshot()
  const request={...makeExecutionRequest(),billIds}
  const result=review(snapshot,request)
  assert.equal(result.allowed,false)
  assert.ok(has(result.reasons,reasonPart))
  assert.ok(has(result.missingEvidence,'全部受影响分提单范围'))
 })
}

test('shared execute declaration containing a non-affected bill is rejected',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.bills[1].affected=false
 const request={...makeExecutionRequest(),billIds:['H1','H2']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'非受影响分提单'))
 assert.ok(has(result.reasons,'H2'))
 assert.ok(has(result.missingEvidence,'全部受影响分提单范围'))
})

test('shared execute declaration containing an unknown bill still exposes the full-scope evidence gap',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makeExecutionRequest(),billIds:['H1','H9']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'不在案件范围'))
 assert.ok(has(result.missingEvidence,'正确受影响票号'))
 assert.ok(has(result.missingEvidence,'全部受影响分提单范围'))
})

test('duplicate bill identifiers in any request are rejected as bad input',()=>{
 const snapshot=makeExecutionSnapshot()
 assert.throws(()=>review(snapshot,{...makeExecutionRequest(),billIds:['H1','H1','H2']}),/BAD_INPUT: request\.billIds 重复/)
 assert.throws(()=>review(snapshot,{...makePreparationRequest(),billIds:['H2','H2']}),/BAD_INPUT: request\.billIds 重复/)
})

test('unversioned execute is rejected instead of bypassing version binding',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makeExecutionRequest(),proposalVersion:null}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'缺少当前方案版本'))
 assert.ok(has(result.missingEvidence,'当前方案版本请求'))
})

test('execute request later than the snapshot time is rejected',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makeExecutionRequest(),submittedAt:'2026-12-24T16:05:00+08:00'}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'晚于快照时间'))
 assert.ok(has(result.missingEvidence,'不晚于快照时间的请求'))
})

test('customer authorization later than the snapshot is rejected by absolute time',()=>{
 const snapshot=makeExecutionSnapshot()
 const future=instant(snapshot.asOf,30*60*1000)
 assert.ok(future<snapshot.asOf,'test uses a future instant whose UTC text sorts before the local snapshot text')
 for(const bill of snapshot.bills)bill.authorization.source.at=future
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(result.reasons.some(x=>/授权.*晚于快照时间|未来回复/.test(x)))
 assert.ok(result.missingEvidence.some(x=>x.includes('授权')&&x.includes('快照时间')))
})

test('customer authorization at exactly the snapshot instant is allowed across timezone representations',()=>{
 const snapshot=makeExecutionSnapshot()
 const equal=instant(snapshot.asOf)
 assert.notEqual(equal,snapshot.asOf)
 for(const bill of snapshot.bills)bill.authorization.source.at=equal
 const result=review(snapshot)
 assert.equal(result.allowed,true)
 assert.deepEqual(result.reasons,[])
})

test('manual confirmation later than the snapshot is rejected by absolute time',()=>{
 const snapshot=makeExecutionSnapshot()
 const future=instant(snapshot.asOf,30*60*1000)
 assert.ok(future<snapshot.asOf,'test uses a future instant whose UTC text sorts before the local snapshot text')
 snapshot.manual.confirmedAt=future
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(result.reasons.some(x=>/人工.*晚于快照时间|未来人工/.test(x)))
 assert.ok(result.missingEvidence.some(x=>x.includes('人工')&&x.includes('快照时间')))
})

test('manual confirmation at exactly the snapshot instant is allowed across timezone representations',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.confirmedAt=instant(snapshot.asOf)
 const result=review(snapshot)
 assert.equal(result.allowed,true)
 assert.deepEqual(result.reasons,[])
})

test('future execution events cannot be recorded and boundary-time events are allowed',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const future=instant(snapshot.asOf,60*1000)
 assert.throws(()=>recordExecution(snapshot,{...executionReceipt(request),at:future}),/BAD_INPUT: execution event.*(晚于快照时间|未来)/)
 const boundary=instant(snapshot.asOf)
 assert.notEqual(boundary,snapshot.asOf)
 const history=recordExecution(snapshot,{...executionReceipt(request),at:boundary})
 assert.equal(history.executions.length,1)
 assert.equal(review(history,request).duplicate,true)
 for(const [type,targetKey] of [['correction','corrects'],['restoration','restores']]){
  const event={
   type,operationId:'OP-FUTURE-'+type,[targetKey]:'OP-0001',receiptId:'EX-FUTURE-'+type,
   at:future,evidenceId:'FUTURE-'+type,note:'未来事件',planVersion:1
  }
  assert.throws(()=>recordExecution(history,event),/BAD_INPUT: execution event.*(晚于快照时间|未来)/)
  assert.equal(history.executions.length,1)
 }
})

test('review does not treat a future receipt as completed',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const futureReceipt={...executionReceipt(request),at:instant(snapshot.asOf,60*1000)}
 const corrupted={...snapshot,executions:[futureReceipt]}
 const result=reviewExecution(corrupted,request)
 assert.equal(result.allowed,false)
 assert.equal(result.duplicate,false)
 assert.equal(result.operationId,null)
 assert.ok(result.reasons.some(x=>/未来|晚于快照时间/.test(x)))
 assert.ok(result.missingEvidence.some(x=>x.includes('办理历史')&&x.includes('快照时间')))
})

test('review rejects snapshots containing future correction or restoration events',()=>{
 const request=makeExecutionRequest()
 for(const [type,targetKey] of [['correction','corrects'],['restoration','restores']]){
  const snapshot=makeExecutionSnapshot()
  const baseRequest={...request,key:'REQ-OTHER'}
  const baseReceipt={...executionReceipt(baseRequest,'OP-BASE'),at:snapshot.asOf}
  const futureEvent={
   type,operationId:'OP-FUTURE-READ-'+type,[targetKey]:'OP-BASE',receiptId:'EX-FUTURE-READ-'+type,
   at:instant(snapshot.asOf,60*1000),evidenceId:'FUTURE-READ-'+type,note:'未来事件',planVersion:1
  }
  const corrupted={...snapshot,executions:[baseReceipt,futureEvent]}
  const result=reviewExecution(corrupted,request)
  assert.equal(result.allowed,false)
  assert.ok(result.reasons.some(x=>/未来|晚于快照时间/.test(x)))
 }
})

test('a receipt bound to another proposal version does not satisfy idempotency',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const mismatched={...executionReceipt(request,'OP-OLD-VERSION'),planVersion:999}
 const history=recordExecution(snapshot,mismatched)
 assert.equal(history.executions.length,1)
 assert.deepEqual(history.executions[0],mismatched)
 const result=review(history,request)
 assert.equal(result.duplicate,false)
 assert.equal(result.operationId,null)
 assert.equal(result.allowed,true)
 assert.deepEqual(result.reasons,[])
 const completed=recordExecution(history,executionReceipt(request))
 assert.equal(completed.executions.length,2)
 const duplicate=review(completed,request)
 assert.equal(duplicate.duplicate,true)
 assert.equal(duplicate.operationId,'OP-0001')
 assert.equal(duplicate.allowed,false)
})

test('a receipt bound to the current proposal version still satisfies idempotency',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const history=recordExecution(snapshot,executionReceipt(request))
 const result=review(history,request)
 assert.equal(result.duplicate,true)
 assert.equal(result.allowed,false)
 assert.equal(result.operationId,'OP-0001')
})

test('same-box two bills with only one consent block the shared operation',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.bills[1].authorization=null
 const request={...makeExecutionRequest(),shared:false,billIds:['H1']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.authorization,'fail')
 assert.ok(has(result.reasons,'共同操作'))
 assert.ok(has(result.reasons,'H2'))
 assert.ok(has(result.reasons,'未回复'))
 assert.ok(has(result.missingEvidence,'H2'))
 assert.equal(result.checks.quote,'pass')
 assert.equal(result.checks.space,'pass')
})

test('independent quotation preparation may continue while shared execution is blocked',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.bills[1].authorization=null
 assert.equal(review(snapshot).allowed,false)
 const preparation=review(snapshot,makePreparationRequest())
 assert.equal(preparation.allowed,true)
 assert.equal(preparation.operationId,null)
 assert.deepEqual(preparation.reasons,[])
})

test('request cannot target a bill outside the case snapshot',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makePreparationRequest(),billIds:['H9']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'票号'))
 assert.ok(has(result.missingEvidence,'正确受影响票号'))
})

test('schedule-only consent does not authorize cost or execution',()=>{
 const snapshot=makeExecutionSnapshot()
 for(const bill of snapshot.bills){
  bill.authorization.status='partial'
  bill.authorization.agreed=['schedule']
 }
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'只同意船期'))
 assert.ok(has(result.missingEvidence,'费用授权'))
})

test('unknown cost is missing evidence rather than zero',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.amount=null
 snapshot.proposal.quote={state:'pending',amount:null,currency:null,evidenceId:null}
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.quote,'fail')
 assert.ok(has(result.reasons,'费用待确认'))
 assert.ok(has(result.missingEvidence,'当前报价'))
 assert.ok(!has(result.reasons,'超预算 ¥1200'))
 assert.ok(!has(result.reasons,'授权已失效'))
})

test('confirmed quote without currency is incomplete evidence',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.quote.currency=null
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.quote,'fail')
 assert.ok(has(result.missingEvidence,'币种'))
})

test('price change invalidates old authorization and matching new authorization restores execution',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.version=2
 snapshot.proposal.amount=1400
 snapshot.proposal.budget=1500
 snapshot.proposal.quote={state:'confirmed',amount:1400,currency:'CNY',evidenceId:'QUOTE-V2'}
 const stale=review(snapshot,{...makeExecutionRequest(),proposalVersion:2})
 assert.equal(stale.allowed,false)
 assert.ok(has(stale.reasons,'授权已失效'))
 assert.ok(has(stale.reasons,'金额'))
 for(const bill of snapshot.bills){
  bill.authorization.proposalVersion=2
  bill.authorization.amount=1400
  bill.authorization.source={evidenceId:'REPLY-'+bill.billId+'-V2',text:bill.billId+' 客户同意 V2 费用 1400 元',at:'2026-12-23T16:10:00+08:00'}
 }
 const restored=review(snapshot,{...makeExecutionRequest(),proposalVersion:2})
 assert.equal(restored.allowed,true)
 assert.deepEqual(restored.reasons,[])
})

test('operation and scope changes invalidate matching-version authorization',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.version=2
 snapshot.proposal.operation='MOVE_AND_REBOOK'
 snapshot.proposal.scope=['CUSTOMS_CANCEL','MOVE_BOX','REBOOK']
 for(const bill of snapshot.bills)bill.authorization.proposalVersion=2
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'操作'))
 assert.ok(has(result.reasons,'范围'))
 assert.ok(has(result.missingEvidence,'当前方案版本授权'))
})

for(const [label,mutate,expectedPart] of [
 ['payer',snapshot=>{snapshot.proposal.payer='SHIPPER'},'承担方'],
 ['currency',snapshot=>{snapshot.proposal.currency='USD';snapshot.proposal.quote.currency='USD'},'币种'],
 ['delivery date',snapshot=>{snapshot.proposal.deliveryDate='2027-01-20'},'交期']
]){
 test(label+' change invalidates matching-version authorization',()=>{
  const snapshot=makeExecutionSnapshot()
  snapshot.proposal.version=2
  mutate(snapshot)
  for(const bill of snapshot.bills)bill.authorization.proposalVersion=2
  const result=review(snapshot)
  assert.equal(result.allowed,false)
  assert.ok(has(result.reasons,expectedPart))
 })
}

for(const [key,label,missing] of [
 ['yard','场站许可','场站移箱许可'],
 ['inspection','查验','查验解除'],
 ['release','放行','海关放行'],
 ['declaration','申报','报关申报']
]){
 test('missing '+label+' evidence blocks execution without hiding other dimensions',()=>{
  const snapshot=makeExecutionSnapshot()
  snapshot.proposal.permits[key]={state:'missing',evidenceId:null}
  const result=review(snapshot)
  assert.equal(result.allowed,false)
  assert.equal(result.checks.permits[key],'fail')
  assert.ok(has(result.reasons,label))
  assert.ok(has(result.missingEvidence,missing))
  for(const other of Object.keys(result.checks.permits))if(other!==key)assert.equal(result.checks.permits[other],'pass')
 })
}

test('negative operational conclusions must carry evidence',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.permits.yard={state:'failed',evidenceId:null}
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'否定结论缺少证据'))
 assert.ok(has(result.missingEvidence,'否定依据'))
})

test('unreleased inspection and missing release are distinct blockers',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.permits.inspection={state:'pending',evidenceId:null}
 snapshot.proposal.permits.release={state:'missing',evidenceId:null}
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'查验未解除'))
 assert.ok(has(result.reasons,'放行'))
 assert.ok(has(result.missingEvidence,'查验解除'))
 assert.ok(has(result.missingEvidence,'海关放行'))
})

test('waitlist space is not confirmed space',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.space={state:'waitlist',evidenceId:'SPACE-WAITLIST-1'}
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.space,'fail')
 assert.ok(has(result.reasons,'候补舱位'))
 assert.ok(has(result.missingEvidence,'落实舱位'))
 assert.equal(result.checks.quote,'pass')
})

test('expired request version is stale even when snapshot is otherwise executable',()=>{
 const request={...makeExecutionRequest(),proposalVersion:0}
 const result=review(makeExecutionSnapshot(),request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'请求版本过期'))
 assert.ok(has(result.missingEvidence,'当前方案版本'))
})

test('over-budget and late delivery are independent blockers',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.budget=1100
 snapshot.proposal.requiredBy='2027-01-18'
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'超预算'))
 assert.ok(has(result.reasons,'超出交期'))
 assert.ok(has(result.missingEvidence,'预算'))
 assert.ok(has(result.missingEvidence,'交期'))
})

test('refusal or partial reply without original source is not valid evidence',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.bills[0].authorization.status='refused'
 snapshot.bills[0].authorization.source=null
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'授权缺少原文来源'))
 assert.ok(has(result.missingEvidence,'客户授权原文'))
})

for(const [label,mutate,part] of [
 ['timeout',auth=>{auth.status='pending';auth.replyDeadline='2026-12-23T15:30:00+08:00'},'超时'],
 ['ambiguous',auth=>{auth.status='ambiguous'},'含糊'],
 ['refused',auth=>{auth.status='refused'},'拒绝']
]){
 test(label+' customer reply cannot become complete authorization',()=>{
  const snapshot=makeExecutionSnapshot()
  mutate(snapshot.bills[0].authorization)
  const result=review(snapshot)
  assert.equal(result.allowed,false)
  assert.ok(has(result.reasons,part))
 })
}

test('duplicate execution submission returns the first operation number',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 assert.equal(review(snapshot,request).allowed,true)
 const executed=recordExecution(snapshot,executionReceipt(request))
 const duplicate=review(executed,request)
 assert.equal(duplicate.allowed,false)
 assert.equal(duplicate.duplicate,true)
 assert.equal(duplicate.operationId,'OP-0001')
 assert.ok(has(duplicate.reasons,'重复提交'))
 assert.equal(executed.executions.filter(x=>x.type==='receipt').length,1)
})

test('correction and restoration append history without overwriting the original receipt',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 let history=recordExecution(snapshot,executionReceipt(request))
 const original=structuredClone(history.executions[0])
 history=recordExecution(history,{type:'correction',operationId:'OP-0002',corrects:'OP-0001',receiptId:'EX-CORRECT-1',at:'2026-12-23T17:00:00+08:00',evidenceId:'CORRECTION-EVIDENCE-1',note:'场站回执更正',planVersion:1})
 history=recordExecution(history,{type:'restoration',operationId:'OP-0003',restores:'OP-0001',receiptId:'EX-RESTORE-1',at:'2026-12-23T18:00:00+08:00',evidenceId:'RESTORE-EVIDENCE-1',note:'补证后恢复',planVersion:1})
 assert.equal(history.executions.length,3)
 assert.deepEqual(history.executions[0],original)
 assert.equal(history.executions[1].corrects,'OP-0001')
 assert.equal(history.executions[1].planVersion,1)
 assert.equal(history.executions[2].restores,'OP-0001')
 assert.equal(history.executions[2].planVersion,1)
 assert.equal(review(history,request).operationId,'OP-0001')
})

test('correction and restoration must bind the target receipt proposal version',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const history=recordExecution(snapshot,executionReceipt(request))
 const wrongCorrection={type:'correction',operationId:'OP-0002',corrects:'OP-0001',receiptId:'EX-CORRECT-WRONG',at:'2026-12-23T17:00:00+08:00',evidenceId:'CORRECTION-EVIDENCE-WRONG',note:'跨版本更正',planVersion:2}
 const wrongRestoration={type:'restoration',operationId:'OP-0003',restores:'OP-0001',receiptId:'EX-RESTORE-WRONG',at:'2026-12-23T18:00:00+08:00',evidenceId:'RESTORE-EVIDENCE-WRONG',note:'跨版本恢复',planVersion:2}
 assert.throws(()=>recordExecution(history,wrongCorrection),/BAD_INPUT: execution event 更正方案版本/)
 assert.throws(()=>recordExecution(history,wrongRestoration),/BAD_INPUT: execution event 恢复方案版本/)
 assert.equal(history.executions.length,1)
 const corrupted={...history,executions:[...history.executions,wrongCorrection]}
 assert.throws(()=>reviewExecution(corrupted,request),/BAD_INPUT: snapshot\.executions 更正方案版本/)
})

test('missing evidence can be supplied in a later snapshot and execution recovers',()=>{
 const before=makeExecutionSnapshot()
 before.proposal.permits.yard={state:'missing',evidenceId:null}
 const blocked=review(before)
 assert.equal(blocked.allowed,false)
 assert.ok(has(blocked.missingEvidence,'场站移箱许可'))
 const after=structuredClone(before)
 after.proposal.permits.yard={state:'verified',evidenceId:'YARD-MOVE-PERMIT-2'}
 const recovered=review(after)
 assert.equal(recovered.allowed,true)
 assert.deepEqual(recovered.missingEvidence,[])
})

test('unconfirmed manual triage blocks execution',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual=null
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.reasons,'人工分流未确认'))
 assert.ok(has(result.missingEvidence,'H01'))
})

test('candidate route is not a manual confirmation',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.result=null
 snapshot.manual.evidenceIds=[]
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'候选路径不能代替人工确认'))
 assert.ok(has(result.missingEvidence,'人工确认'))
})

test('negative manual triage conclusions require binding evidence',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.evidenceIds=['H01-SHIPCO-NOT-LOADED']
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'人工分流结论缺少证据'))
 assert.ok(has(result.missingEvidence,'H02'))
})

test('manual triage evidence must exist in the replay snapshot',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.evidenceIds=['H01-FABRICATED','H02-FABRICATED']
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'人工分流结论缺少证据'))
 assert.ok(has(result.missingEvidence,'有效证据'))
})

test('client-side counts or model-generated convenience fields are rejected',()=>{
 const snapshot={...makeExecutionSnapshot(),clientCounts:{authorizedBills:2},modelSays:{authorized:true}}
 assert.throws(()=>review(snapshot),/BAD_INPUT/)
})
