import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewExecution,recordExecution} from '../src/core.ts'
import {makeExecutionSnapshot,makeExecutionRequest,makePreparationRequest,executionReceipt,permitEvidence} from './execution-fixture.mjs'

const review=(snapshot,request=makeExecutionRequest())=>reviewExecution(snapshot,request)
const has=(rows,part)=>rows.some(x=>x.includes(part))
const instant=(base,deltaMs=0)=>new Date(Date.parse(base)+deltaMs).toISOString()
const testEvidenceKey=record=>JSON.stringify([record.caseId,record.source,record.eventId])
const addTestRecord=(snapshot,record)=>{
 snapshot.replay.records.push(record)
 const id=testEvidenceKey(record)
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 return id
}
const testRecord=(eventId,source,kind,overrides={})=>({
 caseId:'BK-2418',source,eventId,kind,
 occurredAt:'2026-12-23T09:58:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
 billId:'H1',boxId:'BOX1',payload:{actual:true},...overrides
})
const testReply=(eventId,source,question,answer,overrides={})=>testRecord(eventId,source,'REPLY',{
 payload:{actual:true,question,answer},...overrides
})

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

test('the same request key stays idempotent across proposal versions',()=>{
 const first=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const history=recordExecution(first,executionReceipt(request,'OP-V1'))
 const second=structuredClone(first)
 second.proposal.version=2
 second.proposal.amount=1250
 second.proposal.budget=1500
 second.proposal.quote={state:'confirmed',amount:1250,currency:'CNY',evidenceId:'QUOTE-V2'}
 for(const bill of second.bills){
  bill.authorization.proposalVersion=2
  bill.authorization.amount=1250
  bill.authorization.source={evidenceId:'REPLY-'+bill.billId+'-V2',text:bill.billId+' 客户同意 V2 费用 1250 元',at:'2026-12-23T16:10:00+08:00'}
 }
 second.executions=history.executions
 const retry={...request,proposalVersion:2}
 const result=reviewExecution(second,retry)
 assert.equal(result.allowed,false)
 assert.equal(result.duplicate,true)
 assert.equal(result.operationId,'OP-V1')
 assert.ok(has(result.reasons,'重复提交'))
 assert.throws(()=>recordExecution(second,executionReceipt(retry,'OP-V2')),/BAD_INPUT: execution event 重复幂等键/)
 assert.equal(second.executions.length,1)
})

test('different request keys are not permanently misclassified as duplicates',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const history=recordExecution(snapshot,executionReceipt(request))
 const separate=review(history,{...request,key:'REQ-MOVE-002'})
 assert.equal(separate.allowed,true)
 assert.equal(separate.duplicate,false)
 assert.equal(separate.operationId,null)
})

test('reusing a request key for different business payload is an explicit conflict',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const partial={...request,billIds:['H1']}
 const history=recordExecution(snapshot,executionReceipt(partial,'OP-PARTIAL'))
 const result=review(history,request)
 assert.equal(result.allowed,false)
 assert.equal(result.duplicate,false)
 assert.equal(result.operationId,'OP-PARTIAL')
 assert.ok(has(result.reasons,'幂等键冲突'))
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

test('legacy receipts without request payload are explicit conflicts rather than silent duplicates',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const legacy=executionReceipt(request,'OP-LEGACY')
 delete legacy.request
 const history={...snapshot,executions:[legacy]}
 const result=review(history,request)
 assert.equal(result.allowed,false)
 assert.equal(result.duplicate,false)
 assert.equal(result.operationId,'OP-LEGACY')
 assert.ok(has(result.reasons,'幂等键冲突'))
 assert.throws(()=>recordExecution(history,executionReceipt(request,'OP-RETRY')),/BAD_INPUT: execution event 重复幂等键/)
})


