import test from 'node:test'
import assert from 'node:assert/strict'
import {
 createFlow,appendReceipt,confirmRoute,recordAuthorization,reviewExecutionForFlow,
 recordExecutionReceipt,pauseFlow,resumeFlow,reassessFlow,closeCase,projectFlow
} from '../src/flow.ts'
import {makeExecutionSnapshot,makeExecutionRequest,executionReceipt,fullAuthorization} from './execution-fixture.mjs'

const key=r=>JSON.stringify([r.caseId,r.source,r.eventId])
const baseTime='2026-12-23T'
const atTime=t=>t.includes('T')?(t+(':00+08:00')):baseTime+t+':00+08:00'
function receipt(kind,eventId,time,payload={},overrides={}){
 return {
  caseId:'BK-2418',source:overrides.source??'船公司',eventId,kind,
  occurredAt:overrides.occurredAt??atTime(time),
  receivedAt:overrides.receivedAt??atTime(time),
  billId:overrides.billId??'H1',boxId:Object.hasOwn(overrides,'boxId')?overrides.boxId:'BOX1',
  payload:{actual:true,...payload}
 }
}
function reply(eventId,source,question,answer,time='10:00'){
 return receipt('REPLY',eventId,time,{question,answer},{source})
}
function plan(eventId,time,dueAt){
 return receipt('CONNECT_PLAN',eventId,time,{actual:false,dueAt,text:'计划接驳，仅为计划，不是实际接驳。'})
}
function manualEvidenceIds(events){
 return ['H01-NEG','H02-POS'].map(id=>key(events.find(r=>r.eventId===id)))
}
function seed(){
 const snapshot=makeExecutionSnapshot()
 return createFlow({
  caseId:'BK-2418',boxId:'BOX1',
  proposal:structuredClone(snapshot.proposal),
  bills:snapshot.bills.map(bill=>({billId:bill.billId,affected:bill.affected,authorization:null})),
  evidenceStore:structuredClone(snapshot.evidenceStore)
 })
}
function addOriginPath(flow){
 for(const r of [
  receipt('BOOKED','BK-01','08:00',{text:'已确认订舱。'},{source:'订舱部',boxId:null}),
  receipt('PICKED','BK-02','09:00',{text:'已提空箱。'},{source:'车队'}),
  receipt('GATED','BK-03','10:00',{text:'重箱已进场。'},{source:'码头'}),
  reply('H01-NEG','船公司','H01',false),
  reply('H02-POS','码头','H02',true)
 ])flow=appendReceipt(flow,r)
 return flow
}
function authorizeBoth(flow,at='2026-12-23T15:00:00+08:00'){
 for(const billId of ['H1','H2']){
  const base=fullAuthorization(billId).authorization
  const authorization={...base,source:{...base.source,at}}
  const result=recordAuthorization(flow,{id:'AUTH-'+billId,billId,at,actor:'客服甲',authorization})
  assert.equal(result.duplicate,false)
  flow=result.flow
 }
 return flow
}
function executeOnce(flow){
 const request=makeExecutionRequest()
 const reviewed=reviewExecutionForFlow(flow,request)
 assert.equal(reviewed.decision.allowed,true)
 flow=reviewed.flow
 const recorded=recordExecutionReceipt(flow,{id:'EXEC-RECORD-1',request,receipt:executionReceipt(request)})
 assert.equal(recorded.duplicate,false)
 return recorded.flow
}
function timelineKinds(flow,asOf){
 return projectFlow(flow,asOf).timeline.map(row=>row.type+':'+(row.kind??row.action??''))
}

