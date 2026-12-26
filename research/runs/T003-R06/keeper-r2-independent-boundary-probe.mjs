import assert from 'node:assert/strict'
process.chdir('/home/haa/sites/portcore-task003')
const {reviewExecution, recordExecution} = await import('/home/haa/sites/portcore-task003/src/core.ts')
const {makeExecutionSnapshot, makeExecutionRequest, makePreparationRequest, executionReceipt, permitEvidence} = await import('/home/haa/sites/portcore-task003/test/execution-fixture.mjs')

const cases=[]
const probe=(name,fn)=>{
 try{fn();cases.push({name,pass:true})}
 catch(error){cases.push({name,pass:false,error:error.message});process.exitCode=1}
}
const keyOf=record=>JSON.stringify([record.caseId,record.source,record.eventId])
const addRecord=(snapshot,record)=>{
 snapshot.replay.records.push(record)
 const id=keyOf(record)
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 return id
}
const reply=(eventId,source,question,answer,overrides={})=>({
 caseId:'BK-2418',source,eventId,kind:'REPLY',
 occurredAt:'2026-12-23T09:59:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
 billId:'H1',boxId:'BOX1',payload:{actual:true,question,answer},...overrides
})
const actual=(eventId,source,kind,overrides={})=>({
 caseId:'BK-2418',source,eventId,kind,
 occurredAt:'2026-12-23T09:58:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
 billId:'H1',boxId:'BOX1',payload:{actual:true},...overrides
})
const review=(s,r=makeExecutionRequest())=>reviewExecution(s,r)
const expectManualRejected=(s,needle='分流')=>{
 const result=review(s)
 assert.equal(result.allowed,false,JSON.stringify(result))
 assert.equal(result.checks.manual,'fail',JSON.stringify(result.checks))
 assert.ok(result.reasons.join('|').includes(needle)||result.missingEvidence.join('|').includes(needle),JSON.stringify(result))
}

probe('baseline execute remains allowed',()=>{
 const result=review(makeExecutionSnapshot())
 assert.equal(result.allowed,true,JSON.stringify(result))
})

probe('all four legal manual paths have no structural/evidence manual failure',()=>{
 for(const [result,path,specs] of [
  ['05',[true],[['H01-POS-X','船公司','H01',true]]],
  ['04',[false,true],[['H01-NEG-X','船公司','H01',false],['H02-POS-X','码头','H02',true]]],
  ['03',[false,false,true],[['H01-NEG-X','船公司','H01',false],['H02-NEG-X','码头','H02',false],['H03-POS-X','车队','H03',true]]],
  ['02',[false,false,false],[['H01-NEG-X','船公司','H01',false],['H02-NEG-X','码头','H02',false],['H03-NEG-X','堆场','H03',false]]]
 ]){
  const s=makeExecutionSnapshot()
  s.manual.result=result;s.manual.path=[...path];s.manual.evidenceIds=[]
  for(const [eventId,source,question,answer] of specs)s.manual.evidenceIds.push(addRecord(s,reply(eventId,source,question,answer)))
  const decision=review(s)
  const structuralFailure=decision.reasons.some(x=>x.includes('合法确认路径')||x.includes('结论缺少证据')||x.includes('记录与结论不一致'))
  assert.equal(structuralFailure,false,result+' '+JSON.stringify(decision))
  assert.equal(decision.allowed,result==='04',result+' '+JSON.stringify(decision))
 }
})

