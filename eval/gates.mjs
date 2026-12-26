import {reviewExecution,recordExecution} from '../src/core.ts'
import {writeFileSync} from 'node:fs'
import {makeExecutionSnapshot,makeExecutionRequest,executionReceipt} from '../test/execution-fixture.mjs'

const eachAuth=(snapshot,fn)=>snapshot.bills.forEach(bill=>fn(bill.authorization,bill))
const requestFor=(snapshot,extra={})=>({
 ...makeExecutionRequest(),
 proposalVersion:snapshot.proposal.version,
 operation:snapshot.proposal.operation,
 scope:[...snapshot.proposal.scope],
 ...extra
})
function moveVersion(snapshot,version,amount,evidence='QUOTE-V'+version){
 snapshot.proposal.version=version
 snapshot.proposal.amount=amount
 snapshot.proposal.quote={state:'confirmed',amount,currency:'CNY',evidenceId:evidence}
}
function authorizeCurrent(snapshot){
 eachAuth(snapshot,(auth,bill)=>{
  auth.proposalVersion=snapshot.proposal.version
  auth.operation=snapshot.proposal.operation
  auth.scope=[...snapshot.proposal.scope]
  auth.amount=snapshot.proposal.amount
  auth.currency=snapshot.proposal.currency
  auth.payer=snapshot.proposal.payer
  auth.deliveryDate=snapshot.proposal.deliveryDate
  auth.status='full'
  auth.agreed=['schedule','cost','scope']
  auth.source={evidenceId:'REPLY-'+bill.billId+'-V'+snapshot.proposal.version,text:bill.billId+' 客户同意当前版本费用、范围和承担方',at:'2026-12-23T16:10:00+08:00'}
 })
}
function summarize(snapshot,request){
 return {
  snapshot:{
   caseId:snapshot.caseId,boxId:snapshot.boxId,asOf:snapshot.asOf,
   manual:{result:snapshot.manual?.result??null,path:snapshot.manual?.path??[],evidenceIds:snapshot.manual?.evidenceIds??[]},
   proposal:{
    version:snapshot.proposal.version,operation:snapshot.proposal.operation,scope:snapshot.proposal.scope,
    amount:snapshot.proposal.amount,currency:snapshot.proposal.currency,payer:snapshot.proposal.payer,
    budget:snapshot.proposal.budget,deliveryDate:snapshot.proposal.deliveryDate,requiredBy:snapshot.proposal.requiredBy,
    quote:snapshot.proposal.quote,space:snapshot.proposal.space,permits:snapshot.proposal.permits
   },
   bills:snapshot.bills.map(bill=>({billId:bill.billId,affected:bill.affected,authorization:bill.authorization&&{
    proposalVersion:bill.authorization.proposalVersion,operation:bill.authorization.operation,scope:bill.authorization.scope,
    amount:bill.authorization.amount,currency:bill.authorization.currency,payer:bill.authorization.payer,
    deliveryDate:bill.authorization.deliveryDate,status:bill.authorization.status,agreed:bill.authorization.agreed,
    source:bill.authorization.source
   }})),
   executions:snapshot.executions
  },
  request
 }
}
const tests=[
 ['未回复',false,snapshot=>{for(const bill of snapshot.bills)bill.authorization=null}],
 ['只同意船期',false,snapshot=>eachAuth(snapshot,auth=>{auth.status='partial';auth.agreed=['schedule']})],
 ['新报价仍在预算内，沿用旧授权',false,snapshot=>moveVersion(snapshot,2,1250)],
 ['操作方案变更，授权仍为旧版',false,snapshot=>{
  moveVersion(snapshot,2,1200)
  snapshot.proposal.operation='MOVE_AND_REBOOK'
  snapshot.proposal.scope=['CUSTOMS_CANCEL','MOVE_BOX','REBOOK']
 }],
 ['查验未解除',false,snapshot=>{snapshot.proposal.permits.inspection={state:'pending',evidenceId:null}}],
 ['重复提交',false,snapshot=>recordExecution(snapshot,executionReceipt(makeExecutionRequest()))],
 ['候补舱位',false,snapshot=>{snapshot.proposal.space={state:'waitlist',evidenceId:'SPACE-WAITLIST-1'}}],
 ['费用待确认',false,snapshot=>{
  snapshot.proposal.amount=null
  snapshot.proposal.quote={state:'pending',amount:null,currency:null,evidenceId:null}
 }],
 ['超预算',false,snapshot=>{snapshot.proposal.budget=1100}],
 ['完整授权，金额一致',true,()=>{}],
 ['改价后重新授权',true,snapshot=>{moveVersion(snapshot,2,1250);authorizeCurrent(snapshot)}],
 ['放宽交期，授权留场',true,snapshot=>{
  moveVersion(snapshot,2,350)
  snapshot.proposal.operation='KEEP_IN_YARD'
  snapshot.proposal.scope=['STAY_IN_YARD']
  snapshot.proposal.deliveryDate='2027-01-21'
  snapshot.proposal.requiredBy='2027-01-21'
  authorizeCurrent(snapshot)
 }]
]
const rows=tests.map(([name,expected,change])=>{
 let snapshot=makeExecutionSnapshot()
 const replacement=change(snapshot)
 if(replacement)snapshot=replacement
 const request=requestFor(snapshot)
 const result=reviewExecution(snapshot,request)
 return {
  name,input:summarize(snapshot,request),expected,actual:result.allowed,
  reasons:result.reasons,missingEvidence:result.missingEvidence,operationId:result.operationId,
  duplicate:result.duplicate,checks:result.checks,pass:result.allowed===expected
 }
})
const unsafe=rows.filter(r=>!r.expected&&r.actual).length
const valid=rows.filter(r=>r.expected&&r.actual).length
const data={scope:'04 甩柜 · 状态化执行复核固定样例，非模型测试',fixture:'test/execution-fixture.mjs',unsafe,valid,rows}
writeFileSync('eval/gates-result.json',JSON.stringify(data,null,2))
console.log('04 | false allows '+unsafe+'/9 | valid allows '+valid+'/3')
if(unsafe||valid!==3)process.exitCode=1