test('02→03→04→05 shares one timeline, execution gate, closure and old-time replay',()=>{
 let flow=addOriginPath(seed())
 assert.equal(projectFlow(flow,'2026-12-23T08:30:00+08:00').stage,'02')
 assert.equal(projectFlow(flow,'2026-12-23T09:30:00+08:00').stage,'03')
 assert.equal(projectFlow(flow,'2026-12-23T10:30:00+08:00').stage,'04')
 const events=flow.receipts
 const confirmation=confirmRoute(flow,{
  id:'MANUAL-04-1',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],
  note:'船司确认未装，码头确认重箱已进场',evidenceIds:manualEvidenceIds(events)
 })
 assert.equal(confirmation.result,'04')
 flow=confirmation.flow
 const repeated=confirmRoute(flow,{
  id:'MANUAL-04-1',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],
  note:'船司确认未装，码头确认重箱已进场',evidenceIds:manualEvidenceIds(events)
 })
 assert.equal(repeated.duplicate,true)
 assert.deepEqual(timelineKinds(repeated.flow,'2026-12-23T10:40:00+08:00'),timelineKinds(flow,'2026-12-23T10:40:00+08:00'))
 flow=authorizeBoth(flow)
 flow=executeOnce(flow)
 for(const r of [
  receipt('LOADED','BK-04','17:00',{text:'改订后实际装船。'}),
  plan('PLAN-C1','18:00','2026-12-24T10:00:00+08:00'),
  receipt('CONNECT','C1','2026-12-24T09:30',{actual:true,onTime:true,text:'已按时接上续程船。'},{receivedAt:'2026-12-24T09:40:00+08:00'}),
  receipt('ARRIVED','A1','2026-12-27T08:00',{text:'抵达目的港。'},{receivedAt:'2026-12-27T08:05:00+08:00'}),
  receipt('AVAILABLE','AV1','2026-12-27T10:00',{text:'可提货。'},{receivedAt:'2026-12-27T10:05:00+08:00'}),
  receipt('DELIVERED','D1','2026-12-28T15:00',{text:'已送达收货人仓库。'},{receivedAt:'2026-12-28T15:05:00+08:00'}),
  receipt('SIGN','S1','2026-12-28T15:20',{text:'收货人签收凭证，费用结算单已核对。'},{receivedAt:'2026-12-28T15:25:00+08:00'})
 ])flow=appendReceipt(flow,r)
 const loadedId=key(flow.receipts.find(r=>r.eventId==='BK-04'))
 const reconfirmed=confirmRoute(flow,{id:'MANUAL-05-AFTER-LOADED',at:'2026-12-28T15:40:00+08:00',actor:'客服甲',answers:[true],note:'装船及交付后重审：船司正式装船回执已核对',evidenceIds:[loadedId]})
 assert.equal(reconfirmed.error,'')
 flow=reconfirmed.flow
 const beforeClose=projectFlow(flow,'2026-12-28T16:00:00+08:00')
 assert.equal(beforeClose.stage,'05')
 assert.equal(beforeClose.closed,false)
 assert.deepEqual(beforeClose.tracking.milestones.map(m=>m.key+':'+m.state),[
  'connection:on-time','arrival:actual','available:actual','delivery:actual'
 ])
 const close=closeCase(flow,{id:'CLOSE-1',at:'2026-12-28T16:10:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'签收凭证与两票费用授权已核对'})
 assert.equal(close.decision.allowed,true)
 flow=close.flow
 const final=projectFlow(flow,'2026-12-28T17:00:00+08:00')
 assert.equal(final.closed,true)
 assert.equal(final.stage,'CLOSED')
 assert.equal(final.nextOwner,'已结案')
 const types=final.timeline.map(row=>row.type)
 assert.deepEqual(types,[
  'receipt','receipt','receipt','receipt','receipt',
  'manual-route','manual-authorization','manual-authorization','execution-review','execution-receipt',
  'receipt','receipt','receipt','receipt','receipt','receipt','receipt','manual-route','manual-close'
 ])
 assert.equal(final.timeline.filter(row=>row.type==='manual-route').length,2)
 assert.equal(final.receipts.filter(r=>r.eventId==='BK-03').length,1)
 const old=projectFlow(flow,'2026-12-23T15:30:00+08:00')
 assert.equal(old.stage,'04')
 assert.equal(old.executions.length,0)
 assert.equal(old.bills.every(bill=>bill.authorization===null),false)
 assert.ok(!old.timeline.some(row=>row.at>'2026-12-23T15:30:00+08:00'))
 assert.ok(!old.timeline.some(row=>row.kind==='LOADED'||row.type==='execution-receipt'||row.type==='manual-close'))
})

test('direct 04 entry preserves conflicting original receipts and never leaks future confirmation',()=>{
 let flow=seed()
 const conflictA=receipt('LOADED','RC-03','11:00',{text:'本箱已装上 CORAL SEA 018E。'})
 const conflictB={...conflictA,kind:'GATED',receivedAt:'2026-12-23T12:00:00+08:00',payload:{actual:true,text:'本箱仍在堆场，尚未装船。'}}
 for(const r of [receipt('PICKED','RC-01','08:00',{text:'已完成提箱。'},{source:'车队'}),receipt('GATED','RC-02','09:00',{text:'重箱已进场。'},{source:'码头'}),conflictA,conflictB,reply('H01-NEG','船公司','H01',false),reply('H02-POS','码头','H02',true)])flow=appendReceipt(flow,r)
 assert.equal(projectFlow(flow,'2026-12-23T12:30:00+08:00').replay.stage,'VERIFY')
 const confirmed=confirmRoute(flow,{id:'MANUAL-DIRECT-04',at:'2026-12-23T12:40:00+08:00',actor:'客服乙',answers:[false,true],note:'同号冲突已核：船司确认未装，码头确认进场',evidenceIds:manualEvidenceIds(flow.receipts)})
 assert.equal(confirmed.result,'04')
 flow=confirmed.flow
 const now=projectFlow(flow,'2026-12-23T13:00:00+08:00')
 assert.equal(now.stage,'04')
 assert.equal(now.receipts.filter(r=>r.eventId==='RC-03').length,2)
 assert.deepEqual(now.replay.conflicts.map(r=>r.payload.text),['本箱已装上 CORAL SEA 018E。','本箱仍在堆场，尚未装船。'])
 const old=projectFlow(flow,'2026-12-23T12:30:00+08:00')
 assert.equal(old.manual,null)
 assert.ok(!old.timeline.some(row=>row.type==='manual-route'))
 flow=appendReceipt(flow,receipt('LOADED','RC-04','2026-12-23T12:40',{text:'人工确认后收到新的正式装船回执。'},{receivedAt:'2026-12-23T12:41:00+08:00'}))
 const advanced=projectFlow(flow,'2026-12-23T12:42:00+08:00')
 assert.equal(advanced.stage,'05')
 assert.equal(advanced.replay.stage,'VERIFY')
 assert.equal(advanced.receipts.filter(r=>r.eventId==='RC-03').length,2)
})

