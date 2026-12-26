import assert from 'node:assert/strict'
process.chdir('/home/haa/sites/portcore-task003')
const {reviewExecution, recordExecution} = await import('/home/haa/sites/portcore-task003/src/core.ts')
const {makeExecutionSnapshot, makeExecutionRequest, makePreparationRequest, executionReceipt} = await import('/home/haa/sites/portcore-task003/test/execution-fixture.mjs')

const cases=[]
const probe=(name,fn)=>{
 try{fn();cases.push({name,pass:true})}
 catch(error){cases.push({name,pass:false,error:error.message});process.exitCode=1}
}
const keyOf=record=>JSON.stringify([record.caseId,record.source,record.eventId])
const addRecord=(snapshot,record)=>{
 snapshot.replay.records.push(record)
 snapshot.replay.evidenceIds.push(keyOf(record))
 snapshot.replay.revision=snapshot.replay.records.length
 return keyOf(record)
}
const record=(eventId,source,kind,overrides={})=>({
 caseId:'BK-2418',source,eventId,kind,
 occurredAt:'2026-12-23T09:58:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
 billId:'H1',boxId:'BOX1',payload:{actual:true},...overrides
})
const reply=(eventId,source,question,answer,overrides={})=>record(eventId,source,'REPLY',{
 payload:{actual:true,question,answer},...overrides
})
const review=(s,r=makeExecutionRequest())=>reviewExecution(s,r)
const semanticMissing=(result,index)=>result.missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据')
const lateLoad=(s,overrides={})=>addRecord(s,record('LATE-LOADED-INDEPENDENT','船公司','LOADED',{
 occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00',...overrides
}))
const staleSnapshot=()=>{const s=makeExecutionSnapshot();lateLoad(s);s.replay.stage='05';return s}
const submittedAfter={submittedAt:'2026-12-23T17:30:00+08:00'}

probe('canonical positive stage aliases bind only the responsible H01-H03 party',()=>{
 for(const [index,kind,good,bad] of [
  [0,'LOADED',['船公司','船司'],'码头'],
  [1,'GATED',['码头','场站'],'船公司'],
  [2,'PICKED',['车队','堆场'],'船公司']
 ]){
  for(const source of good){
   const s=makeExecutionSnapshot()
   const positive=addRecord(s,record('H0'+(index+1)+'-POS-'+source,source,kind))
   if(index===0){s.manual.result='05';s.manual.path=[true];s.manual.evidenceIds=[positive]}
   if(index===1){s.manual.result='04';s.manual.path=[false,true];s.manual.evidenceIds=[s.manual.evidenceIds[0],positive]}
   if(index===2){
    const h02neg=addRecord(s,reply('H02-NEG-FOR-H03-PROBE','码头','H02',false))
    s.manual.result='03';s.manual.path=[false,false,true];s.manual.evidenceIds=[s.manual.evidenceIds[0],h02neg,positive]
   }
   assert.equal(semanticMissing(review(s),index),false,source+' should bind H0'+(index+1))
  }
  const s=makeExecutionSnapshot()
  const positive=addRecord(s,record('H0'+(index+1)+'-BAD-'+bad,bad,kind))
  if(index===0){s.manual.result='05';s.manual.path=[true];s.manual.evidenceIds=[positive]}
  if(index===1){s.manual.result='04';s.manual.path=[false,true];s.manual.evidenceIds=[s.manual.evidenceIds[0],positive]}
  if(index===2){
   const h02neg=addRecord(s,reply('H02-NEG-FOR-H03-PROBE','码头','H02',false))
   s.manual.result='03';s.manual.path=[false,false,true];s.manual.evidenceIds=[s.manual.evidenceIds[0],h02neg,positive]
  }
  assert.equal(semanticMissing(review(s),index),true,bad+' must not bind H0'+(index+1))
 }
})

probe('English shipper/negated carrier-looking labels are not H01 shipping-company evidence',()=>{
 for(const source of ['shipper','非船公司']){
  const s=makeExecutionSnapshot()
  const positive=addRecord(s,record('H01-ALIAS-PROBE-'+source,source,'LOADED'))
  s.manual.result='05';s.manual.path=[true];s.manual.evidenceIds=[positive]
  const negative=makeExecutionSnapshot()
  negative.manual.evidenceIds[0]=addRecord(negative,reply('H01-NEG-ALIAS-PROBE-'+source,source,'H01',false))
  const executable=review(negative)
  assert.equal(executable.allowed,false,source+' negative reply must not unlock the 04 execution path: '+JSON.stringify(executable))
  const result=review(s)
  assert.equal(semanticMissing(result,0),true,source+' must not be treated as the carrier: '+JSON.stringify(result))
 }
})