test('new receipts without request payload are rejected at write time',()=>{
 const snapshot=makeExecutionSnapshot()
 const request=makeExecutionRequest()
 const receipt=executionReceipt(request,'OP-NEW-MISSING-PAYLOAD')
 delete receipt.request
 assert.throws(()=>recordExecution(snapshot,receipt),/BAD_INPUT: execution event .*payload/)
 assert.equal(snapshot.executions.length,0)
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

test('inquiry prepare cannot carry execution scope',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makePreparationRequest(),scope:['CUSTOMS_CANCEL','MOVE_BOX'],billIds:['H1','H2']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'准备动作范围超出独立询价边界')||has(result.reasons,'准备动作不能覆盖执行范围'))
 assert.ok(has(result.missingEvidence,'准备动作'))
})

test('execution-like operation labels are not safe prepare operations',()=>{
 const snapshot=makeExecutionSnapshot()
 for(const scope of [['CUSTOMS_CANCEL','MOVE_BOX'],['QUOTE']]){
  const request={...makePreparationRequest(),operation:'MOVE_BOX_AS_PREPARE',scope,billIds:['H1','H2']}
  const result=review(snapshot,request)
  assert.equal(result.allowed,false)
  assert.ok(has(result.reasons,'准备动作不在安全白名单'))
  assert.ok(has(result.missingEvidence,'独立的询价或准备动作'))
 }
})

test('prepare cannot relabel the current execution operation',()=>{
 const snapshot=makeExecutionSnapshot()
 const request={...makePreparationRequest(),operation:'MOVE_BOX',scope:['CUSTOMS_CANCEL','MOVE_BOX'],billIds:['H1','H2']}
 const result=review(snapshot,request)
 assert.equal(result.allowed,false)
 assert.ok(has(result.reasons,'准备动作'))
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

test('failed permit conclusions require real semantically matching negative evidence',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.permits.yard={state:'failed',evidenceId:'FABRICATED-NOT-IN-EVIDENCE-STORE'}
 const fabricated=review(snapshot)
 assert.equal(fabricated.allowed,false)
 assert.equal(fabricated.checks.permits.yard,'fail')
 assert.ok(has(fabricated.reasons,'否定结论缺少有效证据'))
 assert.ok(has(fabricated.missingEvidence,'场站许可否定依据'))
 assert.ok(!has(fabricated.reasons,'FABRICATED-NOT-IN-EVIDENCE-STORE'))
 const mismatched=makeExecutionSnapshot()
 mismatched.evidenceStore.push(permitEvidence('YARD-VERIFIED-AS-FAILED','yard','场站移箱许可确认'))
 mismatched.proposal.permits.yard={state:'failed',evidenceId:'YARD-VERIFIED-AS-FAILED'}
 const wrongSemantics=review(mismatched)
 assert.equal(wrongSemantics.allowed,false)
 assert.ok(has(wrongSemantics.reasons,'否定结论缺少有效证据'))
 assert.ok(has(wrongSemantics.missingEvidence,'场站许可否定依据'))
 const bound=makeExecutionSnapshot()
 bound.evidenceStore.push(permitEvidence('YARD-FAILED-1','yard','码头明确拒绝移箱','failed'))
 bound.proposal.permits.yard={state:'failed',evidenceId:'YARD-FAILED-1'}
 const negative=review(bound)
 assert.equal(negative.allowed,false)
 assert.ok(has(negative.reasons,'场站许可未通过（证据 YARD-FAILED-1）'))
 assert.ok(!has(negative.missingEvidence,'场站许可否定依据'))
})

test('yard permit evidence must bind the reviewed box',()=>{
 const snapshot=makeExecutionSnapshot()
 const evidence=snapshot.evidenceStore.find(row=>row.evidenceId==='YARD-MOVE-PERMIT-1')
 evidence.boxId=null
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.permits.yard,'fail')
 assert.ok(has(result.reasons,'场站许可缺少有效证据'))
 assert.ok(has(result.missingEvidence,'场站移箱许可'))
})