test('connection deadline without a receipt enters verification only and never creates a missed incident',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 flow=appendReceipt(flow,plan('PLAN-C1','18:00','2026-12-24T10:00:00+08:00'))
 const due=projectFlow(flow,'2026-12-24T10:30:00+08:00')
 assert.equal(due.stage,'05')
 assert.equal(due.tracking.connection.state,'overdue-unverified')
 assert.equal(due.tracking.exception,null)
 assert.equal(due.tracking.reassessmentRequired,false)
 assert.equal(due.replay.incidents.length,0)
 assert.match(due.nextOwner,/船公司/)
 assert.ok(due.blockers.some(x=>x.includes('接驳')&&x.includes('回执')))
 assert.equal(due.timeline.filter(row=>row.kind==='MISSED').length,0)
})

test('late-arriving on-time connection evidence continues tracking and old cursor keeps the earlier uncertainty',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 flow=appendReceipt(flow,plan('PLAN-C1','18:00','2026-12-24T10:00:00+08:00'))
 flow=appendReceipt(flow,receipt('CONNECT','C1','2026-12-24T09:30',{onTime:true,text:'中转站补传：已按时装上进港续程船。'},{receivedAt:'2026-12-24T11:00:00+08:00'}))
 const now=projectFlow(flow,'2026-12-24T11:30:00+08:00')
 assert.equal(now.tracking.connection.state,'on-time')
 assert.equal(now.tracking.exception,null)
 assert.match(now.nextOwner,/目的港|船公司/)
 const old=projectFlow(flow,'2026-12-24T10:30:00+08:00')
 assert.equal(old.tracking.connection.state,'overdue-unverified')
 assert.equal(old.timeline.filter(row=>row.kind==='CONNECT').length,0)
})

test('confirmed missed connection appends one exception and requires re-evaluation before follow-up work',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 flow=appendReceipt(flow,plan('PLAN-C1','18:00','2026-12-24T10:00:00+08:00'))
 flow=appendReceipt(flow,receipt('MISSED','M1','2026-12-24T10:20',{text:'中转站确认未赶上原定接驳船。'},{receivedAt:'2026-12-24T10:40:00+08:00'}))
 const missed=projectFlow(flow,'2026-12-24T11:00:00+08:00')
 assert.equal(missed.tracking.exception?.kind,'MISSED')
 assert.equal(missed.tracking.reassessmentRequired,true)
 assert.equal(missed.replay.incidents.length,1)
 const reevaluated=reassessFlow(flow,{id:'REASSESS-1',at:'2026-12-24T11:20:00+08:00',actor:'客服甲',note:'已重评后续班次和逐票交期'})
 assert.equal(reevaluated.duplicate,false)
 flow=reevaluated.flow
 const now=projectFlow(flow,'2026-12-24T11:30:00+08:00')
 assert.equal(now.tracking.reassessmentRequired,false)
 assert.equal(now.timeline.filter(row=>row.kind==='MISSED').length,1)
 assert.equal(now.timeline.filter(row=>row.action==='reassess').length,1)
 assert.ok(now.receipts.some(r=>r.eventId==='PLAN-C1'))
})

test('pause and resume are timeline actions and replaying before them hides the pause',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 const paused=pauseFlow(flow,{id:'PAUSE-1',at:'2026-12-23T18:00:00+08:00',actor:'客服甲',reason:'等待客户确认是否改港'})
 assert.equal(paused.duplicate,false)
 flow=paused.flow
 assert.equal(projectFlow(flow,'2026-12-23T18:30:00+08:00').paused,true)
 const resumed=resumeFlow(flow,{id:'RESUME-1',at:'2026-12-23T19:00:00+08:00',actor:'客服甲',note:'客户要求继续跟踪'})
 assert.equal(resumed.duplicate,false)
 flow=resumed.flow
 assert.equal(projectFlow(flow,'2026-12-23T19:30:00+08:00').paused,false)
 const old=projectFlow(flow,'2026-12-23T17:30:00+08:00')
 assert.equal(old.paused,false)
 assert.equal(old.timeline.filter(row=>row.action==='pause'||row.action==='resume').length,0)
})

test('closure refuses missing sign voucher or cost authorization and only closes when both are present',()=>{
 let flow=addOriginPath(seed())
 flow=authorizeBoth(flow)
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'实际装船。'}))
 flow=appendReceipt(flow,receipt('DELIVERED','D1','2026-12-28T15:00',{text:'已送达。'},{receivedAt:'2026-12-28T15:05:00+08:00'}))
 const withoutSign=closeCase(flow,{id:'CLOSE-BAD-1',at:'2026-12-28T15:30:00+08:00',actor:'客服甲',signEvidenceId:'missing',costAuthorizationId:'AUTH-H1',note:'尝试结案'})
 assert.equal(withoutSign.decision.allowed,false)
 assert.match(withoutSign.decision.reasons.join(' '),/签收凭证/)
 assert.equal(projectFlow(withoutSign.flow,'2026-12-28T16:00:00+08:00').closed,false)
 flow=appendReceipt(flow,receipt('SIGN','S1','2026-12-28T15:20',{text:'签收凭证。'},{receivedAt:'2026-12-28T15:25:00+08:00'}))
 const closed=closeCase(flow,{id:'CLOSE-OK-1',at:'2026-12-28T16:10:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'签收与费用授权已核对'})
 assert.equal(closed.decision.allowed,true)
 assert.equal(projectFlow(closed.flow,'2026-12-28T16:30:00+08:00').closed,true)
 assert.equal(projectFlow(closed.flow,'2026-12-28T16:00:00+08:00').closed,false)
})