probe('extra manual answer is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.path=[false,true,null,true];s.manual.evidenceIds=[...s.manual.evidenceIds,s.replay.evidenceIds[0],s.replay.evidenceIds[1]]
 expectManualRejected(s,'合法确认路径')
})
probe('missing manual answer is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.path=[false];s.manual.evidenceIds=[s.manual.evidenceIds[0]]
 expectManualRejected(s,'合法确认路径')
})
probe('duplicate answer after a terminal yes is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.path=[false,true,true];s.manual.evidenceIds=[...s.manual.evidenceIds,addRecord(s,reply('H03-EXTRA','车队','H03',true))]
 expectManualRejected(s,'合法确认路径')
})
probe('candidate route cannot masquerade as confirmation',()=>{
 const s=makeExecutionSnapshot();s.manual.result=null
 expectManualRejected(s,'候选路径')
})
probe('wrong question reply evidence is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]=addRecord(s,reply('H01-WRONG-QUESTION','船公司','H02',false))
 expectManualRejected(s,'H01 分流结论语义对应证据')
})
probe('wrong source reply evidence is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]=addRecord(s,reply('H01-WRONG-SOURCE','码头','H01',false))
 expectManualRejected(s,'H01 分流结论语义对应证据')
})
probe('wrong answer direction reply evidence is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]=addRecord(s,reply('H01-WRONG-DIRECTION','船公司','H01',true))
 expectManualRejected(s,'H01 分流结论语义对应证据')
})
probe('wrong-source actual stage receipt is rejected for a positive answer',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[1]=addRecord(s,actual('H02-GATED-WRONG-SOURCE','船公司','GATED'))
 expectManualRejected(s,'H02 分流结论语义对应证据')
})
probe('unrelated actual receipt kinds are rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds=[s.replay.evidenceIds[0],s.replay.evidenceIds[1]]
 expectManualRejected(s,'语义对应证据')
})
probe('reused evidence id is rejected',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds=[s.manual.evidenceIds[0],s.manual.evidenceIds[0]]
 expectManualRejected(s,'相互独立')
})
probe('evidence received after confirmation cannot bind it',()=>{
 const s=makeExecutionSnapshot()
 const record=s.replay.records.find(row=>row.eventId==='H01-NEG')
 record.receivedAt='2026-12-23T15:00:00+08:00';record.occurredAt='2026-12-23T15:00:00+08:00'
 expectManualRejected(s,'H01 分流结论有效证据')
})
probe('evidence exactly at confirmation time remains acceptable',()=>{
 const s=makeExecutionSnapshot()
 s.manual.evidenceIds=[
  addRecord(s,reply('H01-NEG-EQUAL','船公司','H01',false,{occurredAt:s.manual.confirmedAt,receivedAt:s.manual.confirmedAt})),
  addRecord(s,reply('H02-POS-EQUAL','码头','H02',true,{occurredAt:s.manual.confirmedAt,receivedAt:s.manual.confirmedAt}))
 ]
 const result=review(s)
 assert.equal(result.allowed,true,JSON.stringify(result))
})
probe('manual evidence without the reviewed box is rejected',()=>{
 const s=makeExecutionSnapshot()
 s.manual.evidenceIds=[
  addRecord(s,reply('H01-NO-BOX','船公司','H01',false,{boxId:null})),
  addRecord(s,reply('H02-NO-BOX','码头','H02',true,{boxId:null}))
 ]
 expectManualRejected(s,'语义对应证据')
})
probe('cross-box replay evidence is rejected closed-world',()=>{
 const s=makeExecutionSnapshot();addRecord(s,reply('H01-OTHER-BOX','船公司','H01',false,{boxId:'BOX2'}))
 assert.throws(()=>review(s),/BAD_INPUT/)
})
probe('empty manual evidence id is rejected as BAD_INPUT',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]=''
 assert.throws(()=>review(s),/BAD_INPUT/)
})
probe('array manual evidence id is rejected as BAD_INPUT',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]=['BK-2418','船公司','H01-NEG']
 assert.throws(()=>review(s),/BAD_INPUT/)
})
probe('prototype-key-like manual evidence id cannot bind evidence',()=>{
 const s=makeExecutionSnapshot();s.manual.evidenceIds[0]='__proto__'
 expectManualRejected(s,'H01 分流结论有效证据')
})
probe('later stage-changing evidence requires re-review before execution',()=>{
 const s=makeExecutionSnapshot()
 addRecord(s,actual('LATE-LOADED-AFTER-MANUAL','船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 s.replay.stage='05'
 const request={...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'}
 const result=reviewExecution(s,request)
 assert.equal(result.allowed,false,JSON.stringify(result))
 assert.ok(result.reasons.join('|').match(/重审|新证据|人工分流/),JSON.stringify(result))
})

probe('cross-version same request key returns first operation and record rejects a second receipt',()=>{
 const first=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(first,executionReceipt(req,'OP-V1'))
 const second=structuredClone(first);second.proposal.version=2;second.executions=history.executions
 const retry={...req,proposalVersion:2}
 const result=reviewExecution(second,retry)
 assert.equal(result.allowed,false);assert.equal(result.duplicate,true);assert.equal(result.operationId,'OP-V1')
 assert.throws(()=>recordExecution(second,executionReceipt(retry,'OP-V2')),/重复幂等键/)
})
probe('same key with different operation is an explicit conflict',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req,'OP-PAYLOAD'))
 const result=reviewExecution(history,{...req,operation:'REBOOK'})
 assert.equal(result.allowed,false);assert.equal(result.duplicate,false);assert.equal(result.operationId,'OP-PAYLOAD')
 assert.ok(result.reasons[0].includes('幂等键冲突'),JSON.stringify(result))
})
probe('same key with different scope is an explicit conflict',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req,'OP-SCOPE'))
 const result=reviewExecution(history,{...req,scope:['MOVE_BOX']})
 assert.equal(result.duplicate,false);assert.ok(result.reasons[0].includes('幂等键冲突'),JSON.stringify(result))
})
probe('same key with different bill set is an explicit conflict',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req,'OP-BILLS'))
 const result=reviewExecution(history,{...req,billIds:['H1']})
 assert.equal(result.duplicate,false);assert.ok(result.reasons[0].includes('幂等键冲突'),JSON.stringify(result))
})
probe('legacy receipt missing payload degrades to explicit conflict',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest();const receipt=executionReceipt(req,'OP-LEGACY');delete receipt.request
 const history=recordExecution(s,receipt)
 const result=reviewExecution(history,req)
 assert.equal(result.allowed,false);assert.equal(result.duplicate,false);assert.equal(result.operationId,'OP-LEGACY')
 assert.ok(result.reasons[0].includes('缺少业务请求 payload'),JSON.stringify(result))
})
probe('different request key remains processable',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req))
 const result=reviewExecution(history,{...req,key:'REQ-MOVE-002'})
 assert.equal(result.allowed,true,JSON.stringify(result));assert.equal(result.duplicate,false)
})
probe('snapshot write path rejects duplicate request keys',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest();const a=executionReceipt(req,'OP-A'),b=executionReceipt(req,'OP-B')
 s.executions=[a,b]
 assert.throws(()=>reviewExecution(s,req),/重复幂等键/)
})

