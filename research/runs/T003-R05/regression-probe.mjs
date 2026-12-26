import assert from 'node:assert/strict'
process.chdir(new URL('../../..',import.meta.url).pathname)
const {reviewExecution,recordExecution}=await import(process.cwd()+'/src/core.ts')
const {makeExecutionSnapshot,makeExecutionRequest,executionReceipt}=await import(process.cwd()+'/test/execution-fixture.mjs')
const cases=[]
const probe=(name,fn)=>{try{fn();cases.push({name,pass:true})}catch(error){cases.push({name,pass:false,error:error.message});process.exitCode=1}}
const keyOf=record=>JSON.stringify([record.caseId,record.source,record.eventId])
const add=(snapshot,record)=>{
 snapshot.replay.records.push(record)
 const id=keyOf(record)
 snapshot.replay.evidenceIds.push(id)
 snapshot.replay.revision=snapshot.replay.records.length
 return id
}
const record=(eventId,source,kind,overrides={})=>({
 caseId:'BK-2418',source,eventId,kind,
 occurredAt:'2026-12-23T09:58:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
 billId:'H1',boxId:'BOX1',payload:{actual:true},...overrides
})
const reply=(eventId,source,question,answer,overrides={})=>record(eventId,source,'REPLY',{payload:{actual:true,question,answer},...overrides})
const review=(snapshot,request=makeExecutionRequest())=>reviewExecution(snapshot,request)
const lateRequest={...makeExecutionRequest(),submittedAt:'2026-12-23T17:30:00+08:00'}
const expectBlocked=(snapshot,label)=>{
 const result=review(snapshot,lateRequest)
 assert.equal(result.allowed,false,label+' '+JSON.stringify(result))
 assert.equal(result.checks.manual,'fail',label+' manual check')
 assert.ok(result.reasons.some(x=>/重审|新证据/.test(x)),label+' missing re-review reason: '+JSON.stringify(result))
}
const configurePositive=(snapshot,index,source)=>{
 const kind=['LOADED','GATED','PICKED'][index]
 const positive=add(snapshot,record('POSITIVE-'+index+'-'+source,source,kind))
 if(index===0){snapshot.manual.result='05';snapshot.manual.path=[true];snapshot.manual.evidenceIds=[positive]}
 if(index===1){snapshot.manual.result='04';snapshot.manual.path=[false,true];snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],positive]}
 if(index===2){
  const h02=add(snapshot,reply('H02-NEG-FOR-H03-PROBE','码头','H02',false))
  snapshot.manual.result='03';snapshot.manual.path=[false,false,true];snapshot.manual.evidenceIds=[snapshot.manual.evidenceIds[0],h02,positive]
 }
}