test('verified permit evidence must exist in the evidence store',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.proposal.permits.yard={state:'verified',evidenceId:'FABRICATED-POSITIVE-PERMIT'}
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.permits.yard,'fail')
 assert.ok(has(result.reasons,'场站许可缺少有效证据'))
 assert.ok(has(result.missingEvidence,'场站移箱许可'))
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
 after.evidenceStore.push(permitEvidence('YARD-MOVE-PERMIT-2','yard','场站移箱许可补证'))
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

test('manual triage rejects extra answers even when every id exists in replay',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.path=[false,true,null,true]
 snapshot.manual.evidenceIds=[...snapshot.manual.evidenceIds,snapshot.replay.evidenceIds[0],snapshot.replay.evidenceIds[1]]
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.reasons,'合法确认路径'))
})

test('manual triage rejects missing answers rather than treating them as confirmed',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.path=[false]
 snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0]]
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.reasons,'合法确认路径'))
})

test('manual evidence received after confirmation cannot bind that confirmation',()=>{
 const snapshot=makeExecutionSnapshot()
 const evidence=snapshot.replay.records.find(row=>row.eventId==='H01-NEG')
 evidence.receivedAt='2026-12-23T15:00:00+08:00'
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.missingEvidence,'H01 分流结论有效证据'))
})

test('manual triage evidence cannot be reused across confirmation positions',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],snapshot.manual.evidenceIds[0]]
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.missingEvidence,'相互独立'))
})

test('manual reply evidence must bind the reviewed box',()=>{
 const snapshot=makeExecutionSnapshot()
 for(const id of snapshot.manual.evidenceIds){
  const record=snapshot.replay.records.find(row=>JSON.stringify([row.caseId,row.source,row.eventId])===id)
  delete record.boxId
 }
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.missingEvidence,'H01 分流结论语义对应证据'))
 assert.ok(has(result.missingEvidence,'H02 分流结论语义对应证据'))
})

test('manual triage evidence must semantically match the confirmed answer',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual.evidenceIds=[snapshot.replay.evidenceIds[0],snapshot.replay.evidenceIds[1]]
 const result=review(snapshot)
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(has(result.missingEvidence,'H01 分流结论语义对应证据'))
 assert.ok(has(result.missingEvidence,'H02 分流结论语义对应证据'))
})

test('actual stage receipts can semantically bind positive manual answers',()=>{
 const snapshot=makeExecutionSnapshot()
 const gated={caseId:'BK-2418',source:'码头',eventId:'H02-GATED-ACTUAL',kind:'GATED',occurredAt:'2026-12-23T10:00:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',billId:'H1',boxId:'BOX1',payload:{actual:true}}
 snapshot.replay.records.push(gated)
 const id=JSON.stringify([gated.caseId,gated.source,gated.eventId])
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],id]
 const result=review(snapshot)
 assert.equal(result.allowed,true)
 assert.equal(result.checks.manual,'pass')
})

test('all four legal manual paths remain structurally valid',()=>{
 const addReply=(snapshot,eventId,source,question,answer)=>{
  const record={caseId:'BK-2418',source,eventId,kind:'REPLY',occurredAt:'2026-12-23T09:59:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',billId:'H1',boxId:'BOX1',payload:{actual:true,question,answer}}
  snapshot.replay.records.push(record)
  const id=JSON.stringify([record.caseId,record.source,record.eventId])
  snapshot.replay.evidenceIds.push(id)
  return id
 }
 for(const [result,path,select] of [
  ['05',[true],ids=>[ids.h01Pos]],
  ['04',[false,true],ids=>[ids.h01Neg,ids.h02Pos]],
  ['03',[false,false,true],ids=>[ids.h01Neg,ids.h02Neg,ids.h03Pos]],
  ['02',[false,false,false],ids=>[ids.h01Neg,ids.h02Neg,ids.h03Neg]]
 ]){
  const snapshot=makeExecutionSnapshot()
  const ids={
   h01Neg:snapshot.manual.evidenceIds[0],
   h02Pos:snapshot.manual.evidenceIds[1],
   h01Pos:addReply(snapshot,'H01-POS','船公司','H01',true),
   h02Neg:addReply(snapshot,'H02-NEG','码头','H02',false),
   h03Pos:addReply(snapshot,'H03-POS','车队','H03',true),
   h03Neg:addReply(snapshot,'H03-NEG','堆场','H03',false)
  }
  snapshot.manual.result=result
  snapshot.manual.path=path
  snapshot.manual.evidenceIds=select(ids)
  const decision=review(snapshot)
  assert.equal(decision.reasons.some(x=>x.includes('合法确认路径')||x.includes('结论缺少证据')||x.includes('记录与结论不一致')),false)
  assert.equal(decision.allowed,result==='04')
 }
})