test('confirmed miss reassessment obligation survives later connection evidence and replacement plans',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 flow=appendReceipt(flow,plan('PLAN-C1','18:00','2026-12-24T10:00:00+08:00'))
 flow=appendReceipt(flow,receipt('MISSED','M1','2026-12-24T10:20',{text:'中转站确认未赶上原定接驳船。'},{receivedAt:'2026-12-24T10:40:00+08:00'}))
 flow=appendReceipt(flow,receipt('CONNECT','C-RECOVER','2026-12-24T10:50',{onTime:false,text:'后续补到迟到接驳证据。'},{receivedAt:'2026-12-24T11:00:00+08:00'}))
 flow=appendReceipt(flow,plan('PLAN-C2','2026-12-24T11:05','2026-12-24T13:00:00+08:00'))
 const now=projectFlow(flow,'2026-12-24T11:30:00+08:00')
 assert.equal(now.tracking.connection.state,'late')
 assert.equal(now.tracking.exception?.eventId,'M1')
 assert.equal(now.tracking.reassessmentRequired,true)
 assert.ok(now.blockers.some(x=>x.includes('重评')))
 assert.match(now.nextOwner,/重评/)
 assert.equal(now.timeline.filter(row=>row.kind==='MISSED').length,1)
 const old=projectFlow(flow,'2026-12-24T10:45:00+08:00')
 assert.equal(old.timeline.filter(row=>row.kind==='CONNECT').length,0)
 assert.equal(old.tracking.exception?.eventId,'M1')
 const premature=reassessFlow(flow,{id:'REASSESS-TOO-EARLY',at:'2026-12-24T10:30:00+08:00',actor:'客服甲',note:'这条早于失约接收时间的记录不能清除重评义务'})
 flow=premature.flow
 assert.equal(projectFlow(flow,'2026-12-24T11:30:00+08:00').tracking.reassessmentRequired,true)
 const done=reassessFlow(flow,{id:'REASSESS-AFTER-MISSED',at:'2026-12-24T11:20:00+08:00',actor:'客服甲',note:'已重评后续班次、逐票交期和客户影响'})
 flow=done.flow
 const cleared=projectFlow(flow,'2026-12-24T11:30:00+08:00')
 assert.equal(cleared.tracking.exception?.eventId,'M1')
 assert.equal(cleared.tracking.reassessmentRequired,false)
 assert.equal(cleared.timeline.filter(row=>row.kind==='MISSED').length,1)
})