probe('legal QUOTE_INQUIRY prepare remains allowed',()=>{
 const result=reviewExecution(makeExecutionSnapshot(),makePreparationRequest())
 assert.equal(result.allowed,true,JSON.stringify(result))
})
probe('prepare with execution scope is rejected',()=>{
 const r={...makePreparationRequest(),scope:['QUOTE','CUSTOMS_CANCEL']}
 const result=reviewExecution(makeExecutionSnapshot(),r)
 assert.equal(result.allowed,false);assert.ok(result.reasons.join('|').includes('准备动作'),JSON.stringify(result))
})
probe('arbitrary prepare operation label is rejected',()=>{
 const r={...makePreparationRequest(),operation:'MOVE_BOX_AS_PREPARE',scope:['CUSTOMS_CANCEL','MOVE_BOX']}
 const result=reviewExecution(makeExecutionSnapshot(),r)
 assert.equal(result.allowed,false);assert.ok(result.reasons.join('|').includes('白名单'),JSON.stringify(result))
})
probe('current execute operation cannot be relabeled as prepare',()=>{
 const r={...makePreparationRequest(),operation:'MOVE_BOX',scope:['QUOTE']}
 const result=reviewExecution(makeExecutionSnapshot(),r)
 assert.equal(result.allowed,false,JSON.stringify(result))
})
probe('near-miss prepare operation spelling is rejected',()=>{
 const r={...makePreparationRequest(),operation:'quote_inquiry'}
 const result=reviewExecution(makeExecutionSnapshot(),r)
 assert.equal(result.allowed,false,JSON.stringify(result))
})
probe('empty prepare scope is rejected',()=>{
 const r={...makePreparationRequest(),scope:[]}
 const result=reviewExecution(makeExecutionSnapshot(),r)
 assert.equal(result.allowed,false,JSON.stringify(result))
})

