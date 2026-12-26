import {createFlow,appendReceipt,confirmRoute,projectFlow} from '../../../../src/flow.ts'
import {makeExecutionSnapshot} from '../../../../test/execution-fixture.mjs'

const key=r=>JSON.stringify([r.caseId,r.source,r.eventId])
const t=time=>`2026-12-23T${time}:00+08:00`
function receipt(kind,eventId,occurredAt,receivedAt,payload={},overrides={}){
 return {caseId:'BK-2418',source:overrides.source??'船公司',eventId,kind,occurredAt,receivedAt,billId:'H1',boxId:Object.hasOwn(overrides,'boxId')?overrides.boxId:'BOX1',payload:{actual:true,...payload}}
}
function reply(eventId,source,question,answer,time=t('10:00')){
 return receipt('REPLY',eventId,time,time,{question,answer},{source})
}
function seed(){
 const snapshot=makeExecutionSnapshot()
 return createFlow({caseId:'BK-2418',boxId:'BOX1',proposal:structuredClone(snapshot.proposal),bills:snapshot.bills.map(bill=>({billId:bill.billId,affected:bill.affected,authorization:null})),evidenceStore:structuredClone(snapshot.evidenceStore)})
}
function appendAll(flow,rows){for(const row of rows)flow=appendReceipt(flow,row);return flow}
function base04({includePicked=true,includeGated=false}={}){
 return appendAll(seed(),[
  ...(includePicked?[receipt('PICKED','P1',t('09:00'),t('09:00'),{text:'已提空箱'},{source:'车队'})]:[]),
  ...(includeGated?[receipt('GATED','G1',t('09:40'),t('09:40'),{text:'重箱已进场'},{source:'码头'})]:[]),
  reply('H01N','船公司','H01',false),
  reply('H02T','码头','H02',true)
 ])
}
function ids(flow,names){return names.map(name=>key(flow.receipts.find(r=>r.eventId===name)))}
function confirm04(flow,at=t('10:30')){
 const result=confirmRoute(flow,{id:'MANUAL-04-'+Math.random().toString(36).slice(2),at,actor:'r3-matrix',answers:[false,true],note:'船司明确未装，码头明确已进场',evidenceIds:ids(flow,['H01N','H02T'])})
 if(result.error)throw Error(result.error)
 return result.flow
}
function state(flow,asOf=t('11:00')){
 const p=projectFlow(flow,asOf)
 return {stale:p.manualStatus.stale,reviewRequired:p.manualStatus.reviewRequired,current:p.manualStatus.current,stage:p.stage,replayStage:p.replay.stage}
}
const rows=[]
function row(name,expectedStale,fn){
 try{
  const actual=fn()
  rows.push({name,expectedStale,actual,pass:actual.stale===expectedStale&&actual.reviewRequired===expectedStale&&actual.current===!expectedStale})
 }catch(error){rows.push({name,expectedStale,pass:false,error:String(error?.message??error)})}
}
row('迟到首条同阶段支持实际证据（occurredAt 早于签认）',false,()=>{
 let flow=confirm04(base04())
 flow=appendReceipt(flow,receipt('GATED','G-LATE-SUPPORT',t('09:30'),t('10:45'),{text:'迟到补入既有历史'},{source:'码头'}))
 return state(flow)
})
row('迟到第二份同阶段支持实际证据',false,()=>{
 let flow=confirm04(base04({includeGated:true}))
 flow=appendReceipt(flow,receipt('GATED','G-LATE-SECOND',t('09:35'),t('10:45'),{text:'第二份同阶段支持证据'},{source:'码头'}))
 return state(flow)
})
row('同号同文重复重送',false,()=>{
 let flow=confirm04(base04({includeGated:true}))
 const original=flow.receipts.find(r=>r.eventId==='G1')
 flow=appendReceipt(flow,{...structuredClone(original),receivedAt:t('10:45')})
 return state(flow)
})
row('等时支持证据参与签认',false,()=>{
 const evidence=receipt('LOADED','L-EQUAL',t('10:30'),t('10:30'),{text:'等时装船回执'})
 const flow0=appendReceipt(seed(),evidence)
 const result=confirmRoute(flow0,{id:'MANUAL-05-EQUAL',at:t('10:30'),actor:'r3-matrix',answers:[true],note:'等时支持证据已核对',evidenceIds:[key(evidence)]})
 if(result.error)throw Error(result.error)
 return state(result.flow,t('10:30'))
})
row('迟到的同答案权威回复',false,()=>{
 let flow=confirm04(base04({includeGated:true}))
 flow=appendReceipt(flow,reply('H01-SUPPORT-LATE','船公司','H01',false,t('10:45')))
 return state(flow)
})
row('无关接驳业务证据',false,()=>{
 let flow=confirm04(base04({includeGated:true}))
 flow=appendReceipt(flow,receipt('CONNECT','C-IRRELEVANT',t('10:50'),t('10:50'),{onTime:true,text:'无关接驳回执'}))
 return state(flow)
})
row('签认后改变阶段的 LOADED 实际证据',true,()=>{
 let flow=confirm04(base04({includeGated:true}))
 flow=appendReceipt(flow,receipt('LOADED','LATE-LOADED',t('12:30'),t('12:40'),{text:'确认后补到正式装船回执'}))
 return state(flow,t('12:50'))
})
row('同阶段但签认后新发生而非历史补证',true,()=>{
 let flow=confirm04(base04())
 flow=appendReceipt(flow,receipt('GATED','G-NEW-OCCURRENCE',t('10:40'),t('10:45'),{text:'签认后新发生的进场事实'},{source:'码头'}))
 return state(flow)
})
row('同号异文更正',true,()=>{
 let flow=confirm04(base04({includeGated:true}))
 const original=flow.receipts.find(r=>r.eventId==='G1')
 flow=appendReceipt(flow,{...structuredClone(original),receivedAt:t('10:45'),payload:{actual:true,text:'更正：该箱并未进场'}})
 return state(flow)
})
row('迟到的权威相反回复',true,()=>{
 let flow=confirm04(base04({includeGated:true}))
 flow=appendReceipt(flow,reply('H01-OPPOSE-LATE','船公司','H01',true,t('10:45')))
 return state(flow)
})
row('等时权威相反结论',true,()=>{
 const prior=receipt('LOADED','L-PRIOR',t('10:00'),t('10:00'),{text:'此前装船回执'})
 let flow=appendReceipt(seed(),prior)
 flow=appendReceipt(flow,reply('H01-OPPOSE','船公司','H01',false,t('10:30')))
 const result=confirmRoute(flow,{id:'MANUAL-05-OPPOSE',at:t('10:30'),actor:'r3-matrix',answers:[true],note:'核对装船回执',evidenceIds:[key(prior)]})
 if(result.error)throw Error(result.error)
 return state(result.flow,t('10:30'))
})
row('改变投影的非支持 BOOKED 补证',true,()=>{
 let flow=confirm04(base04({includePicked:false}))
 flow=appendReceipt(flow,receipt('BOOKED','B-LATE',t('08:00'),t('10:45'),{text:'迟到补入订舱事实'},{source:'订舱部',boxId:null}))
 return state(flow)
})
row('05 签认后改变投影的 DELIVERED 实际证据',true,()=>{
 const loaded=receipt('LOADED','L1',t('10:00'),t('10:00'),{text:'已装船'})
 let flow=appendReceipt(seed(),loaded)
 const result=confirmRoute(flow,{id:'MANUAL-05-DELIVERY',at:t('10:30'),actor:'r3-matrix',answers:[true],note:'装船事实已核对',evidenceIds:[key(loaded)]})
 if(result.error)throw Error(result.error)
 flow=appendReceipt(result.flow,receipt('DELIVERED','D-LATE',t('12:00'),t('12:05'),{text:'签收前送达回执'},{source:'车队'}))
 return state(flow,t('12:10'))
})
const passed=rows.filter(x=>x.pass).length
console.log(JSON.stringify({total:rows.length,passed,failed:rows.length-passed,rows},null,2))
process.exitCode=rows.length===passed?0:1