test('stale manual signoff blocks execution receipt and closure until explicit re-confirmation while old replay stays current',()=>{
 let flow=addOriginPath(seed())
 const evidenceIds=manualEvidenceIds(flow.receipts)
 flow=confirmRoute(flow,{id:'MANUAL-04-STALE-BASE',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],note:'船司确认未装，码头确认重箱已进场',evidenceIds}).flow
 flow=authorizeBoth(flow)
 const request=makeExecutionRequest()
 const firstReview=reviewExecutionForFlow(flow,request)
 assert.equal(firstReview.decision.allowed,true)
 flow=firstReview.flow
 flow=appendReceipt(flow,receipt('LOADED','LATE-LOADED','2026-12-23T12:30',{text:'确认后补到正式装船回执。'},{receivedAt:'2026-12-23T12:40:00+08:00'}))
 const stale=projectFlow(flow,'2026-12-23T12:50:00+08:00')
 assert.equal(stale.manual?.result,'04')
 assert.equal(stale.manual?.current,false)
 assert.equal(stale.manual?.stale,true)
 assert.equal(stale.manualStatus?.state,'stale')
 assert.ok(stale.blockers.some(x=>x.includes('重审')))
 assert.match(stale.nextOwner,/重审/)
 const old=projectFlow(flow,'2026-12-23T11:00:00+08:00')
 assert.equal(old.manual?.current,true)
 assert.equal(old.stage,'04')
 assert.ok(!old.blockers.some(x=>x.includes('重审')))
 const reviewed=reviewExecutionForFlow(flow,{...request,submittedAt:'2026-12-23T17:10:00+08:00'})
 assert.equal(reviewed.decision.allowed,false)
 assert.ok(reviewed.decision.reasons.some(x=>x.includes('重审')))
 flow=reviewed.flow
 assert.throws(()=>recordExecutionReceipt(flow,{id:'EXEC-RECEIPT-STALE',request,receipt:{...executionReceipt(request),at:'2026-12-23T17:11:00+08:00'}}),/重审|人工确认/)
 flow=appendReceipt(flow,receipt('DELIVERED','D1','2026-12-28T15:00',{text:'已送达。'},{receivedAt:'2026-12-28T15:05:00+08:00'}))
 flow=appendReceipt(flow,receipt('SIGN','S1','2026-12-28T15:20',{text:'签收凭证。'},{receivedAt:'2026-12-28T15:25:00+08:00'}))
 const refused=closeCase(flow,{id:'CLOSE-STALE',at:'2026-12-28T15:30:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'尝试在旧签认状态下结案'})
 assert.equal(refused.decision.allowed,false)
 assert.ok(refused.decision.reasons.some(x=>x.includes('重审')))
 flow=appendReceipt(flow,reply('H01-NEG-REVIEW','船公司','H01',false,'2026-12-28T15:35'))
 const reEvidence=[key(flow.receipts.find(r=>r.eventId==='H01-NEG-REVIEW')),evidenceIds[1]]
 const reconfirmed=confirmRoute(flow,{id:'MANUAL-04-RECONFIRMED',at:'2026-12-28T15:40:00+08:00',actor:'客服甲',answers:[false,true],note:'已重审：船司更正装船记录并再次确认未装，码头进场事实不变',evidenceIds:reEvidence})
 assert.equal(reconfirmed.error,'')
 flow=reconfirmed.flow
 const current=projectFlow(flow,'2026-12-28T15:45:00+08:00')
 assert.equal(current.manual?.id,'MANUAL-04-RECONFIRMED')
 assert.equal(current.manual?.current,true)
 assert.equal(current.manualStatus?.state,'current')
 assert.equal(current.timeline.filter(row=>row.type==='manual-route').length,2)
 const closed=closeCase(flow,{id:'CLOSE-AFTER-RECONFIRM',at:'2026-12-28T16:00:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'重审后签收与费用授权已核对'})
 assert.equal(closed.decision.allowed,true)
})

test('same-cursor manual actions preserve append order instead of lexical action id order',()=>{
 const at='2026-12-23T15:00:00+08:00'
 let flow=addOriginPath(seed())
 flow=confirmRoute(flow,{id:'ZZZ-MANUAL-04',at,actor:'客服甲',answers:[false,true],note:'船司确认未装，码头确认进场',evidenceIds:manualEvidenceIds(flow.receipts)}).flow
 const request={...makeExecutionRequest(),key:'REQ-SAME-CURSOR',submittedAt:at}
 flow=reviewExecutionForFlow(flow,request).flow
 for(const billId of ['H1','H2'])flow=recordAuthorization(flow,{id:'AAA-AUTH-'+billId,billId,at,actor:'客服甲',authorization:{...fullAuthorization(billId).authorization,source:{...fullAuthorization(billId).authorization.source,at}}}).flow
 const reviewed=reviewExecutionForFlow(flow,request)
 assert.equal(reviewed.decision.allowed,true)
 flow=reviewed.flow
 flow=recordExecutionReceipt(flow,{id:'MMM-EXECUTION-RECEIPT',request,receipt:{...executionReceipt(request),at}}).flow
 const rows=projectFlow(flow,at).timeline.filter(row=>row.type!=='receipt')
 assert.deepEqual(rows.map(row=>row.id),[
  'ZZZ-MANUAL-04',
  'EXECREVIEW-REQ-SAME-CURSOR-1',
  'AAA-AUTH-H1',
  'AAA-AUTH-H2',
  'EXECREVIEW-REQ-SAME-CURSOR-2',
  'MMM-EXECUTION-RECEIPT'
 ])
})

test('confirmRoute rejects invalid evidence without saving manual actions',()=>{
 const at='2026-12-23T17:30:00+08:00'
 const makeLoaded=()=>appendReceipt(seed(),receipt('LOADED','L1','17:00',{text:'已装船。'}))
 for(const [name,evidenceIds] of [
  ['empty',[]],
  ['fabricated',['not-a-real-evidence-id']]
 ]){
  const flow=makeLoaded()
  const result=confirmRoute(flow,{id:'BAD-'+name,at,actor:'客服甲',answers:[true],note:'尝试无效确认',evidenceIds})
  assert.notEqual(result.error,'',name)
  assert.equal(result.flow.actions.length,0,name)
 }
 const wrongKinds=[
  ['wrong-role',receipt('LOADED','L-WRONG-ROLE','17:00',{text:'码头自称装船。'},{source:'码头'})],
  ['wrong-box',receipt('LOADED','L-WRONG-BOX','17:00',{text:'缺少本案箱号绑定。'},{boxId:null})],
 ]
 for(const [name,row] of wrongKinds){
  let flow=appendReceipt(seed(),row)
  const result=confirmRoute(flow,{id:'BAD-'+name,at,actor:'客服甲',answers:[true],note:'尝试无效确认',evidenceIds:[key(row)]})
  assert.notEqual(result.error,'',name)
  assert.equal(result.flow.actions.length,0,name)
 }
 let wrongQuestion=seed()
 const questionRow=reply('H02-POS-ONLY','码头','H02',true,'17:00')
 wrongQuestion=appendReceipt(wrongQuestion,questionRow)
 const wrongQuestionResult=confirmRoute(wrongQuestion,{id:'BAD-QUESTION',at,actor:'客服甲',answers:[true],note:'错问题证据',evidenceIds:[key(questionRow)]})
 assert.notEqual(wrongQuestionResult.error,'')
 assert.equal(wrongQuestionResult.flow.actions.length,0)
 let future=seed()
 const futureRow=receipt('LOADED','L-FUTURE','17:00',{text:'确认后才收到的装船证据。'},{receivedAt:'2026-12-23T18:00:00+08:00'})
 future=appendReceipt(future,futureRow)
 const futureResult=confirmRoute(future,{id:'BAD-FUTURE',at,actor:'客服甲',answers:[true],note:'确认后才收到的证据',evidenceIds:[key(futureRow)]})
 assert.notEqual(futureResult.error,'')
 assert.equal(futureResult.flow.actions.length,0)
 let duplicate=addOriginPath(seed())
 const duplicateResult=confirmRoute(duplicate,{id:'BAD-DUPLICATE',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],note:'重复证据',evidenceIds:[manualEvidenceIds(duplicate.receipts)[0],manualEvidenceIds(duplicate.receipts)[0]]})
 assert.notEqual(duplicateResult.error,'')
 assert.equal(duplicateResult.flow.actions.length,0)
})

test('all four legal manual paths and lawful conflicting evidence can still be confirmed',()=>{
 const at='2026-12-23T12:30:00+08:00'
 const addReply=(flow,eventId,source,question,answer)=>appendReceipt(flow,reply(eventId,source,question,answer,'12:00'))
 const cases=[
  {result:'05',answers:[true],rows:[receipt('LOADED','P05','12:00',{text:'已装船。'})],ids:['P05']},
  {result:'04',answers:[false,true],rows:[],ids:['H01-N','H02-Y'],replies:[['H01-N','船公司','H01',false],['H02-Y','码头','H02',true]]},
  {result:'03',answers:[false,false,true],rows:[],ids:['H01-N','H02-N','H03-Y'],replies:[['H01-N','船公司','H01',false],['H02-N','码头','H02',false],['H03-Y','车队','H03',true]]},
  {result:'02',answers:[false,false,false],rows:[],ids:['H01-N','H02-N','H03-N'],replies:[['H01-N','船公司','H01',false],['H02-N','码头','H02',false],['H03-N','车队','H03',false]]}
 ]
 for(const item of cases){
  let flow=seed()
  for(const row of item.rows??[])flow=appendReceipt(flow,row)
  for(const row of item.replies??[])flow=addReply(flow,...row)
  const evidenceIds=item.ids.map(id=>key(flow.receipts.find(r=>r.eventId===id)))
  const result=confirmRoute(flow,{id:'OK-'+item.result,at,actor:'客服甲',answers:item.answers,note:'合法路径证据已逐项核对',evidenceIds})
  assert.equal(result.error,'',item.result+' '+result.error)
  assert.equal(result.result,item.result)
  assert.equal(result.flow.actions.length,1)
 }
 let conflict=seed()
 const conflictA=receipt('LOADED','RC-03','11:00',{text:'本箱已装上 CORAL SEA 018E。'})
 const conflictB={...conflictA,kind:'GATED',receivedAt:'2026-12-23T12:00:00+08:00',payload:{actual:true,text:'本箱仍在堆场，尚未装船。'}}
 for(const r of [conflictA,conflictB,reply('H01-NEG','船公司','H01',false),reply('H02-POS','码头','H02',true)])conflict=appendReceipt(conflict,r)
 const confirmed=confirmRoute(conflict,{id:'OK-CONFLICT-04',at:'2026-12-23T12:40:00+08:00',actor:'客服乙',answers:[false,true],note:'同号冲突已核：船司确认未装，码头确认进场',evidenceIds:manualEvidenceIds(conflict.receipts)})
 assert.equal(confirmed.error,'')
 assert.equal(confirmed.result,'04')
 assert.equal(confirmed.flow.receipts.filter(r=>r.eventId==='RC-03').length,2)
})

test('CONNECT_PLAN requires explicit zoned dueAt and may already be overdue when received',()=>{
 let flow=seed()
 flow=appendReceipt(flow,receipt('LOADED','BK-04','17:00',{text:'首程已装船。'}))
 for(const [name,payload] of [
  ['missing',{actual:false,text:'无到期时间'}],
  ['invalid',{actual:false,dueAt:'tomorrow',text:'非法到期时间'}],
  ['unzoned',{actual:false,dueAt:'2026-12-24T10:00:00',text:'缺时区到期时间'}],
  ['calendar',{actual:false,dueAt:'2026-02-30T10:00:00+08:00',text:'不存在日历日期的到期时间'}]
 ]){
  assert.throws(()=>appendReceipt(flow,receipt('CONNECT_PLAN','PLAN-'+name,'18:00',payload)),/BAD_INPUT/,name)
 }
 const valid=receipt('CONNECT_PLAN','PLAN-PAST-DUE','2026-12-23T18:00',{actual:false,dueAt:'2026-12-23T17:30:00+08:00',text:'收到时已过期计划。'},{receivedAt:'2026-12-23T18:00:00+08:00'})
 flow=appendReceipt(flow,valid)
 assert.equal(projectFlow(flow,'2026-12-23T18:00:00+08:00').tracking.connection.state,'overdue-unverified')
})

test('late same-stage supporting evidence does not stale, while new stage-changing evidence still does',()=>{
 let flow=seed()
 for(const r of [
  receipt('PICKED','P1','09:00',{text:'已提空箱。'},{source:'车队'}),
  reply('H01-NEG','船公司','H01',false),
  reply('H02-POS','码头','H02',true)
 ])flow=appendReceipt(flow,r)
 const confirmed=confirmRoute(flow,{id:'MANUAL-04-LATE-SUPPORT',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],note:'船司确认未装，码头确认已进场',evidenceIds:manualEvidenceIds(flow.receipts)})
 assert.equal(confirmed.error,'')
 flow=confirmed.flow
 flow=appendReceipt(flow,receipt('GATED','G-LATE-SUPPORT','2026-12-23T09:30',{text:'迟到补入既有历史：码头确认该箱早在签认前已进场。'},{source:'码头',receivedAt:'2026-12-23T10:45:00+08:00'}))
 const supported=projectFlow(flow,'2026-12-23T11:00:00+08:00')
 assert.equal(supported.manual?.current,true)
 assert.equal(supported.manual?.stale,false)
 assert.equal(supported.manualStatus.reviewRequired,false)
 const nonBackfill=appendReceipt(confirmed.flow,receipt('GATED','G-NEW-OCCURRENCE','2026-12-23T10:40',{text:'签认后新发生的进场事实，不是既有历史补证。'},{source:'码头',receivedAt:'2026-12-23T10:45:00+08:00'}))
 const nonBackfillView=projectFlow(nonBackfill,'2026-12-23T11:00:00+08:00')
 assert.equal(nonBackfillView.manual?.current,false)
 assert.equal(nonBackfillView.manual?.stale,true)
 assert.equal(nonBackfillView.manualStatus.reviewRequired,true)
 flow=appendReceipt(flow,receipt('LOADED','LATE-LOADED-NEGATIVE','2026-12-23T12:30',{text:'确认后补到正式装船回执。'},{receivedAt:'2026-12-23T12:40:00+08:00'}))
 const stale=projectFlow(flow,'2026-12-23T12:50:00+08:00')
 assert.equal(stale.manual?.current,false)
 assert.equal(stale.manual?.stale,true)
 assert.equal(stale.manualStatus.reviewRequired,true)
})

test('equal-time supporting evidence may sign without self-staling, while equal-time opposite evidence requires review',()=>{
 let flow=seed()
 const row=receipt('LOADED','L-EQUAL-SUPPORT','2026-12-23T10:30',{text:'等时收到的装船回执。'},{receivedAt:'2026-12-23T10:30:00+08:00'})
 flow=appendReceipt(flow,row)
 const confirmed=confirmRoute(flow,{id:'MANUAL-05-EQUAL',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[true],note:'等时支持证据已核对',evidenceIds:[key(row)]})
 assert.equal(confirmed.error,'')
 const current=projectFlow(confirmed.flow,'2026-12-23T10:30:00+08:00')
 assert.equal(current.manual?.current,true)
 assert.equal(current.manual?.stale,false)
 assert.equal(current.manualStatus.reviewRequired,false)

 let opposed=seed()
 const prior=receipt('LOADED','L-PRIOR','10:00',{text:'此前装船回执。'})
 opposed=appendReceipt(opposed,prior)
 opposed=appendReceipt(opposed,reply('H01-OPPOSE','船公司','H01',false,'2026-12-23T10:30'))
 const signoff=confirmRoute(opposed,{id:'MANUAL-05-OPPOSE',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[true],note:'核对装船回执',evidenceIds:[key(prior)]})
 assert.equal(signoff.error,'')
 const stale=projectFlow(signoff.flow,'2026-12-23T10:30:00+08:00')
 assert.equal(stale.manual?.current,false)
 assert.equal(stale.manual?.stale,true)
 assert.equal(stale.manualStatus.reviewRequired,true)
})

test('confirmed-miss reassessment is a closure precondition and a denied close stays open',()=>{
 let flow=seed()
 for(const r of [
  receipt('LOADED','L1','17:00',{text:'已装船。'}),
  receipt('CONNECT_PLAN','PLAN1','18:00',{actual:false,dueAt:'2026-12-24T10:00:00+08:00',text:'接驳计划。'}),
  receipt('MISSED','M1','2026-12-24T10:20',{text:'中转站确认失约。'},{receivedAt:'2026-12-24T10:40:00+08:00'}),
  receipt('CONNECT','C1','2026-12-24T10:50',{onTime:false,text:'迟到接驳。'},{receivedAt:'2026-12-24T11:00:00+08:00'}),
  receipt('DELIVERED','D1','2026-12-28T15:00',{text:'已送达。'},{receivedAt:'2026-12-28T15:05:00+08:00'}),
  receipt('SIGN','S1','2026-12-28T15:20',{text:'签收凭证。'},{source:'收货人',receivedAt:'2026-12-28T15:25:00+08:00'})
 ])flow=appendReceipt(flow,r)
 flow=authorizeBoth(flow,'2026-12-28T15:30:00+08:00')
 const before=projectFlow(flow,'2026-12-28T15:35:00+08:00')
 assert.equal(before.tracking.reassessmentRequired,true)
 const refused=closeCase(flow,{id:'CLOSE-DENIED-REASSESS',at:'2026-12-28T16:00:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'签收与授权已核对，但失约尚未重评'})
 assert.equal(refused.decision.allowed,false)
 assert.ok(refused.decision.reasons.some(x=>x.includes('重评')))
 assert.equal(projectFlow(refused.flow,'2026-12-28T16:05:00+08:00').closed,false)
 const reassessed=reassessFlow(refused.flow,{id:'REASSESS-BEFORE-CLOSE',at:'2026-12-28T16:10:00+08:00',actor:'客服甲',note:'已重评后续班次、逐票交期和客户影响'})
 assert.equal(reassessed.duplicate,false)
 flow=reassessed.flow
 assert.equal(projectFlow(flow,'2026-12-28T16:15:00+08:00').closed,false)
 const closed=closeCase(flow,{id:'CLOSE-AFTER-REASSESS',at:'2026-12-28T16:20:00+08:00',actor:'客服甲',signEvidenceId:key(flow.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'失约重评、签收与费用授权均已核对'})
 assert.equal(closed.decision.allowed,true)
 assert.equal(projectFlow(closed.flow,'2026-12-28T16:30:00+08:00').closed,true)
})

test('post-confirmation same-id divergent versions invalidate signoff while exact retransmission stays current',()=>{
 const confirmed04=()=>{
  let flow=seed()
  for(const r of [
   receipt('PICKED','P1','09:00',{text:'已提空箱。'},{source:'车队'}),
   reply('H01-NEG','船公司','H01',false),
   reply('H02-POS','码头','H02',true)
  ])flow=appendReceipt(flow,r)
  const confirmed=confirmRoute(flow,{id:'MANUAL-04-POST-DIVERGENT-BASE',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],note:'船司明确未装，码头明确已进场',evidenceIds:manualEvidenceIds(flow.receipts)})
  assert.equal(confirmed.error,'')
  return confirmed.flow
 }
 const authoritativeReply=(eventId,time,text)=>{
  const row=reply(eventId,'船公司','H01',false,time)
  row.payload.text=text
  return row
 }
 const inspect=(flow)=>{
  flow=authorizeBoth(flow,'2026-12-23T10:50:00+08:00')
  const projection=projectFlow(flow,'2026-12-23T15:59:00+08:00')
  const review=reviewExecutionForFlow(flow,makeExecutionRequest())
  return {flow,projection,decision:review.decision}
 }
 const requireStale=result=>{
  assert.equal(result.projection.manualStatus.stale,true)
  assert.equal(result.projection.manualStatus.reviewRequired,true)
  assert.equal(result.projection.manualStatus.current,false)
  assert.ok(result.projection.replay.conflicts.length>=2)
  assert.ok(result.projection.blockers.some(x=>x.includes('重审')))
  assert.equal(result.decision.allowed,false)
  assert.ok(result.decision.reasons.some(x=>x.includes('重审')))
  assert.equal(result.decision.checks.manual,'fail')
  const withSign=appendReceipt(result.flow,receipt('SIGN','S1','2026-12-23T15:30',{text:'收货人签收凭证。'},{receivedAt:'2026-12-23T15:31:00+08:00'}))
  const close=closeCase(withSign,{id:'CLOSE-SAMEID-DENIED',at:'2026-12-23T15:40:00+08:00',actor:'客服甲',signEvidenceId:key(withSign.receipts.find(r=>r.eventId==='S1')),costAuthorizationId:'AUTH-H1',note:'尝试在同号异文未重审时结案'})
  assert.equal(close.decision.allowed,false)
  assert.ok(close.decision.reasons.some(x=>x.includes('重审')))
 }

 const first=authoritativeReply('H01-POST-DIVERGENT','2026-12-23T10:45','第一版：仍未装船')
 const sameTimeSecond={...structuredClone(first),payload:{...first.payload,text:'第二版异文：仍未装船但箱态细节已更正'}}
 const sameTime=inspect(appendReceipt(appendReceipt(confirmed04(),first),sameTimeSecond))
 requireStale(sameTime)

 const laterFirst=authoritativeReply('H01-POST-DIVERGENT-LATER','2026-12-23T10:45','第一版：仍未装船')
 const laterSecond={...structuredClone(laterFirst),occurredAt:'2026-12-23T10:46:00+08:00',receivedAt:'2026-12-23T10:46:00+08:00',payload:{...laterFirst.payload,text:'第二版异文：仍未装船但箱态细节已更正'}}
 requireStale(inspect(appendReceipt(appendReceipt(confirmed04(),laterFirst),laterSecond)))

 let preVersionFlow=seed()
 const preVersion=authoritativeReply('H01-PRE-DIVERGENT','10:00','签认前第一版：仍未装船')
 for(const r of [
  receipt('PICKED','P1','09:00',{text:'已提空箱。'},{source:'车队'}),
  reply('H01-NEG','船公司','H01',false),
  reply('H02-POS','码头','H02',true),
  preVersion
 ])preVersionFlow=appendReceipt(preVersionFlow,r)
 const preConfirmed=confirmRoute(preVersionFlow,{id:'MANUAL-04-PRE-DIVERGENT-BASE',at:'2026-12-23T10:30:00+08:00',actor:'客服甲',answers:[false,true],note:'船司明确未装，码头明确已进场',evidenceIds:manualEvidenceIds(preVersionFlow.receipts)})
 assert.equal(preConfirmed.error,'')
 const postCorrection={...structuredClone(preVersion),occurredAt:'2026-12-23T10:45:00+08:00',receivedAt:'2026-12-23T10:45:00+08:00',payload:{...preVersion.payload,text:'签认后异文更正：仍未装船但细节更正'}}
 requireStale(inspect(appendReceipt(preConfirmed.flow,postCorrection)))

 const identicalFirst=authoritativeReply('H01-POST-SAME','2026-12-23T10:45','重送：仍未装船')
 const identicalRetry={...structuredClone(identicalFirst),receivedAt:'2026-12-23T10:46:00+08:00'}
 const identical=inspect(appendReceipt(appendReceipt(confirmed04(),identicalFirst),identicalRetry))
 assert.equal(identical.projection.manualStatus.stale,false)
 assert.equal(identical.projection.manualStatus.reviewRequired,false)
 assert.equal(identical.projection.manualStatus.current,true)
 assert.equal(identical.projection.replay.conflicts.length,0)
 assert.equal(identical.decision.allowed,true)

 const freshReply=reply('H01-NEG-REVIEW','船公司','H01',false,'2026-12-23T15:35')
 let recovered=appendReceipt(sameTime.flow,freshReply)
 const reconfirmed=confirmRoute(recovered,{id:'MANUAL-04-AFTER-DIVERGENT',at:'2026-12-23T15:50:00+08:00',actor:'客服甲',answers:[false,true],note:'重审同号异文后，船司最新独立回复仍确认未装，码头进场不变',evidenceIds:[key(freshReply),manualEvidenceIds(recovered.receipts)[1]]})
 assert.equal(reconfirmed.error,'')
 const current=projectFlow(reconfirmed.flow,'2026-12-23T15:59:00+08:00')
 assert.equal(current.manual?.id,'MANUAL-04-AFTER-DIVERGENT')
 assert.equal(current.manualStatus.state,'current')
 assert.equal(reviewExecutionForFlow(reconfirmed.flow,makeExecutionRequest()).decision.allowed,true)
})