probe('wrong question source direction future box and duplicate evidence cannot bind negative conclusions',()=>{
 const mutations=[
  ['wrong question',s=>{s.manual.evidenceIds[0]=addRecord(s,reply('W-QUESTION','船公司','H02',false))}],
  ['wrong source',s=>{s.manual.evidenceIds[0]=addRecord(s,reply('W-SOURCE','码头','H01',false))}],
  ['wrong direction',s=>{s.manual.evidenceIds[0]=addRecord(s,reply('W-DIRECTION','船公司','H01',true))}],
  ['future evidence',s=>{
   const row=s.replay.records.find(x=>x.eventId==='H01-NEG');row.occurredAt='2026-12-23T15:00:00+08:00';row.receivedAt='2026-12-23T15:00:00+08:00'
  }],
  ['boxless evidence',s=>{s.manual.evidenceIds[0]=addRecord(s,reply('W-BOX','船公司','H01',false,{boxId:null}))}],
  ['duplicate evidence',s=>{s.manual.evidenceIds=[s.manual.evidenceIds[0],s.manual.evidenceIds[0]]}]
 ]
 for(const [label,mutate] of mutations){
  const s=makeExecutionSnapshot();mutate(s)
  const result=review(s)
  assert.equal(result.allowed,false,label+' '+JSON.stringify(result))
  assert.equal(result.checks.manual,'fail',label)
 }
})

probe('all four legal manual paths remain available',()=>{
 for(const [result,path,specs] of [
  ['05',[true],[['P-H01','船公司','H01',true]]],
  ['04',[false,true],[['P-H01N','船公司','H01',false],['P-H02','码头','H02',true]]],
  ['03',[false,false,true],[['P-H01N','船公司','H01',false],['P-H02N','码头','H02',false],['P-H03','车队','H03',true]]],
  ['02',[false,false,false],[['P-H01N','船公司','H01',false],['P-H02N','码头','H02',false],['P-H03N','堆场','H03',false]]]
 ]){
  const s=makeExecutionSnapshot();s.manual.result=result;s.manual.path=[...path];s.manual.evidenceIds=[]
  for(const [eventId,source,question,answer] of specs)s.manual.evidenceIds.push(addRecord(s,reply(eventId,source,question,answer)))
  const decision=review(s)
  assert.equal(decision.reasons.some(x=>x.includes('合法确认路径')||x.includes('结论缺少证据')||x.includes('记录与结论不一致')),false,result+' '+JSON.stringify(decision))
  assert.equal(decision.allowed,result==='04',result+' '+JSON.stringify(decision))
 }
})

probe('post-confirmation stage-changing and contradictory evidence blocks execute',()=>{
 for(const [label,mutate] of [
  ['later LOADED',s=>lateLoad(s)],
  ['backdated LOADED',s=>lateLoad(s,{occurredAt:'2026-12-23T09:30:00+08:00'})],
  ['contradictory H01 reply',s=>addRecord(s,reply('LATE-H01-TRUE','船公司','H01',true,{receivedAt:'2026-12-23T17:00:00+08:00',occurredAt:'2026-12-23T16:55:00+08:00'}))],
  ['same-time contradictory LOADED',s=>addRecord(s,record('EQUAL-LOADED','船公司','LOADED',{occurredAt:s.manual.confirmedAt,receivedAt:s.manual.confirmedAt}))]
 ]){
  const s=makeExecutionSnapshot();mutate(s)
  const result=reviewExecution(s,{...makeExecutionRequest(),...submittedAfter})
  assert.equal(result.allowed,false,label+' '+JSON.stringify(result))
  assert.equal(result.checks.manual,'fail',label)
  assert.ok(result.reasons.join('|').match(/重审|新证据/),label+' '+JSON.stringify(result))
 }
})

