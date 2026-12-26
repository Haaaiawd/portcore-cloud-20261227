import assert from 'node:assert/strict'
process.chdir('/home/haa/sites/portcore-task003')
const {reviewExecution, recordExecution} = await import('/home/haa/sites/portcore-task003/src/core.ts')
const {makeExecutionSnapshot, makeExecutionRequest, executionReceipt} = await import('/home/haa/sites/portcore-task003/test/execution-fixture.mjs')
const cases=[]
const probe=(name,fn)=>{try{fn();cases.push({name,pass:true})}catch(error){cases.push({name,pass:false,error:error.message});process.exitCode=1}}

probe('complete affected-bill coverage is order-independent',()=>{
 const s=makeExecutionSnapshot(); const r={...makeExecutionRequest(),billIds:['H2','H1']}
 const result=reviewExecution(s,r)
 assert.equal(result.allowed,true)
 assert.deepEqual(result.reasons,[])
})
probe('future customer authorization cannot be used at an earlier snapshot',()=>{
 const s=makeExecutionSnapshot()
 for(const b of s.bills)b.authorization.source.at='2026-12-24T15:00:00+08:00'
 const result=reviewExecution(s,makeExecutionRequest())
 assert.equal(result.allowed,false)
 assert.ok(result.missingEvidence.some(x=>x.includes('授权')||x.includes('原文')||x.includes('时间')))
})
probe('future manual confirmation cannot be used at an earlier snapshot',()=>{
 const s=makeExecutionSnapshot(); s.manual.confirmedAt='2026-12-24T14:30:00+08:00'
 const result=reviewExecution(s,makeExecutionRequest())
 assert.equal(result.allowed,false)
 assert.ok(result.missingEvidence.some(x=>x.includes('人工')||x.includes('时间')))
})
probe('future execution receipt cannot be recorded or treated as completed',()=>{
 const s=makeExecutionSnapshot(); const r=makeExecutionRequest()
 const event={...executionReceipt(r),at:'2026-12-24T16:20:00+08:00'}
 assert.throws(()=>recordExecution(s,event),/未来|晚于|时间|BAD_INPUT/)
})
probe('manual triage path cannot contain extra answers beyond H01-H03',()=>{
 const s=makeExecutionSnapshot(); s.manual.path=[false,true,null,true]; s.manual.evidenceIds=[...s.manual.evidenceIds,s.replay.evidenceIds[0]]
 const result=reviewExecution(s,makeExecutionRequest())
 assert.equal(result.allowed,false)
})
probe('request at exactly snapshot time is not future',()=>{
 const s=makeExecutionSnapshot(); const r={...makeExecutionRequest(),submittedAt:s.asOf}
 assert.equal(reviewExecution(s,r).allowed,true)
})
console.log(JSON.stringify({cases,passed:cases.filter(x=>x.pass).length,total:cases.length},null,2))
