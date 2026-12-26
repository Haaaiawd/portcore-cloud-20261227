import {pathToFileURL} from 'node:url'
import path from 'node:path'
const root=process.env.PROBE_ROOT||'/home/haa/sites/portcore-task005-r2'
const flowModule=await import(pathToFileURL(path.join(root,'src/flow.ts')).href)
const fixtureModule=await import(pathToFileURL(path.join(root,'test/execution-fixture.mjs')).href)
const {createFlow,appendReceipt,confirmRoute,recordAuthorization,reviewExecutionForFlow,recordExecutionReceipt,reassessFlow,closeCase,projectFlow}=flowModule
const {makeExecutionSnapshot,makeExecutionRequest,executionReceipt,fullAuthorization}=fixtureModule
const key=r=>JSON.stringify([r.caseId,r.source,r.eventId])
const iso=(day,time)=>`2026-12-${day}T${time}:00+08:00`
const t23=time=>iso('23',time),t24=time=>iso('24',time),t28=time=>iso('28',time)
function receipt(kind,eventId,occurredAt,receivedAt,payload={},overrides={}){
 return {caseId:'BK-2418',source:overrides.source??'船公司',eventId,kind,occurredAt,receivedAt,billId:overrides.billId??'H1',boxId:Object.hasOwn(overrides,'boxId')?overrides.boxId:'BOX1',payload:{actual:true,...payload}}
}
function reply(eventId,source,question,answer,time=t23('10:00'),extra={}){
 return receipt('REPLY',eventId,time,time,{question,answer,...extra},{source})
}
function plan(eventId,receivedAt,dueAt){
 return receipt('CONNECT_PLAN',eventId,receivedAt,receivedAt,{actual:false,dueAt,text:'计划接驳，仅为计划。'})
}
function seed(){
 const snapshot=makeExecutionSnapshot()
 return createFlow({caseId:'BK-2418',boxId:'BOX1',proposal:structuredClone(snapshot.proposal),bills:snapshot.bills.map(bill=>({billId:bill.billId,affected:bill.affected,authorization:null})),evidenceStore:structuredClone(snapshot.evidenceStore)})
}
function appendAll(flow,rows){for(const row of rows)flow=appendReceipt(flow,row);return flow}
function base04(){
 return appendAll(seed(),[
  receipt('PICKED','P1',t23('09:00'),t23('09:00'),{text:'已提空箱'},{source:'车队'}),
  reply('H01N','船公司','H01',false),
  reply('H02T','码头','H02',true)
 ])
}
function ids(flow,names){return names.map(name=>key(flow.receipts.find(r=>r.eventId===name)))}
function confirm04(flow,at=t23('10:30')){
 const result=confirmRoute(flow,{id:'MANUAL-04-NOVEL',at,actor:'keeper-r3',answers:[false,true],note:'船司明确未装，码头明确已进场',evidenceIds:ids(flow,['H01N','H02T'])})
 if(result.error)throw Error('confirm04 setup failed: '+result.error)
 return result.flow
}
function authorizeBoth(flow,at=t23('15:00')){
 for(const billId of ['H1','H2']){
  const base=fullAuthorization(billId).authorization
  flow=recordAuthorization(flow,{id:'AUTH-'+billId,billId,at,actor:'keeper-r3',authorization:{...base,source:{...base.source,at}}}).flow
 }
 return flow
}
function state(flow,asOf){
 const p=projectFlow(flow,asOf)
 return {stale:p.manualStatus.stale,reviewRequired:p.manualStatus.reviewRequired,current:p.manualStatus.current,stage:p.stage,replayStage:p.replay.stage,closed:p.closed,blockers:p.blockers,conflicts:p.replay.conflicts.map(r=>r.eventId)}
}
const probes=[]
function probe(name,expected,fn){
 try{
  const actual=fn()
  const pass=typeof expected==='function'?expected(actual):JSON.stringify(actual)===JSON.stringify(expected)
  probes.push({name,pass,expected:typeof expected==='function'?'predicate':expected,actual})
 }catch(error){probes.push({name,pass:false,error:String(error?.message??error)})}
}

