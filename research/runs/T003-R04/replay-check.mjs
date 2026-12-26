import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {reviewExecution} from '../../../src/core.ts'

const data=JSON.parse(readFileSync(new URL('./execution-cases.json',import.meta.url),'utf8'))
const rows=data.rows.map(row=>{
 try{
  const result=reviewExecution(structuredClone(row.input.snapshot),structuredClone(row.input.request))
  assert.equal(result.allowed,row.actual)
  assert.deepEqual(result.reasons,row.reasons)
  assert.deepEqual(result.missingEvidence,row.missingEvidence)
  assert.equal(result.operationId,row.operationId)
  assert.equal(result.duplicate,row.duplicate)
  assert.deepEqual(result.checks,row.checks)
  return {name:row.name,pass:true,expected:row.expected,actual:result.allowed}
 }catch(error){
  return {name:row.name,pass:false,error:error.message}
 }
})
const passed=rows.filter(row=>row.pass).length
console.log(JSON.stringify({passed,total:rows.length,rows},null,2))
if(passed!==rows.length)process.exitCode=1
