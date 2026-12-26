import test from 'node:test'
import assert from 'node:assert/strict'
import {suggested,reviewRoute} from '../src/confirmation.ts'
for(const stage of ['02','03','04','05'])test('confirm '+stage,()=>{
 const path=suggested(stage)
 assert.equal(reviewRoute(stage,path,'').result,stage)
 assert.equal(reviewRoute(stage,path,'').error,'')
 assert.equal(reviewRoute(stage,path.slice(0,-1),'').result,'VERIFY')
})
test('unresolved or overwritten decision needs a note',()=>{
 assert.ok(reviewRoute('VERIFY',[false,true],' ').error)
 assert.ok(reviewRoute('05',[false,true],'').error)
 assert.ok(reviewRoute('VERIFY',[null],'').error)
 assert.equal(reviewRoute('VERIFY',[false,true],'码头确认已进场，船司确认未装').result,'04')
 assert.equal(reviewRoute('05',[null],'请查证').result,'VERIFY')
})
test('ignore downstream choices on earlier yes',()=>assert.deepEqual(reviewRoute('05',[true,false,true],'').path,[true]))
