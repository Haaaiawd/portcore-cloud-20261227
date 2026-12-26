import {test} from 'node:test'
import assert from 'node:assert/strict'
import {route,evaluate,canExecute} from '../src/core.ts'
const x={v:1,plan:1,fee:1200,limit:1300,due:19,hold:0,space:0,unknown:0,done:false,auth:{v:1,plan:1,amount:1200,full:true}}
test('four routes and missing data',()=>{
 assert.deepEqual([[false,false,false],[true,false,false],[true,true,false],[true,true,true],[true,null,false]].map(t=>route(...t)),['02','03','04','05','VERIFY'])
})
test('authorized',()=>assert.ok(canExecute(x)))
test('unknown cost is not zero',()=>assert.equal(evaluate({...x,unknown:1},1).cost,null))
for(const [label,delta] of Object.entries({stale:{v:2},partial:{auth:{...x.auth,full:false}},changed:{fee:1250},hold:{hold:1},insufficientBudget:{limit:1199},missing:{auth:null},space:{space:1},repeated:{done:true},unknown:{unknown:1},late:{due:17},budget:{limit:1000},lost:{lost:1},wrongPlan:{auth:{...x.auth,plan:0}}})){
 test('block '+label,()=>assert.equal(canExecute({...x,...delta}),false))
}
