import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {replay} from '../src/events.ts'
const {events:e,expectedStages,expectedUniqueCount}=JSON.parse(readFileSync('fixtures/replay-seed.json'))
const now=e.at(-1).receivedAt
const run=(events=e,scope={})=>replay(events,now,{caseId:'BK-2418',boxId:'BOX1',...scope})
test('six receipts, no leakage, reverse input',()=>{
 assert.deepEqual(e.map(x=>replay([...e].reverse(),x.receivedAt).stage),expectedStages)
 assert.equal(run().revision,expectedUniqueCount)
 assert.equal(run().current.eventId,'E4')
 assert.equal(replay(e,'2026-12-22T01:00:00Z').stage,'VERIFY')
})
test('same identifier with changed text preserves both',()=>{
 let x=run([...e,{...e[5],payload:{actual:true,text:'改报'}}])
 assert.equal(x.stage,'VERIFY');assert.equal(x.conflicts.length,2)
})
test('same instant contradicts',()=>assert.equal(run([...e,{...e[3],eventId:'a',kind:'GATED'}]).stage,'VERIFY'))
test('case and box isolation',()=>{
 let f=[...e,{...e[3],caseId:'B',kind:'GATED'},{...e[3],boxId:'B',eventId:'other',kind:'GATED'}]
 assert.equal(run(f).stage,'05');assert.equal(run(f,{boxId:'B'}).stage,'04')
 assert.throws(()=>replay(f,now),/BAD_INPUT/)
})
test('shared box keeps distinct bill replies',()=>{
 let f=[...e,...['H1','H2'].map((billId,i)=>({...e[4],kind:'REPLY',billId,eventId:billId,payload:{agree:i===1}}))]
 assert.equal(run(f).bills.H1[0].payload.agree,false);assert.equal(run(f).bills.H2[0].payload.agree,true)
})
test('new incident on existing case, future receipt or plan cannot promote',()=>{
 let f=[...e,{...e[5],kind:'MISSED',eventId:'M'},{...e[5],kind:'DELIVERED',eventId:'D',payload:{actual:false}}]
 assert.equal(run(f).stage,'05');assert.equal(run(f).incidents.length,1)
 assert.equal(replay(f,e[4].receivedAt).incidents.length,0)
 assert.equal(run([...e,{...e[5],kind:'DELIVERED',eventId:'Z',occurredAt:now}]).stage,'01')
})
test('require actual, timezone, box and non-future occurrence',()=>{
 assert.equal(run([{...e[1],boxId:null}]).stage,'VERIFY')
 assert.equal(run([{...e[3],payload:{}}]).stage,'VERIFY')
 assert.throws(()=>run([{...e[2],receivedAt:'bad'}]),/BAD_INPUT/)
 assert.throws(()=>run([{...e[2],occurredAt:now}]),/BAD_INPUT/)
})