probe('R3-N1 late same-stage supporting backfill keeps manual current and execution review usable',true,()=>{
 let flow=confirm04(base04())
 flow=appendReceipt(flow,receipt('GATED','G-BACKFILL-EXEC',t23('09:30'),t23('10:45'),{text:'迟到补入既有历史：签认前已进场'},{source:'码头'}))
 flow=authorizeBoth(flow)
 const request=makeExecutionRequest()
 const review=reviewExecutionForFlow(flow,request)
 const manual=((({stale,reviewRequired,current})=>({stale,reviewRequired,current}))(state(flow,t23('11:00'))))
 return manual.stale===false&&manual.reviewRequired===false&&manual.current===true&&review.decision.allowed===true
})

probe('R3-N2 mixed same-time batch of supporting backfill and new occurrence still requires review',true,()=>{
 let flow=confirm04(base04())
 const at=t23('10:45')
 flow=appendReceipt(flow,receipt('GATED','G-BACKFILL-MIXED',t23('09:30'),at,{text:'同批迟到历史补证'},{source:'码头'}))
 flow=appendReceipt(flow,receipt('GATED','G-NEW-MIXED',t23('10:40'),at,{text:'同批但签认后新发生'},{source:'码头'}))
 const s=state(flow,t23('11:00'))
 return s.stale===true&&s.reviewRequired===true&&s.current===false
})

probe('R3-N3 equal-time supporting stage evidence plus equal-time unrelated business evidence does not self-stale',{stale:false,reviewRequired:false,current:true},()=>{
 let flow=seed()
 const load=receipt('LOADED','L-EQUAL-N3',t23('10:30'),t23('10:30'),{text:'等时收到的装船回执'})
 flow=appendReceipt(flow,load)
 flow=appendReceipt(flow,receipt('CONNECT','C-EQUAL-IRRELEVANT',t23('10:30'),t23('10:30'),{onTime:true,text:'等时但与箱况签认无关的接驳事实'}))
 const result=confirmRoute(flow,{id:'MANUAL-05-EQUAL-N3',at:t23('10:30'),actor:'keeper-r3',answers:[true],note:'等时支持证据已核对',evidenceIds:[key(load)]})
 if(result.error)throw Error('setup confirmation rejected: '+result.error)
 const s=state(result.flow,t23('10:30'))
 return {stale:s.stale,reviewRequired:s.reviewRequired,current:s.current}
})

probe('R3-N4 equal-time conflicting actual stage evidence still requires review',true,()=>{
 let flow=seed()
 const load=receipt('LOADED','L-EQUAL-CONFLICT',t23('10:30'),t23('10:30'),{text:'等时装船回执'})
 const gated=receipt('GATED','G-EQUAL-CONFLICT',t23('10:30'),t23('10:30'),{text:'同一接收时刻称仍在场内'},{source:'码头'})
 flow=appendAll(flow,[load,gated])
 const result=confirmRoute(flow,{id:'MANUAL-05-CONFLICT-N4',at:t23('10:30'),actor:'keeper-r3',answers:[true],note:'同一时刻矛盾先核实',evidenceIds:[key(load)]})
 if(result.error)throw Error('setup confirmation rejected: '+result.error)
 const s=state(result.flow,t23('10:30'))
 return s.stale===true&&s.reviewRequired===true&&s.current===false&&s.conflicts.includes('L-EQUAL-CONFLICT')&&s.conflicts.includes('G-EQUAL-CONFLICT')
})

probe('R3-N5 same-id divergent authoritative reply versions first arriving after confirmation require review',true,()=>{
 let flow=confirm04(base04())
 const first=reply('H01-POST-DIVERGENT','船公司','H01',false,t23('10:45'),{text:'第一版：仍未装船'})
 const second={...structuredClone(first),payload:{actual:true,question:'H01',answer:false,text:'第二版异文：仍未装船但细节更正'}}
 flow=appendReceipt(flow,first)
 flow=appendReceipt(flow,second)
 const s=state(flow,t23('11:00'))
 return s.stale===true&&s.reviewRequired===true&&s.current===false&&s.conflicts.includes('H01-POST-DIVERGENT')
})