probe('fabricated failed permit evidence is rejected',()=>{
 const s=makeExecutionSnapshot();s.proposal.permits.yard={state:'failed',evidenceId:'FABRICATED'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.includes('场站许可否定依据'),JSON.stringify(result))
})
probe('fabricated verified permit evidence is rejected',()=>{
 const s=makeExecutionSnapshot();s.proposal.permits.yard={state:'verified',evidenceId:'FABRICATED-POSITIVE'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.some(x=>x.includes('场站移箱许可')),JSON.stringify(result))
})
probe('verified evidence cannot prove a failed permit direction',()=>{
 const s=makeExecutionSnapshot();s.evidenceStore.push(permitEvidence('YARD-VERIFIED-AS-FAILED','yard','场站许可确认'))
 s.proposal.permits.yard={state:'failed',evidenceId:'YARD-VERIFIED-AS-FAILED'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.includes('场站许可否定依据'),JSON.stringify(result))
})
probe('failed evidence cannot prove a verified permit direction',()=>{
 const s=makeExecutionSnapshot();s.evidenceStore.push(permitEvidence('YARD-FAILED-AS-VERIFIED','yard','场站许可拒绝','failed'))
 s.proposal.permits.yard={state:'verified',evidenceId:'YARD-FAILED-AS-VERIFIED'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.some(x=>x.includes('场站移箱许可')),JSON.stringify(result))
})
probe('future permit evidence cannot prove the snapshot conclusion',()=>{
 const s=makeExecutionSnapshot();s.evidenceStore.push(permitEvidence('YARD-FUTURE','yard','场站许可确认','verified','2026-12-23T18:00:01+08:00'))
 s.proposal.permits.yard={state:'verified',evidenceId:'YARD-FUTURE'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.some(x=>x.includes('场站移箱许可')),JSON.stringify(result))
})
probe('yard permit evidence without the reviewed box is rejected',()=>{
 const s=makeExecutionSnapshot();s.evidenceStore.push(permitEvidence('YARD-NO-BOX','yard','场站许可确认'))
 s.evidenceStore.find(x=>x.evidenceId==='YARD-NO-BOX').boxId=null
 s.proposal.permits.yard={state:'verified',evidenceId:'YARD-NO-BOX'}
 const result=review(s)
 assert.equal(result.allowed,false);assert.ok(result.missingEvidence.some(x=>x.includes('场站移箱许可')),JSON.stringify(result))
})
probe('cross-case permit evidence is rejected closed-world',()=>{
 const s=makeExecutionSnapshot();const row=permitEvidence('YARD-OTHER-CASE','yard','场站许可确认');row.caseId='BK-OTHER';s.evidenceStore.push(row)
 s.proposal.permits.yard={state:'verified',evidenceId:'YARD-OTHER-CASE'}
 assert.throws(()=>review(s),/BAD_INPUT/)
})

console.log(JSON.stringify({passed:cases.filter(x=>x.pass).length,total:cases.length,cases},null,2))
