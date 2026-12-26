import {readFileSync} from 'node:fs'
import {replay} from '../src/events.ts'
import {reviewRoute} from '../src/confirmation.ts'

const seed=JSON.parse(readFileSync('fixtures/replay-seed.json','utf8'))
const cutoff=seed.events[2].receivedAt
const manualEvidenceEvents=[
 {
  caseId:'BK-2418',source:'船公司',eventId:'H01-NEG',kind:'REPLY',
  occurredAt:'2026-12-23T09:50:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
  billId:'H1',boxId:'BOX1',payload:{actual:true,question:'H01',answer:false}
 },
 {
  caseId:'BK-2418',source:'码头',eventId:'H02-POS',kind:'REPLY',
  occurredAt:'2026-12-23T09:55:00+08:00',receivedAt:'2026-12-23T10:00:00+08:00',
  billId:'H1',boxId:'BOX1',payload:{actual:true,question:'H02',answer:true}
 }
]
const events=[...seed.events,...manualEvidenceEvents]
const view=replay(events,cutoff,{caseId:'BK-2418',boxId:'BOX1'})
const manualDecision=reviewRoute(view.stage,[false,true],'船司确认未装，码头确认重箱已进场')
const evidenceKey=event=>JSON.stringify([event.caseId,event.source,event.eventId])
const manualEvidenceIds=['H01-NEG','H02-POS'].map(eventId=>{
 const event=view.records.find(row=>row.eventId===eventId)
 if(!event)throw Error('missing fixture evidence '+eventId)
 return evidenceKey(event)
})

export function verified(evidenceId){
 return {state:'verified',evidenceId}
}

export function permitEvidence(evidenceId,permit,text,result='verified',at='2026-12-23T14:00:00+08:00'){
 const source={declaration:'报关行',inspection:'海关查验',release:'海关放行',yard:'码头'}[permit]
 return {evidenceId,type:'permit',permit,result,source,at,caseId:'BK-2418',boxId:'BOX1',text}
}

export function fullAuthorization(billId){
 return {
  billId,
  affected:true,
  authorization:{
   proposalVersion:1,
   operation:'MOVE_BOX',
   scope:['CUSTOMS_CANCEL','MOVE_BOX'],
   amount:1200,
   currency:'CNY',
   payer:'CONSIGNEE',
   deliveryDate:'2027-01-19',
   status:'full',
   agreed:['schedule','cost','scope'],
   replyDeadline:null,
   source:{
    evidenceId:'REPLY-'+billId+'-V1',
    text:billId+' 客户同意按 V1 改船并承担 1200 元移箱及退关费用',
    at:'2026-12-23T15:00:00+08:00'
   }
  }
 }
}

export function makeExecutionSnapshot(){
 return {
  caseId:'BK-2418',
  boxId:'BOX1',
  asOf:'2026-12-23T18:00:00+08:00',
  replay:{
   stage:view.stage,
   revision:view.revision,
   evidenceIds:[...view.evidenceIds],
   records:structuredClone(view.records)
  },
  manual:{
   candidate:view.stage,
   result:manualDecision.result,
   path:[...manualDecision.path],
   evidenceIds:[...manualEvidenceIds],
   actor:'客服甲',
   confirmedAt:'2026-12-23T14:30:00+08:00'
  },
  proposal:{
   version:1,
   operation:'MOVE_BOX',
   scope:['CUSTOMS_CANCEL','MOVE_BOX'],
   amount:1200,
   currency:'CNY',
   payer:'CONSIGNEE',
   budget:1300,
   deliveryDate:'2027-01-19',
   requiredBy:'2027-01-20',
   quote:{state:'confirmed',amount:1200,currency:'CNY',evidenceId:'QUOTE-V1'},
   space:{state:'confirmed',evidenceId:'SPACE-B17-V1'},
   permits:{
    declaration:verified('CUSTOMS-DECLARED-1'),
    inspection:verified('INSPECTION-CLEARED-1'),
    release:verified('CUSTOMS-RELEASED-1'),
    yard:verified('YARD-MOVE-PERMIT-1')
   }
  },
  bills:[fullAuthorization('H1'),fullAuthorization('H2')],
  executions:[],
  evidenceStore:[
   permitEvidence('CUSTOMS-DECLARED-1','declaration','报关申报确认'),
   permitEvidence('INSPECTION-CLEARED-1','inspection','查验解除确认'),
   permitEvidence('CUSTOMS-RELEASED-1','release','海关放行确认'),
   permitEvidence('YARD-MOVE-PERMIT-1','yard','场站移箱许可确认')
  ]
 }
}

export function makeExecutionRequest(){
 return {
  key:'REQ-MOVE-001',
  type:'execute',
  shared:true,
  operation:'MOVE_BOX',
  scope:['CUSTOMS_CANCEL','MOVE_BOX'],
  billIds:['H1','H2'],
  submittedAt:'2026-12-23T15:59:00+08:00',
  proposalVersion:1
 }
}

export function makePreparationRequest(){
 return {
  ...makeExecutionRequest(),
  key:'REQ-QUOTE-001',
  type:'prepare',
  shared:false,
  operation:'QUOTE_INQUIRY',
  scope:['QUOTE'],
  billIds:['H2']
 }
}

export function executionReceipt(request,key='OP-0001'){
 return {
  type:'receipt',
  operationId:key,
  requestKey:request.key,
  receiptId:'EX-'+key,
  at:'2026-12-23T16:20:00+08:00',
  evidenceId:'EXECUTION-RECEIPT-'+key,
  planVersion:request.proposalVersion??1,
  request:{operation:request.operation,scope:[...request.scope],billIds:[...request.billIds]}
 }
}
