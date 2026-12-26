import test from 'node:test'
import assert from 'node:assert/strict'
import {createRecorder} from './recorder.mjs'
const make=()=>createRecorder({runId:'QA',trialId:'T1',caseId:'BK-2436',mode:'walkthrough'})
test('orders events, preserves stops and exports independent records',()=>{
 const r=make()
 assert.throws(()=>r.record('finish'))
 r.record('start');r.record('inspect',{node:'H01',evidenceId:'RC-2436-03'})
 r.record('wait',{reasonCode:'external'})
 assert.throws(()=>r.record('finish'))
 assert.throws(()=>r.record('resume',{reasonCode:'system'}))
 r.record('resume',{reasonCode:'external'});r.record('finish',{result:'verify'})
 assert.throws(()=>r.record('submit'))
 const rows=r.exportJSONL().trim().split('\n').map(s=>JSON.parse(s))
 assert.deepEqual(rows.map(x=>x.seq),[1,2,3,4,5])
 assert.equal(rows[0].elapsedMs,0)
 assert.equal(make().exportJSONL(),'')
})
test('rejects free text fields and bad latency',()=>{
 const r=make();r.record('start')
 assert.throws(()=>r.record('inspect',{email:'example'}))
 assert.throws(()=>r.record('propose',{latencyMs:-1}))
 assert.throws(()=>r.record('resume'))
 assert.throws(()=>r.record('start'))
})