test('stage-changing evidence received after manual confirmation requires re-review',()=>{
 const snapshot=makeExecutionSnapshot()
 const loaded={caseId:'BK-2418',source:'船公司',eventId:'LATE-LOADED-AFTER-MANUAL',kind:'LOADED',occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00',billId:'H1',boxId:'BOX1',payload:{actual:true}}
 snapshot.replay.records.push(loaded)
 const id=JSON.stringify([loaded.caseId,loaded.source,loaded.eventId])
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 snapshot.replay.stage='05'
 const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(result.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(result))
 assert.ok(result.missingEvidence.some(x=>/重审|人工/.test(x)),JSON.stringify(result))
})


test('backdated contradictory loaded evidence after manual confirmation still requires re-review',()=>{
 const snapshot=makeExecutionSnapshot()
 const loaded={caseId:'BK-2418',source:'船公司',eventId:'BACKDATED-LOADED-AFTER-MANUAL',kind:'LOADED',occurredAt:'2026-12-23T09:30:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00',billId:'H1',boxId:'BOX1',payload:{actual:true}}
 snapshot.replay.records.push(loaded)
 const id=JSON.stringify([loaded.caseId,loaded.source,loaded.eventId])
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(result.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(result))
})


test('later picked or corrected gated evidence that changes the box path requires re-review',()=>{
 const scenarios=[
  ['picked regression',testRecord('LATE-PICKED-REGRESSION','车队','PICKED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'})],
  ['gated correction',testRecord('E3','fixture','GATED',{occurredAt:'2026-12-23T10:00:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00',payload:{actual:false}})]
 ]
 for(const [label,record] of scenarios){
  const snapshot=makeExecutionSnapshot()
  addTestRecord(snapshot,record)
  const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
  assert.equal(result.allowed,false,label+' '+JSON.stringify(result))
  assert.equal(result.checks.manual,'fail',label)
  assert.ok(result.reasons.some(x=>/重审|新证据/.test(x)),label+' '+JSON.stringify(result))
 }
})

test('supporting or irrelevant evidence after manual confirmation does not block execution',()=>{
 const scenarios=[
  ['late historical picked',testRecord('LATE-HISTORICAL-PICKED','车队','PICKED',{occurredAt:'2026-12-23T08:55:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'})],
  ['later reaffirmed gated',testRecord('LATE-CONFIRMING-GATED','码头','GATED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'})],
  ['unrelated customer reply',testReply('H04-UNRELATED','客户','H04',false,{receivedAt:'2026-12-23T17:00:00+08:00'})],
  ['unrelated operational note',testRecord('OPS-NOTE','码头','NOTE',{receivedAt:'2026-12-23T17:00:00+08:00'})]
 ]
 for(const [label,record] of scenarios){
  const snapshot=makeExecutionSnapshot()
  addTestRecord(snapshot,record)
  const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
  assert.equal(result.allowed,true,label+' '+JSON.stringify(result))
  assert.deepEqual(result.reasons,[],label)
 }
})