probe('R3-N6 evidenced 04-to-05 path enforces missed reassessment before close and never auto-closes',true,()=>{
 let flow=appendAll(seed(),[
  receipt('BOOKED','B1',t23('08:00'),t23('08:00'),{text:'已确认订舱'},{source:'订舱部',boxId:null}),
  receipt('PICKED','P1',t23('09:00'),t23('09:00'),{text:'已提空箱'},{source:'车队'}),
  receipt('GATED','G1',t23('09:40'),t23('09:40'),{text:'重箱已进场'},{source:'码头'}),
  reply('H01N','船公司','H01',false),
  reply('H02T','码头','H02',true)
 ])
 flow=confirm04(flow)
 flow=authorizeBoth(flow)
 const request=makeExecutionRequest()
 const reviewed=reviewExecutionForFlow(flow,request)
 if(!reviewed.decision.allowed)throw Error('setup execution review denied: '+reviewed.decision.reasons.join('；'))
 flow=reviewed.flow
 flow=recordExecutionReceipt(flow,{id:'EXEC-RECEIPT-N6',request,receipt:executionReceipt(request)}).flow
 for(const row of [
  receipt('LOADED','L1',t23('17:00'),t23('17:00'),{text:'实际装船'}),
  plan('PLAN1',t23('18:00'),t24('10:00')),
  receipt('MISSED','M1',t24('10:20'),t24('10:40'),{text:'中转站明确失约'}),
  receipt('CONNECT','C1',t24('10:50'),t24('11:00'),{onTime:false,text:'迟到接驳'}),
  receipt('DELIVERED','D1',t28('15:00'),t28('15:05'),{text:'送达'}),
  receipt('SIGN','S1',t28('15:20'),t28('15:25'),{text:'签收凭证'},{source:'收货人'})
 ])flow=appendReceipt(flow,row)
 const loaded=flow.receipts.find(r=>r.eventId==='L1')
 const reconfirmed=confirmRoute(flow,{id:'MANUAL-05-RECONFIRM-N6',at:t28('15:40'),actor:'keeper-r3',answers:[true],note:'正式装船回执已重审核对',evidenceIds:[key(loaded)]})
 if(reconfirmed.error)throw Error('setup reconfirmation rejected: '+reconfirmed.error)
 flow=reconfirmed.flow
 const denied=closeCase(flow,{id:'CLOSE-N6-DENIED',at:t28('16:00'),actor:'keeper-r3',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'签收与费用授权已核对'})
 const afterDenied=projectFlow(denied.flow,t28('16:05'))
 if(denied.decision.allowed!==false||!denied.decision.reasons.includes('确认失约后需重评后续方案')||afterDenied.closed!==false||afterDenied.stage!=='05')return false
 flow=reassessFlow(denied.flow,{id:'REASSESS-N6',at:t28('16:10'),actor:'keeper-r3',note:'已重评后续班次、逐票交期和客户影响'}).flow
 const afterReassess=projectFlow(flow,t28('16:15'))
 if(afterReassess.closed!==false||afterReassess.tracking.reassessmentRequired!==false)return false
 const completed=closeCase(flow,{id:'CLOSE-N6-COMPLETE',at:t28('16:20'),actor:'keeper-r3',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'重评、签收与费用授权均已核对'})
 const final=projectFlow(completed.flow,t28('16:30'))
 return completed.decision.allowed===true&&final.closed===true&&final.stage==='CLOSED'
})

probe('R3-N7 same-id source correction refreshes projection into conflict and requires review',true,()=>{
 let flow=seed()
 const loaded=receipt('LOADED','L-CORRECTED',t23('10:00'),t23('10:00'),{text:'第一版称已装船'})
 flow=appendReceipt(flow,loaded)
 const confirmed=confirmRoute(flow,{id:'MANUAL-05-CORRECTION-N7',at:t23('10:30'),actor:'keeper-r3',answers:[true],note:'装船回执已核对',evidenceIds:[key(loaded)]})
 if(confirmed.error)throw Error('setup confirmation rejected: '+confirmed.error)
 const corrected={...structuredClone(loaded),kind:'GATED',source:'码头',receivedAt:t23('10:45'),payload:{actual:true,text:'同源同号更正：实际仍在场内'}}
 flow=appendReceipt(confirmed.flow,corrected)
 const s=state(flow,t23('11:00'))
 return s.stale===true&&s.reviewRequired===true&&s.current===false&&s.replayStage==='VERIFY'&&s.conflicts.includes('L-CORRECTED')
})

const passed=probes.filter(x=>x.pass).length,failed=probes.length-passed
console.log(JSON.stringify({root,total:probes.length,passed,failed,probes},null,2))
process.exitCode=failed?1:0
