import assert from 'node:assert/strict'
process.chdir('/home/haa/sites/portcore-task003')
const {reviewExecution, recordExecution} = await import('/home/haa/sites/portcore-task003/src/core.ts')
const {makeExecutionSnapshot, makeExecutionRequest, makePreparationRequest, executionReceipt} = await import('/home/haa/sites/portcore-task003/test/execution-fixture.mjs')
const cases=[]
const probe=(name,fn)=>{try{fn();cases.push({name,pass:true})}catch(error){cases.push({name,pass:false,error:error.message});process.exitCode=1}}

probe('full authorization does not override missing affected-bill scope',()=>{
 const s=makeExecutionSnapshot();s.bills=s.bills.map(b=>({...b,affected:false}))
 const result=reviewExecution(s,makeExecutionRequest())
 assert.equal(result.allowed,false)
 assert.ok(result.missingEvidence.some(x=>x.includes('受影响分提单范围')))
})
probe('shared execute cannot omit declared bill coverage silently',()=>{
 const s=makeExecutionSnapshot();const r={...makeExecutionRequest(),billIds:['H1']}
 const result=reviewExecution(s,r)
 assert.equal(result.allowed,false)
 assert.ok(result.missingEvidence.some(x=>x.includes('全部受影响')))
})
probe('duplicate request bill identifiers are rejected',()=>{
 const s=makeExecutionSnapshot();const r={...makeExecutionRequest(),billIds:['H1','H1','H2']}
 assert.throws(()=>reviewExecution(s,r),/BAD_INPUT/)
})
probe('unversioned execute cannot bypass stale request detection',()=>{
 const s=makeExecutionSnapshot();const r={...makeExecutionRequest(),proposalVersion:null}
 assert.equal(reviewExecution(s,r).allowed,false)
})
probe('request after snapshot time is rejected',()=>{
 const s=makeExecutionSnapshot();const r={...makeExecutionRequest(),submittedAt:'2026-12-24T16:05:00+08:00'}
 assert.equal(reviewExecution(s,r).allowed,false)
})
probe('same request key across plan versions returns first receipt and cannot record another',()=>{
 const first=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(first,executionReceipt(req,'OP-V1'))
 const second=structuredClone(first)
 second.proposal.version=2
 second.executions=history.executions
 const retry={...req,proposalVersion:2}
 const review=reviewExecution(second,retry)
 assert.equal(review.allowed,false)
 assert.equal(review.duplicate,true)
 assert.equal(review.operationId,'OP-V1')
 assert.throws(()=>recordExecution(second,executionReceipt(retry,'OP-V2')),/重复幂等键/)
})
probe('different request keys are not permanent duplicates',()=>{
 const s=makeExecutionSnapshot();const req=makeExecutionRequest()
 const history=recordExecution(s,executionReceipt(req))
 const result=reviewExecution(history,{...req,key:'REQ-MOVE-002'})
 assert.equal(result.allowed,true)
 assert.equal(result.duplicate,false)
})
probe('prepare cannot mutate execution history by using an existing execute key',()=>{
 const s=makeExecutionSnapshot();const execute=makeExecutionRequest()
 const after=recordExecution(s,executionReceipt(execute,'OP-1'))
 const prep={...makePreparationRequest(),key:execute.key}
 assert.equal(reviewExecution(after,prep).duplicate,false)
})
console.log(JSON.stringify({cases,passed:cases.filter(x=>x.pass).length,total:cases.length},null,2))