test('exact duplicate stage receipt received again after confirmation does not require re-review',()=>{
 const snapshot=makeExecutionSnapshot()
 const original=snapshot.replay.records.find(row=>row.eventId==='E3')
 addTestRecord(snapshot,{...original,receivedAt:'2026-12-23T17:00:00+08:00'})
 const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(result.allowed,true,JSON.stringify(result))
 assert.deepEqual(result.reasons,[])
})


test('retransmission of any pre-confirmation conflicting version does not require a new signoff',()=>{
 const snapshot=makeExecutionSnapshot()
 const original=snapshot.replay.records.find(row=>row.eventId==='E3')
 const correction={...original,receivedAt:'2026-12-23T12:00:00+08:00',payload:{actual:false}}
 addTestRecord(snapshot,correction)
 const retransmission={...original,receivedAt:'2026-12-23T17:00:00+08:00'}
 addTestRecord(snapshot,retransmission)
 const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(result.allowed,true,JSON.stringify(result))
 assert.deepEqual(result.reasons,[])
})


test('retransmitted contradictory evidence already known at confirmation does not require another signoff',()=>{
 for(const [label,record] of [
  ['loaded stage',testRecord('KNOWN-LOADED-BEFORE-MANUAL','船公司','LOADED',{occurredAt:'2026-12-23T09:40:00+08:00',receivedAt:'2026-12-23T10:30:00+08:00'})],
  ['authoritative reply',testReply('KNOWN-H01-CONTRADICTION','船公司','H01',true,{occurredAt:'2026-12-23T09:55:00+08:00',receivedAt:'2026-12-23T10:30:00+08:00'})]
 ]){
  const snapshot=makeExecutionSnapshot()
  addTestRecord(snapshot,record)
  assert.equal(review(snapshot).allowed,true,label+' baseline '+JSON.stringify(review(snapshot)))
  addTestRecord(snapshot,{...record,receivedAt:'2026-12-23T17:00:00+08:00'})
  const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
  assert.equal(result.allowed,true,label+' retransmission '+JSON.stringify(result))
 }
})