probe('exact retransmission known-conflict resend supporting and unrelated evidence do not block execute',()=>{
 const scenarios=[
  ['exact retransmission',s=>{
   const original=s.replay.records.find(row=>row.eventId==='E3')
   addRecord(s,{...original,receivedAt:'2026-12-23T17:00:00+08:00'})
  }],
  ['known conflict retransmission',s=>{
   const original=s.replay.records.find(row=>row.eventId==='E3')
   addRecord(s,{...original,receivedAt:'2026-12-23T12:00:00+08:00',payload:{actual:false}})
   addRecord(s,{...original,receivedAt:'2026-12-23T17:00:00+08:00'})
  }],
  ['supporting same-stage evidence',s=>addRecord(s,record('LATE-SUPPORT-GATED','码头','GATED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))],
  ['unrelated business evidence',s=>addRecord(s,reply('LATE-H04','客户','H04',false,{receivedAt:'2026-12-23T17:00:00+08:00'}))],
  ['supporting evidence exactly at confirmation',s=>addRecord(s,record('EQUAL-SUPPORT-GATED','码头','GATED',{occurredAt:s.manual.confirmedAt,receivedAt:s.manual.confirmedAt}))]
 ]
 for(const [label,mutate] of scenarios){
  const s=makeExecutionSnapshot();mutate(s)
  const result=reviewExecution(s,{...makeExecutionRequest(),...submittedAfter})
  assert.equal(result.allowed,true,label+' '+JSON.stringify(result))
 }
})

probe('asOf visibility boundary is inclusive at asOf and exclusive after it',()=>{
 const make=receivedAt=>{
  const s=makeExecutionSnapshot();lateLoad(s,{receivedAt})
  return reviewExecution(s,{...makeExecutionRequest(),...submittedAfter})
 }
 assert.equal(make('2026-12-23T18:00:01+08:00').allowed,true)
 assert.equal(make('2026-12-23T18:00:00+08:00').allowed,false)
})

probe('new explicit confirmation after re-review restores execute',()=>{
 const s=staleSnapshot()
 assert.equal(reviewExecution(s,{...makeExecutionRequest(),...submittedAfter}).allowed,false)
 const reconfirmed=structuredClone(s)
 const correction=addRecord(reconfirmed,reply('H01-REVIEWED-NEG','船公司','H01',false,{occurredAt:'2026-12-23T17:10:00+08:00',receivedAt:'2026-12-23T17:15:00+08:00'}))
 reconfirmed.manual.evidenceIds=[correction,reconfirmed.manual.evidenceIds[1]]
 reconfirmed.manual.confirmedAt='2026-12-23T17:30:00+08:00'
 const result=reviewExecution(reconfirmed,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:45:00+08:00'})
 assert.equal(result.allowed,true,JSON.stringify(result))
})

probe('safe QUOTE_INQUIRY prepare remains available while execute is under re-review',()=>{
 const s=staleSnapshot()
 const execute=reviewExecution(s,{...makeExecutionRequest(),...submittedAfter})
 assert.equal(execute.allowed,false,'execute should be blocked before checking prepare')
 const prepare=reviewExecution(s,{...makePreparationRequest(),...submittedAfter})
 assert.equal(prepare.allowed,true,'docs/Human-Checks.md says independent inquiry continues while affected operation is paused: '+JSON.stringify(prepare))
})

probe('new payloadless receipt is write-rejected while injected legacy receipt remains explicit conflict',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest();const legacy=executionReceipt(req,'OP-LEGACY-INJECTED');delete legacy.request
 assert.throws(()=>recordExecution(s,legacy),/缺少请求 payload/)
 const historical={...s,executions:[legacy]}
 const result=reviewExecution(historical,req)
 assert.equal(result.allowed,false);assert.equal(result.duplicate,false);assert.equal(result.operationId,'OP-LEGACY-INJECTED')
 assert.ok(result.reasons[0].includes('缺少业务请求 payload'),JSON.stringify(result))
})

probe('review record and snapshot idempotency semantics remain consistent',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req,'OP-R3-IDEMPOTENT'))
 const duplicate=reviewExecution(history,req)
 assert.equal(duplicate.duplicate,true);assert.equal(duplicate.operationId,'OP-R3-IDEMPOTENT')
 const conflict=reviewExecution(history,{...req,billIds:['H1']})
 assert.equal(conflict.duplicate,false);assert.ok(conflict.reasons[0].includes('幂等键冲突'))
 assert.throws(()=>recordExecution(history,executionReceipt(req,'OP-R3-SECOND')),/重复幂等键/)
 const corrupted={...history,executions:[...history.executions,executionReceipt(req,'OP-R3-MANUAL')]}
 assert.throws(()=>reviewExecution(corrupted,req),/重复幂等键/)
})

console.log(JSON.stringify({passed:cases.filter(x=>x.pass).length,total:cases.length,cases},null,2))