probe('positive H01/H02/H03 stage receipts enforce responsible sources',()=>{
 for(const [index,correct,wrong] of [[0,'船公司','码头'],[1,'码头','船公司'],[2,'车队','船公司']]){
  const good=makeExecutionSnapshot();configurePositive(good,index,correct)
  assert.equal(review(good).missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'),false)
  const bad=makeExecutionSnapshot();configurePositive(bad,index,wrong)
  assert.ok(review(bad).missingEvidence.includes('H0'+(index+1)+' 分流结论语义对应证据'))
 }
})
probe('later LOADED changing 04 to 05 invalidates old confirmation',()=>{
 const s=makeExecutionSnapshot();add(s,record('LATE-LOADED','船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 expectBlocked(s,'late loaded')
})
probe('backdated contradictory LOADED still invalidates old confirmation',()=>{
 const s=makeExecutionSnapshot();add(s,record('BACKDATED-LOADED','船公司','LOADED',{occurredAt:'2026-12-23T09:30:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 expectBlocked(s,'backdated loaded')
})
probe('later PICKED regression invalidates old confirmation',()=>{
 const s=makeExecutionSnapshot();add(s,record('LATE-PICKED','车队','PICKED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 expectBlocked(s,'late picked')
})
probe('GATED correction conflict invalidates old confirmation',()=>{
 const s=makeExecutionSnapshot();add(s,record('E3','fixture','GATED',{occurredAt:'2026-12-23T10:00:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00',payload:{actual:false}}))
 expectBlocked(s,'gated correction')
})
probe('contradictory authoritative reply invalidates old confirmation',()=>{
 const s=makeExecutionSnapshot();add(s,reply('H01-CONTRADICTS','船公司','H01',true,{occurredAt:'2026-12-23T16:55:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 expectBlocked(s,'contradictory reply')
})
probe('non-path-changing and unrelated later evidence does not block',()=>{
 for(const row of [
  record('LATE-HISTORICAL-PICKED','车队','PICKED',{occurredAt:'2026-12-23T08:55:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}),
  record('LATE-CONFIRMING-GATED','码头','GATED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}),
  reply('H04-UNRELATED','客户','H04',false,{receivedAt:'2026-12-23T17:00:00+08:00'}),
  record('OPS-NOTE','码头','NOTE',{receivedAt:'2026-12-23T17:00:00+08:00'})
 ]){
  const s=makeExecutionSnapshot();add(s,row)
  assert.equal(review(s,lateRequest).allowed,true,row.eventId)
 }
})
probe('exact retransmission after confirmation does not block',()=>{
 const s=makeExecutionSnapshot();const original=s.replay.records.find(row=>row.eventId==='E3')
 add(s,{...original,receivedAt:'2026-12-23T17:00:00+08:00'})
 assert.equal(review(s,lateRequest).allowed,true)
})
probe('evidence exactly at confirmation time can bind',()=>{
 const s=makeExecutionSnapshot();const at=s.manual.confirmedAt
 s.manual.evidenceIds=[
  add(s,reply('H01-EQUAL','船公司','H01',false,{occurredAt:at,receivedAt:at})),
  add(s,reply('H02-EQUAL','码头','H02',true,{occurredAt:at,receivedAt:at}))
 ]
 assert.equal(review(s).allowed,true)
})
probe('contradictory evidence exactly at confirmation time requires re-review',()=>{
 const s=makeExecutionSnapshot();const at=s.manual.confirmedAt
 add(s,record('EQUAL-LOADED-CONFLICT','船公司','LOADED',{occurredAt:at,receivedAt:at}))
 expectBlocked(s,'equal-time conflict')
})
probe('new explicit confirmation after re-review restores execution',()=>{
 const stale=makeExecutionSnapshot();add(stale,record('LATE-LOADED-RECOVERY','船公司','LOADED',{occurredAt:'2026-12-23T16:50:00+08:00',receivedAt:'2026-12-23T17:00:00+08:00'}))
 expectBlocked(stale,'stale before recovery')
 const s=structuredClone(stale)
 const correction=add(s,reply('H01-RECONFIRMED','船公司','H01',false,{occurredAt:'2026-12-23T17:10:00+08:00',receivedAt:'2026-12-23T17:15:00+08:00'}))
 s.manual.evidenceIds=[correction,s.manual.evidenceIds[1]]
 s.manual.confirmedAt='2026-12-23T17:30:00+08:00'
 assert.equal(review(s,{...makeExecutionRequest(),submittedAt:'2026-12-23T17:45:00+08:00'}).allowed,true)
})
probe('retransmitted contradictory evidence already known at confirmation does not block',()=>{
 for(const row of [
  record('KNOWN-LOADED-BEFORE-MANUAL','船公司','LOADED',{occurredAt:'2026-12-23T09:40:00+08:00',receivedAt:'2026-12-23T10:30:00+08:00'}),
  reply('KNOWN-H01-CONTRADICTION','船公司','H01',true,{occurredAt:'2026-12-23T09:55:00+08:00',receivedAt:'2026-12-23T10:30:00+08:00'})
 ]){
  const s=makeExecutionSnapshot();add(s,row)
  assert.equal(review(s).allowed,true,row.eventId+' baseline')
  add(s,{...row,receivedAt:'2026-12-23T17:00:00+08:00'})
  assert.equal(review(s,lateRequest).allowed,true,row.eventId+' retransmission')
 }
})
probe('new receipt without payload is rejected at write time',()=>{
 const s=makeExecutionSnapshot(),request=makeExecutionRequest(),receipt=executionReceipt(request,'OP-NO-PAYLOAD')
 delete receipt.request
 assert.throws(()=>recordExecution(s,receipt),/payload/)
})
probe('historical legacy receipt remains explicit idempotency conflict',()=>{
 const s=makeExecutionSnapshot(),request=makeExecutionRequest(),legacy=executionReceipt(request,'OP-LEGACY')
 delete legacy.request
 const history={...s,executions:[legacy]}
 const result=review(history,request)
 assert.equal(result.allowed,false);assert.equal(result.duplicate,false);assert.equal(result.operationId,'OP-LEGACY')
 assert.ok(result.reasons[0].includes('缺少业务请求 payload'),JSON.stringify(result))
 assert.throws(()=>recordExecution(history,executionReceipt(request,'OP-RETRY')),/重复幂等键/)
})
console.log(JSON.stringify({passed:cases.filter(x=>x.pass).length,total:cases.length,cases},null,2))