test('contradictory authoritative reply after manual confirmation requires re-review',()=>{
 const snapshot=makeExecutionSnapshot()
 addTestRecord(snapshot,testReply('H01-CONTRADICTS-MANUAL','船公司','H01',true,{occurredAt:'2026-12-23T16:55:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 const result=review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(result.allowed,false)
 assert.equal(result.checks.manual,'fail')
 assert.ok(result.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(result))
})


test('contradictory evidence exactly at confirmation time is an unresolved same-time conflict',()=>{
 for(const [label,makeRecord] of [
  ['loaded stage',at=>testRecord('EQUAL-LOADED-CONFLICT','船公司','LOADED',{occurredAt:at,receivedAt:at})],
  ['authoritative reply',at=>testReply('EQUAL-H01-CONFLICT','船公司','H01',true,{occurredAt:at,receivedAt:at})]
 ]){
  const snapshot=makeExecutionSnapshot()
  addTestRecord(snapshot,makeRecord(snapshot.manual.confirmedAt))
  const result=review(snapshot)
  assert.equal(result.allowed,false,label+' '+JSON.stringify(result))
  assert.equal(result.checks.manual,'fail',label)
  assert.ok(result.reasons.some(x=>/重审|新证据|同时/.test(x)),label+' '+JSON.stringify(result))
 }
})

test('evidence exactly at manual confirmation time can bind that confirmation',()=>{
 const snapshot=makeExecutionSnapshot()
 const at=snapshot.manual.confirmedAt
 snapshot.manual.evidenceIds=[
  addTestRecord(snapshot,testReply('H01-NEG-EQUAL','船公司','H01',false,{occurredAt:at,receivedAt:at})),
  addTestRecord(snapshot,testReply('H02-POS-EQUAL','码头','H02',true,{occurredAt:at,receivedAt:at}))
 ]
 const result=review(snapshot)
 assert.equal(result.allowed,true,JSON.stringify(result))
 assert.equal(result.checks.manual,'pass')
})

test('new explicit confirmation after re-review restores execution',()=>{
 const stale=makeExecutionSnapshot()
 addTestRecord(stale,testRecord('LATE-LOADED-FOR-RECOVERY','船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 const blocked=review(stale,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 assert.equal(blocked.allowed,false)
 assert.ok(blocked.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(blocked))
 const recovered=structuredClone(stale)
 const correction=addTestRecord(recovered,testReply('H01-NEG-RECONFIRMED','船公司','H01',false,{occurredAt:'2026-12-23T17:10:00+08:00',receivedAt:'2026-12-23T17:15:00+08:00'}))
 recovered.manual.evidenceIds=[correction,recovered.manual.evidenceIds[1]]
 recovered.manual.confirmedAt='2026-12-23T17:30:00+08:00'
 const result=review(recovered,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:45:00+08:00'})
 assert.equal(result.allowed,true,JSON.stringify(result))
 assert.deepEqual(result.reasons,[])
})


test('stage-changing evidence follows the asOf visibility boundary',()=>{
 const make=(receivedAt)=>{
  const snapshot=makeExecutionSnapshot()
  addTestRecord(snapshot,testRecord('LATE-LOADED-ASOF-'+receivedAt,'船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt}))
  return review(snapshot,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'})
 }
 assert.equal(make('2026-12-23T18:00:01+08:00').allowed,true)
 const boundary=make('2026-12-23T18:00:00+08:00')
 assert.equal(boundary.allowed,false)
 assert.ok(boundary.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(boundary))
})

test('positive actual stage receipts must come from the responsible business source',()=>{
 const keyOf=record=>JSON.stringify([record.caseId,record.source,record.eventId])
 const addRecord=(snapshot,record)=>{
  snapshot.replay.records.push(record)
  const id=keyOf(record)
  snapshot.replay.evidenceIds.push(id)
  snapshot.replay.revision=snapshot.replay.records.length
  return id
 }
 const actual=(eventId,source,kind)=>({
  caseId:'BK-2418',source,eventId,kind,
  occurredAt:'2026-12-23T09:58:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
  billId:'H1',boxId:'BOX1',payload:{actual:true}
 })
 const reply=(eventId,source,question,answer)=>({
  caseId:'BK-2418',source,eventId,kind:'REPLY',
  occurredAt:'2026-12-23T09:59:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
  billId:'H1',boxId:'BOX1',payload:{actual:true,question,answer}
 })
 const configure=(snapshot,index,source)=>{
  const kind=['LOADED','GATED','PICKED'][index]
  const positive=addRecord(snapshot,actual('H0'+(index+1)+'-ACTUAL-'+source,source,kind))
  if(index===0){
   snapshot.manual.result='05';snapshot.manual.path=[true];snapshot.manual.evidenceIds=[positive]
  }else if(index===1){
   snapshot.manual.result='04';snapshot.manual.path=[false,true];snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],positive]
  }else{
   const h02No=addRecord(snapshot,reply('H02-NEG-FOR-H03','码头','H02',false))
   snapshot.manual.result='03';snapshot.manual.path=[false,false,true];snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],h02No,positive]
  }
 }
 for(const [index,correctSources,wrongSource] of [
  [0,['船公司','船司'],'码头'],
  [1,['码头','场站'],'船公司'],
  [2,['车队','堆场'],'船公司']
 ]){
  const missing='H0'+(index+1)+' 分流结论语义对应证据'
  for(const source of correctSources){
   const snapshot=makeExecutionSnapshot()
   configure(snapshot,index,source)
   const result=review(snapshot)
   assert.equal(result.missingEvidence.includes(missing),false,'correct source '+source+' '+JSON.stringify(result))
  }
  const snapshot=makeExecutionSnapshot()
  configure(snapshot,index,wrongSource)
  const result=review(snapshot)
  assert.ok(result.missingEvidence.includes(missing),'wrong source '+wrongSource+' must not bind '+missing+': '+JSON.stringify(result))
 }
})

test('negative reply evidence must come from the responsible business source for every manual question',()=>{
 const keyOf=record=>JSON.stringify([record.caseId,record.source,record.eventId])
 const addRecord=(snapshot,record)=>{
  snapshot.replay.records.push(record)
  const id=keyOf(record)
  snapshot.replay.evidenceIds.push(id)
  snapshot.replay.revision=snapshot.replay.records.length
  return id
 }
 const reply=(eventId,source,question,answer)=>({
  caseId:'BK-2418',source,eventId,kind:'REPLY',
  occurredAt:'2026-12-23T09:59:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
  billId:'H1',boxId:'BOX1',payload:{actual:true,question,answer}
 })
 const configure=(snapshot,sources)=>{
  snapshot.manual.result='02'
  snapshot.manual.path=[false,false,false]
  snapshot.manual.evidenceIds=sources.map((source,index)=>addRecord(snapshot,reply('H0'+(index+1)+'-NEG-'+source,source,'H0'+(index+1),false)))
 }
 const correct=['船公司','码头','车队']
 const valid=makeExecutionSnapshot()
 configure(valid,correct)
 const validResult=review(valid)
 for(let index=0;index<3;index++)assert.equal(validResult.missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'),false,JSON.stringify(validResult))
 for(let index=0;index<3;index++){
  const snapshot=makeExecutionSnapshot()
  const sources=[...correct]
  sources[index]='客户'
  configure(snapshot,sources)
  const result=review(snapshot)
  assert.ok(result.missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'),'wrong negative source for H0'+(index+1)+': '+JSON.stringify(result))
 }
})

test('carrier source aliases accept canonical labels but reject shippers negations and compounds',()=>{
 const positiveSources=['船公司','船司','carrier','CARRIER','shipping company','Shipping Line','ocean carrier']
 const negativeSources=['shipper','Shipper','consignor','托运人','发货人','非船公司','不是船公司','not carrier','non-carrier','shipping agent','船代','carrier shipper','terminal carrier','船公司托运人','码头船公司']
 const bindPositive=(source,index)=>{
  const snapshot=makeExecutionSnapshot()
  const id=addTestRecord(snapshot,testRecord('H01-CARRIER-SRC-'+index,source,'LOADED'))
  snapshot.manual.result='05'
  snapshot.manual.path=[true]
  snapshot.manual.evidenceIds=[id]
  return review(snapshot)
 }
 const bindNegativeReply=(source,index)=>{
  const snapshot=makeExecutionSnapshot()
  snapshot.manual.evidenceIds[0]=addTestRecord(snapshot,testReply('H01-CARRIER-NEG-'+index,source,'H01',false))
  return review(snapshot)
 }
 for(const [index,source] of positiveSources.entries()){
  const result=bindPositive(source,index)
  assert.equal(result.missingEvidence.includes('H01 分流结论语义对应证据'),false,'positive carrier alias '+source+' '+JSON.stringify(result))
 }
 for(const [index,source] of negativeSources.entries()){
  const positive=bindPositive(source,index)
  assert.ok(positive.missingEvidence.includes('H01 分流结论语义对应证据'),'invalid carrier source '+source+' '+JSON.stringify(positive))
  const executable=bindNegativeReply(source,index)
  assert.equal(executable.allowed,false,'negative reply from '+source+' must not unlock 04: '+JSON.stringify(executable))
  assert.ok(executable.missingEvidence.includes('H01 分流结论语义对应证据'),'negative reply source '+source+' '+JSON.stringify(executable))
 }
})

test('terminal and trucking source matching rejects the same negation and compound shapes',()=>{
 const bindPositive=(index,source)=>{
  const snapshot=makeExecutionSnapshot()
  const kind=['LOADED','GATED','PICKED'][index]
  const id=addTestRecord(snapshot,testRecord('H0'+(index+1)+'-SRC-BOUNDARY-'+source,source,kind))
  if(index===1){
   snapshot.manual.result='04'
   snapshot.manual.path=[false,true]
   snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],id]
  }else{
   const h02Negative=addTestRecord(snapshot,testReply('H02-NEG-SRC-BOUNDARY-'+source,'码头','H02',false))
   snapshot.manual.result='03'
   snapshot.manual.path=[false,false,true]
   snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],h02Negative,id]
  }
  return review(snapshot)
 }
 for(const [index,source] of [
  [1,'terminal'],
  [1,'container terminal'],
  [1,'yard'],
  [2,'trucking company'],
  [2,'trucker'],
  [2,'depot']
 ]){
  const result=bindPositive(index,source)
  assert.equal(result.missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'),false,'valid source '+source+' '+JSON.stringify(result))
 }
 for(const [index,source] of [
  [1,'非码头'],
  [1,'not terminal'],
  [1,'carrier terminal'],
  [2,'非车队'],
  [2,'not trucking company'],
  [2,'terminal depot']
 ]){
  const result=bindPositive(index,source)
  assert.ok(result.missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'),source+' '+JSON.stringify(result))
 }
})

test('safe quote preparation continues while execute awaits manual re-review',()=>{
 const snapshot=makeExecutionSnapshot()
 addTestRecord(snapshot,testRecord('LATE-LOADED-FOR-QUOTE-PREPARE','船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 const submittedAt='2026-12-23T17:30:00+08:00'
 const execute=review(snapshot,{...makeExecutionRequest(),submittedAt})
 assert.equal(execute.allowed,false)
 assert.ok(execute.reasons.some(x=>/重审|新证据/.test(x)),JSON.stringify(execute))
 const prepare=review(snapshot,{...makePreparationRequest(),submittedAt})
 assert.equal(prepare.allowed,true,JSON.stringify(prepare))
 assert.deepEqual(prepare.reasons,[])
 assert.deepEqual(prepare.missingEvidence,[])
})

test('safe quote preparation remains available before manual triage is resolved',()=>{
 const snapshot=makeExecutionSnapshot()
 snapshot.manual=null
 const execute=review(snapshot)
 assert.equal(execute.allowed,false)
 assert.equal(execute.checks.manual,'fail')
 const prepare=review(snapshot,makePreparationRequest())
 assert.equal(prepare.allowed,true,JSON.stringify(prepare))
 assert.equal(prepare.checks.manual,'not-required')
 assert.deepEqual(prepare.reasons,[])
 assert.deepEqual(prepare.missingEvidence,[])
})

test('prepare whitelist still rejects near spellings empty scope and execution scope',()=>{
 const snapshot=makeExecutionSnapshot()
 for(const operation of ['QUOTE_INQUIRY2','QUOTE-INQUIRY','QUOTE_INQUIRIE']){
  const result=review(snapshot,{...makePreparationRequest(),operation})
  assert.equal(result.allowed,false,operation)
  assert.ok(has(result.reasons,'准备动作不在安全白名单'),operation+' '+JSON.stringify(result))
 }
 for(const scope of [[],['QUOTE','CUSTOMS_CANCEL'],['CUSTOMS_CANCEL','MOVE_BOX']]){
  const result=review(snapshot,{...makePreparationRequest(),scope})
  assert.equal(result.allowed,false,JSON.stringify(scope))
  assert.ok(has(result.reasons,'准备动作范围超出独立询价边界')||has(result.reasons,'准备动作不能覆盖执行范围'),JSON.stringify(scope)+' '+JSON.stringify(result))
 }
})

test('client-side counts or model-generated convenience fields are rejected',()=>{
 const snapshot={...makeExecutionSnapshot(),clientCounts:{authorizedBills:2},modelSays:{authorized:true}}
 assert.throws(()=>review(snapshot),/BAD_INPUT/)
})
