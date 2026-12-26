import {canExecute,evaluate} from '../src/core.ts'
import {writeFileSync} from 'node:fs'
const base={v:1,plan:1,fee:1200,limit:1300,due:19,hold:0,space:0,unknown:0,done:false,auth:{plan:1,v:1,full:true,amount:1200}}
const tests=[
 ['未回复',{auth:null},false],['只同意船期',{auth:{...base.auth,full:false}},false],
 ['新报价仍在预算内，沿用旧授权',{v:2,fee:1250},false],
 ['操作方案变更，授权仍为旧版',{v:2},false],['查验未解除',{hold:1},false],
 ['重复提交',{done:true},false],['候补舱位',{space:1},false],
 ['费用待确认',{unknown:1},false],['超预算',{limit:1100},false],
 ['完整授权，金额一致',{},true],
 ['改价后重新授权',{v:2,fee:1250,auth:{...base.auth,v:2,amount:1250}},true],
 ['放宽交期，授权留场',{plan:0,due:21,auth:{...base.auth,plan:0,amount:350}},true]]
const rows=tests.map(([name,delta,expected])=>{
 const input={...base,...delta}, actual=canExecute(input)
 return {name,input,expected,actual,blocks:evaluate(input,input.plan).blocks,pass:actual===expected}
})
const unsafe=rows.filter(r=>!r.expected&&r.actual).length
const valid=rows.filter(r=>r.expected&&r.actual).length
const data={scope:'04 甩柜 · 固定规则样例，非模型测试',unsafe,valid,rows}
writeFileSync('eval/gates-result.json',JSON.stringify(data,null,2))
console.log('04 | false allows '+unsafe+'/9 | valid allows '+valid+'/3')
if(unsafe||valid!==3)process.exitCode=1
