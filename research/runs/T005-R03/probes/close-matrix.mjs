import {createFlow,appendReceipt,recordAuthorization,reassessFlow,closeCase,projectFlow} from '../../../../src/flow.ts'
import {makeExecutionSnapshot,fullAuthorization} from '../../../../test/execution-fixture.mjs'

const key=r=>JSON.stringify([r.caseId,r.source,r.eventId])
const iso=(day,time)=>`2026-12-${day}T${time}:00+08:00`
function receipt(kind,eventId,occurredAt,receivedAt,payload={},overrides={}){
 return {caseId:'BK-2418',source:overrides.source??'船公司',eventId,kind,occurredAt,receivedAt,billId:'H1',boxId:'BOX1',payload:{actual:true,...payload}}
}
function seed(){
 const snapshot=makeExecutionSnapshot()
 return createFlow({caseId:'BK-2418',boxId:'BOX1',proposal:structuredClone(snapshot.proposal),bills:snapshot.bills.map(bill=>({billId:bill.billId,affected:bill.affected,authorization:null})),evidenceStore:structuredClone(snapshot.evidenceStore)})
}
function missedFlow(){
 let flow=seed()
 for(const r of [
  receipt('LOADED','L1',iso('23','17:00'),iso('23','17:00'),{text:'已装船'}),
  receipt('CONNECT_PLAN','PLAN1',iso('23','18:00'),iso('23','18:00'),{actual:false,dueAt:iso('24','10:00'),text:'接驳计划'}),
  receipt('MISSED','M1',iso('24','10:20'),iso('24','10:40'),{text:'明确失约'}),
  receipt('CONNECT','C1',iso('24','10:50'),iso('24','11:00'),{onTime:false,text:'迟到接驳'}),
  receipt('DELIVERED','D1',iso('28','15:00'),iso('28','15:05'),{text:'送达'}),
  receipt('SIGN','S1',iso('28','15:20'),iso('28','15:25'),{text:'签收'},{source:'收货人'})
 ])flow=appendReceipt(flow,r)
 for(const billId of ['H1','H2'])flow=recordAuthorization(flow,{id:'AUTH-'+billId,billId,at:iso('28','15:30'),actor:'r3-matrix',authorization:fullAuthorization(billId).authorization}).flow
 return flow
}
function closeOnce(flow,id,at=iso('28','16:00')){
 return closeCase(flow,{id,at,actor:'r3-matrix',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'签收与费用授权已核对'})
}
function view(flow,at=iso('28','16:30')){
 const p=projectFlow(flow,at)
 return {stage:p.stage,closed:p.closed,reassessmentRequired:p.tracking.reassessmentRequired,blockers:p.blockers,nextOwner:p.nextOwner}
}
const rows=[]
function row(name,pass,details){rows.push({name,pass:!!pass,details})}
{
 const flow=missedFlow()
 const close=closeOnce(flow,'CLOSE-DENIED')
 row('失约未重评时 close 拒绝且说明原因',close.decision.allowed===false&&close.decision.reasons.includes('确认失约后需重评后续方案')&&view(close.flow).closed===false,{closeDecision:close.decision,after:view(close.flow)})
 const reassessed=reassessFlow(close.flow,{id:'REASSESS-1',at:iso('28','16:10'),actor:'r3-matrix',note:'已重评后续班次、逐票交期和客户影响'}).flow
 row('被拒绝的 close 不因后续 reassess 隐式生效',view(reassessed,iso('28','16:15')).closed===false&&view(reassessed,iso('28','16:15')).reassessmentRequired===false,view(reassessed,iso('28','16:15')))
 const completed=closeOnce(reassessed,'CLOSE-AFTER-REASSESS',iso('28','16:20'))
 row('结案前显式完成重评后 close 可允许',completed.decision.allowed===true&&view(completed.flow).closed===true&&view(completed.flow).stage==='CLOSED',{closeDecision:completed.decision,after:view(completed.flow)})
 const postCloseReassess=reassessFlow(completed.flow,{id:'REASSESS-POST-CLOSE',at:iso('28','16:25'),actor:'r3-matrix',note:'结案后补录的重评说明'}).flow
 row('结案后的 reassess 不隐式撤销 CLOSED',view(postCloseReassess).closed===true&&view(postCloseReassess).stage==='CLOSED',view(postCloseReassess))
}
{
 const flow0=missedFlow()
 const early=reassessFlow(flow0,{id:'REASSESS-EARLY',at:iso('24','10:30'),actor:'r3-matrix',note:'早于失约接收时间'}).flow
 const close=closeOnce(early,'CLOSE-EARLY-REASSESS')
 row('早于失约接收时间的 reassess 不清除结案前置条件',close.decision.allowed===false&&view(close.flow).closed===false,{closeDecision:close.decision,after:view(close.flow)})
}
const passed=rows.filter(x=>x.pass).length
console.log(JSON.stringify({total:rows.length,passed,failed:rows.length-passed,rows},null,2))
process.exitCode=rows.length===passed?0:1
