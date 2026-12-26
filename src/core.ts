// Page 04 fixture. Amounts are whole CNY, dates refer to January 2027.
import {route as manualRoute} from './confirmation.ts'
import {replay as replayEvents} from './events.ts'
type Choice = 0 | 1
type Input = {
  v:number; plan:Choice; fee:number; limit:number; due:number
  hold:number; space:number; unknown:number; lost?:Choice|null; done:boolean
  auth:null|{v:number; plan:Choice; amount:number|null; full:boolean}
}

export type Verification={state:'verified'|'pending'|'missing'|'failed';evidenceId:string|null}
export type ReplayEvidenceRecord={
 caseId:string;source:string;eventId:string;kind:string;occurredAt:string;receivedAt:string
 boxId?:string|null;billId?:string;payload:Record<string,unknown>
}
export type PermitEvidence={
 evidenceId:string;type:'permit';permit:'declaration'|'inspection'|'release'|'yard';result:'verified'|'failed'
 source:string;at:string;caseId:string;boxId:string|null;text:string
}
export type ExecutionManual={
 candidate:string;result:string|null;path:(boolean|null)[];evidenceIds:string[];actor:string;confirmedAt:string
}
export type ExecutionProposal={
 version:number;operation:string;scope:string[];amount:number|null;currency:string;payer:string;budget:number|null
 deliveryDate:string;requiredBy:string
 quote:{state:'confirmed'|'pending'|'unknown'|'expired';amount:number|null;currency:string|null;evidenceId:string|null}
 space:{state:'confirmed'|'waitlist'|'pending'|'unknown'|'expired';evidenceId:string|null}
 permits:{declaration:Verification;inspection:Verification;release:Verification;yard:Verification}
}
export type BillAuthorization={
 proposalVersion:number;operation:string;scope:string[];amount:number|null;currency:string|null;payer:string|null;deliveryDate:string|null
 status:'full'|'partial'|'refused'|'ambiguous'|'pending'|'expired';agreed:string[];replyDeadline:string|null
 source:null|{evidenceId:string;text:string;at:string}
}
export type ExecutionRequestPayload={operation:string;scope:string[];billIds:string[]}
export type ExecutionEvent=
 {type:'receipt';operationId:string;requestKey:string;receiptId:string;at:string;evidenceId:string;planVersion:number;request?:ExecutionRequestPayload}|
 {type:'correction';operationId:string;corrects:string;receiptId:string;at:string;evidenceId:string;note:string;planVersion:number}|
 {type:'restoration';operationId:string;restores:string;receiptId:string;at:string;evidenceId:string;note:string;planVersion:number}
export type ExecutionSnapshot={
 caseId:string;boxId:string|null;asOf:string
 replay:{stage:string;revision:number;evidenceIds:string[];records:ReplayEvidenceRecord[]}
 manual:ExecutionManual|null;proposal:ExecutionProposal
 bills:{billId:string;affected:boolean;authorization:BillAuthorization|null}[]
 executions:ExecutionEvent[];evidenceStore:PermitEvidence[]
}
export type ExecutionRequest={
 key:string;type:'execute'|'prepare';shared:boolean;operation:string;scope:string[];billIds:string[];submittedAt:string;proposalVersion:number|null
}
export type ExecutionDecision={
 allowed:boolean;reasons:string[];missingEvidence:string[];operationId:string|null;duplicate:boolean
 checks:{manual:string;version:string;quote:string;space:string;permits:Record<string,string>;authorization:string}
}
export {route} from './confirmation.ts'
export function evaluate(x:Input,i:Choice) {
  const day=i?18:21
  const cost=i && (x.unknown!==0 || !Number.isSafeInteger(x.fee) || x.fee<0) ? null : i?x.fee:350
  const blocks:string[]=[]
  if(x.hold!==0) blocks.push('查验未解除或待核')
  if(x.lost===i || (i && x.space!==0)) blocks.push('候补舱位')

  if(cost===null) blocks.push('费用待核')
  if(!Number.isSafeInteger(x.limit)||x.limit<0) blocks.push('预算待核')
  else if(cost!==null && cost>x.limit) blocks.push('超预算 ¥'+(cost-x.limit))
  if(!Number.isSafeInteger(x.due)||x.due<1||x.due>31) blocks.push('交期待核')
  else if(day>x.due) blocks.push('晚 '+(day-x.due)+' 天')
  return {name:i?'改订 · B17':'留场 · A09',day,cost,blocks}
}
export function canExecute(x:Input) {
  if(x.done!==false || ![0,1].includes(x.plan) || !Number.isSafeInteger(x.v)) return false
  const p=evaluate(x,x.plan), a=x.auth
  return p.blocks.length===0 && !!a && a.full===true && a.v===x.v &&
    a.plan===x.plan && p.cost!==null && a.amount===p.cost
}

function bad(label:string):never{throw Error('BAD_INPUT: '+label)}
function isObject(x:unknown){return !!x&&typeof x==='object'&&!Array.isArray(x)}
function requireObject(x:unknown,label:string,keys:string[]){
 if(!isObject(x))bad(label)
 const want=[...keys].sort().join(' '),got=Object.keys(x as Record<string,unknown>).sort().join(' ')
 if(got!==want)bad(label+' 字段')
 return x as Record<string,unknown>
}
function text(x:unknown,label:string,allowNull=false){
 if(allowNull&&x===null)return null
 if(typeof x!=='string'||!x.trim())bad(label)
 return x
}
function integer(x:unknown,label:string,allowNull=false){
 if(allowNull&&x===null)return null
 if(!Number.isSafeInteger(x)||(x as number)<0)bad(label)
 return x as number
}
function bool(x:unknown,label:string){
 if(typeof x!=='boolean')bad(label)
 return x
}
function list(x:unknown,label:string,item=(v:unknown)=>typeof v==='string'&&!!v){
 if(!Array.isArray(x)||!x.every(item))bad(label)
 return x
}
function dateTime(x:unknown,label:string,allowNull=false){
 if(allowNull&&x===null)return null
 if(typeof x!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(x)||!Number.isFinite(Date.parse(x)))bad(label)
 return x
}
function day(x:unknown,label:string,allowNull=false){
 if(allowNull&&x===null)return null
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x+'T00:00:00Z')))bad(label)
 return x
}
function uniqueStrings(x:unknown,label:string){
 const rows=list(x,label) as string[]
 if(new Set(rows).size!==rows.length)bad(label+' 重复')
 return rows
}
function sameScope(a:string[],b:string[]){return [...a].sort().join('\n')===[...b].sort().join('\n')}
function sameRequestPayload(payload:any,request:any){
 return payload&&payload.operation===request.operation&&sameScope(payload.scope,request.scope)&&sameScope(payload.billIds,request.billIds)
}
function afterSnapshot(at:string,asOf:string){return Date.parse(at)>Date.parse(asOf)}

const permitKeys=['declaration','inspection','release','yard']
const permitLabels:Record<string,[string,string]>={
 declaration:['申报','报关申报确认'],
 inspection:['查验','查验解除证据'],
 release:['放行','海关放行证据'],
 yard:['场站许可','场站移箱许可证据']
}
const verificationStates=new Set(['verified','pending','missing','failed'])
function validateVerification(x:unknown,label:string){
 const row=requireObject(x,label,['state','evidenceId'])
 text(row.state,label+' 状态')
 if(!verificationStates.has(row.state as string))bad(label+' 状态')
 text(row.evidenceId,label+' 证据',true)
 return row
}
function validateReplayRecord(x:unknown,label:string){
 if(!isObject(x))bad(label)
 const row=x as Record<string,unknown>
 const allowed=new Set(['caseId','source','eventId','kind','occurredAt','receivedAt','boxId','billId','payload'])
 for(const key of Object.keys(row))if(!allowed.has(key))bad(label+' 字段')
 for(const key of ['caseId','source','eventId','kind','occurredAt','receivedAt','payload'])if(!Object.hasOwn(row,key))bad(label+' 字段')
 text(row.caseId,label+' 案件')
 text(row.source,label+' 来源')
 text(row.eventId,label+' 事件')
 text(row.kind,label+' 类型')
 dateTime(row.occurredAt,label+' 发生时间')
 dateTime(row.receivedAt,label+' 接收时间')
 if(Date.parse(row.occurredAt as string)>Date.parse(row.receivedAt as string))bad(label+' 时间')
 if(Object.hasOwn(row,'boxId'))text(row.boxId,label+' 箱号',true)
 if(Object.hasOwn(row,'billId'))text(row.billId,label+' 票号')
 if(!isObject(row.payload))bad(label+' 载荷')
 return row
}
function validatePermitEvidence(x:unknown,label:string){
 const row=requireObject(x,label,['evidenceId','type','permit','result','source','at','caseId','boxId','text'])
 text(row.evidenceId,label+' 证据')
 if(row.type!=='permit')bad(label+' 类型')
 if(!permitKeys.includes(row.permit as string))bad(label+' 许可项')
 if(!['verified','failed'].includes(row.result as string))bad(label+' 结论')
 text(row.source,label+' 来源')
 dateTime(row.at,label+' 时间')
 text(row.caseId,label+' 案件')
 text(row.boxId,label+' 箱号',true)
 text(row.text,label+' 原文')
 return row
}
function validateSource(x:unknown,label:string){
 if(x===null)return null
 const row=requireObject(x,label,['evidenceId','text','at'])
 text(row.evidenceId,label+' 证据')
 text(row.text,label+' 原文')
 dateTime(row.at,label+' 时间')
 return row
}
function validateAuthorization(x:unknown,label:string){
 if(x===null)return null
 const row=requireObject(x,label,['proposalVersion','operation','scope','amount','currency','payer','deliveryDate','status','agreed','replyDeadline','source'])
 integer(row.proposalVersion,label+' 方案版本')
 if((row.proposalVersion as number)<1)bad(label+' 方案版本')
 text(row.operation,label+' 操作')
 uniqueStrings(row.scope,label+' 范围')
 integer(row.amount,label+' 金额',true)
 text(row.currency,label+' 币种',true)
 text(row.payer,label+' 承担方',true)
 day(row.deliveryDate,label+' 交期',true)
 text(row.status,label+' 状态')
 if(!['full','partial','refused','ambiguous','pending','expired'].includes(row.status as string))bad(label+' 状态')
 uniqueStrings(row.agreed,label+' 同意项')
 dateTime(row.replyDeadline,label+' 回复期限',true)
 validateSource(row.source,label+' 来源')
 return row
}
function validateExecutionEvent(x:unknown,label:string){
 const type=isObject(x)?(x as Record<string,unknown>).type:null
 const keys=type==='receipt'
  ?['type','operationId','requestKey','receiptId','at','evidenceId','planVersion']
  :type==='correction'
  ?['type','operationId','corrects','receiptId','at','evidenceId','note','planVersion']
  :type==='restoration'
  ?['type','operationId','restores','receiptId','at','evidenceId','note','planVersion']
  :null
 if(!keys)bad(label+' 类型')
 if(type==='receipt'&&isObject(x)&&Object.hasOwn(x,'request'))keys.push('request')
 const row=requireObject(x,label,keys)
 text(row.type,label+' 类型')
 text(row.operationId,label+' 操作号')
 text(row.receiptId,label+' 回执号')
 dateTime(row.at,label+' 时间')
 text(row.evidenceId,label+' 证据')
 integer(row.planVersion,label+' 方案版本')
 if(row.type==='receipt'){
  text(row.requestKey,label+' 幂等键')
  if(Object.hasOwn(row,'request')){
   const payload=requireObject(row.request,label+' 请求',['operation','scope','billIds'])
   text(payload.operation,label+' 请求操作')
   uniqueStrings(payload.scope,label+' 请求范围')
   uniqueStrings(payload.billIds,label+' 请求票号')
  }
 }else if(row.type==='correction'){
  text(row.corrects,label+' 更正对象')
  text(row.note,label+' 更正说明')
 }else if(row.type==='restoration'){
  text(row.restores,label+' 恢复对象')
  text(row.note,label+' 恢复说明')
 }else bad(label+' 类型')
 return row
}
function validateSnapshot(snapshot:unknown){
 const s=requireObject(snapshot,'snapshot',['caseId','boxId','asOf','replay','manual','proposal','bills','executions','evidenceStore'])
 text(s.caseId,'snapshot.caseId')
 text(s.boxId,'snapshot.boxId',true)
 dateTime(s.asOf,'snapshot.asOf')
 const replay=requireObject(s.replay,'snapshot.replay',['stage','revision','evidenceIds','records'])
 text(replay.stage,'snapshot.replay.stage')
 integer(replay.revision,'snapshot.replay.revision')
 list(replay.evidenceIds,'snapshot.replay.evidenceIds')
 list(replay.records,'snapshot.replay.records',isObject)
 const recordCounts=new Map<string,number>()
 for(const [i,item] of (replay.records as unknown[]).entries()){
  const record=validateReplayRecord(item,'snapshot.replay.records['+i+']')
  if(record.caseId!==s.caseId)bad('snapshot.replay.records['+i+'] 案件')
  if(s.boxId&&record.boxId&&record.boxId!==s.boxId)bad('snapshot.replay.records['+i+'] 箱号')
  const key=JSON.stringify([record.caseId,record.source,record.eventId])
  recordCounts.set(key,(recordCounts.get(key)??0)+1)
 }
 for(const id of replay.evidenceIds as string[])recordCounts.set(id,(recordCounts.get(id)??0)-1)
 if([...recordCounts.values()].some(count=>count!==0))bad('snapshot.replay.evidenceIds 与 records 不一致')
 if(s.manual!==null){
  const manual=requireObject(s.manual,'snapshot.manual',['candidate','result','path','evidenceIds','actor','confirmedAt'])
  text(manual.candidate,'snapshot.manual.candidate')
  text(manual.result,'snapshot.manual.result',true)
  list(manual.path,'snapshot.manual.path',x=>typeof x==='boolean'||x===null)
  list(manual.evidenceIds,'snapshot.manual.evidenceIds')
  text(manual.actor,'snapshot.manual.actor')
  dateTime(manual.confirmedAt,'snapshot.manual.confirmedAt')
 }
 const proposal=requireObject(s.proposal,'snapshot.proposal',['version','operation','scope','amount','currency','payer','budget','deliveryDate','requiredBy','quote','space','permits'])
 integer(proposal.version,'snapshot.proposal.version')
 if((proposal.version as number)<1)bad('snapshot.proposal.version')
 text(proposal.operation,'snapshot.proposal.operation')
 uniqueStrings(proposal.scope,'snapshot.proposal.scope')
 integer(proposal.amount,'snapshot.proposal.amount',true)
 text(proposal.currency,'snapshot.proposal.currency')
 text(proposal.payer,'snapshot.proposal.payer')
 integer(proposal.budget,'snapshot.proposal.budget',true)
 day(proposal.deliveryDate,'snapshot.proposal.deliveryDate')
 day(proposal.requiredBy,'snapshot.proposal.requiredBy')
 const quote=requireObject(proposal.quote,'snapshot.proposal.quote',['state','amount','currency','evidenceId'])
 text(quote.state,'snapshot.proposal.quote.state')
 if(!['confirmed','pending','unknown','expired'].includes(quote.state as string))bad('snapshot.proposal.quote.state')
 integer(quote.amount,'snapshot.proposal.quote.amount',true)
 text(quote.currency,'snapshot.proposal.quote.currency',true)
 text(quote.evidenceId,'snapshot.proposal.quote.evidenceId',true)
 const space=requireObject(proposal.space,'snapshot.proposal.space',['state','evidenceId'])
 text(space.state,'snapshot.proposal.space.state')
 if(!['confirmed','waitlist','pending','unknown','expired'].includes(space.state as string))bad('snapshot.proposal.space.state')
 text(space.evidenceId,'snapshot.proposal.space.evidenceId',true)
 const permits=requireObject(proposal.permits,'snapshot.proposal.permits',permitKeys)
 for(const key of permitKeys)validateVerification(permits[key],'snapshot.proposal.permits.'+key)
 list(s.evidenceStore,'snapshot.evidenceStore',isObject)
 const evidenceStoreIds=new Set()
 for(const [i,item] of (s.evidenceStore as unknown[]).entries()){
  const evidence=validatePermitEvidence(item,'snapshot.evidenceStore['+i+']')
  if(evidenceStoreIds.has(evidence.evidenceId))bad('snapshot.evidenceStore 重复证据')
  evidenceStoreIds.add(evidence.evidenceId)
  if(evidence.caseId!==s.caseId)bad('snapshot.evidenceStore['+i+'] 案件')
  if(s.boxId&&evidence.boxId&&evidence.boxId!==s.boxId)bad('snapshot.evidenceStore['+i+'] 箱号')
 }
 list(s.bills,'snapshot.bills',isObject)
 const billIds=new Set()
 for(const [i,item] of (s.bills as unknown[]).entries()){
  const bill=requireObject(item,'snapshot.bills['+i+']',['billId','affected','authorization'])
  text(bill.billId,'snapshot.bills['+i+'].billId')
  if(billIds.has(bill.billId))bad('snapshot.bills 重复票号')
  billIds.add(bill.billId)
  bool(bill.affected,'snapshot.bills['+i+'].affected')
  validateAuthorization(bill.authorization,'snapshot.bills['+i+'].authorization')
 }
 list(s.executions,'snapshot.executions',isObject)
 const operationIds=new Set(),receiptKeys=new Set(),receipts=new Map()
 for(const [i,item] of (s.executions as unknown[]).entries()){
  const event=validateExecutionEvent(item,'snapshot.executions['+i+']')
  if(operationIds.has(event.operationId))bad('snapshot.executions 重复操作号')
  operationIds.add(event.operationId)
  if(event.type==='receipt'){
   if(receiptKeys.has(event.requestKey as string))bad('snapshot.executions 重复幂等键')
   receiptKeys.add(event.requestKey as string)
   receipts.set(event.operationId,event)
  }else if(event.type==='correction'){
   const target=receipts.get(event.corrects)
   if(!target)bad('snapshot.executions 更正对象')
   if(target.planVersion!==event.planVersion)bad('snapshot.executions 更正方案版本')
  }else if(event.type==='restoration'){
   const target=receipts.get(event.restores)
   if(!target)bad('snapshot.executions 恢复对象')
   if(target.planVersion!==event.planVersion)bad('snapshot.executions 恢复方案版本')
  }
 }
 return s
}
function validateRequest(request:unknown){
 const r=requireObject(request,'request',['key','type','shared','operation','scope','billIds','submittedAt','proposalVersion'])
 text(r.key,'request.key')
 text(r.type,'request.type')
 if(!['execute','prepare'].includes(r.type as string))bad('request.type')
 bool(r.shared,'request.shared')
 text(r.operation,'request.operation')
 uniqueStrings(r.scope,'request.scope')
 uniqueStrings(r.billIds,'request.billIds')
 dateTime(r.submittedAt,'request.submittedAt')
 integer(r.proposalVersion,'request.proposalVersion',true)
 return r
}
function blankChecks(state='fail'){
 return {manual:state,version:state,quote:state,space:state,permits:{declaration:state,inspection:state,release:state,yard:state},authorization:state}
}
function collect(){
 const reasons:string[]=[],missingEvidence:string[]=[]
 return {
  reasons,missingEvidence,
  reason(x:string){if(!reasons.includes(x))reasons.push(x)},
  missing(x:string){if(!missingEvidence.includes(x))missingEvidence.push(x)}
 }
}
const prepareOperationScopes:Record<string,string[]>={
 QUOTE_INQUIRY:['QUOTE']
}
const legalManualPaths:[string,boolean[]][]=[
 ['05',[true]],
 ['04',[false,true]],
 ['03',[false,false,true]],
 ['02',[false,false,false]]
]
function sameAnswerPath(path:unknown,answers:boolean[]){
 return Array.isArray(path)&&path.length===answers.length&&answers.every((answer,i)=>path[i]===answer)
}
function replayEvidenceKey(record:any){
 return JSON.stringify([record.caseId,record.source,record.eventId])
}
const manualSourceAliases=[
 new Set(['船公司','船司','carrier','shipping company','shipping line','ocean carrier']),
 new Set(['码头','场站','terminal','container terminal','port terminal','terminal operator','yard','container yard']),
 new Set(['车队','堆场','trucking company','trucker','haulier','haulage company','depot','container depot'])
]
function normalizedSourceLabel(source:string){
 return source.normalize('NFKC').trim().toLowerCase().replace(/[\p{P}\p{S}]+/gu,' ').replace(/\s+/g,' ')
}
function manualSourceMatches(record:any,index:number){
 return manualSourceAliases[index].has(normalizedSourceLabel(record.source))
}
function canonicalValue(value:any):string{
 if(Array.isArray(value))return '['+value.map(canonicalValue).join(',')+']'
 if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,item])=>JSON.stringify(key)+':'+canonicalValue(item)).join(',')+'}'
 return JSON.stringify(value)
}
function replayBodyKey(record:any){
 const {receivedAt,...body}=record
 return canonicalValue(body)
}
const manualStageKinds=new Set(['BOOKED','PICKED','GATED','LOADED','DELIVERED'])
const positiveStageAnswers:Record<string,number>={PICKED:2,GATED:1,LOADED:0,DELIVERED:0}
function manualQuestionIndex(record:any){
 if(record.kind!=='REPLY'||record.payload?.actual!==true)return -1
 const match=/^H0([123])$/.exec(record.payload?.question)
 return match?Number(match[1])-1:-1
}
function manualCurrentnessRelevant(record:any,path:any[]){
 if(manualStageKinds.has(record.kind))return true
 const index=manualQuestionIndex(record)
 return index>=0&&index<path.length&&typeof path[index]==='boolean'&&manualSourceMatches(record,index)
}
function projectManualStage(records:any[],snapshot:any){
 const scope:{caseId:string;boxId?:string}={caseId:snapshot.caseId}
 if(snapshot.boxId)scope.boxId=snapshot.boxId
 return replayEvents(records.filter(record=>manualStageKinds.has(record.kind)),snapshot.asOf,scope)
}
function projectionSignature(projection:any){
 return JSON.stringify({
  stage:projection.stage,
  conflicts:projection.conflicts.map((record:any)=>replayEvidenceKey(record)).sort()
 })
}
function conflictSignature(projection:any){
 return JSON.stringify(projection.conflicts.map((record:any)=>replayEvidenceKey(record)).sort())
}
function recordContradictsManualAnswer(record:any,index:number,answer:boolean){
 if(manualQuestionIndex(record)===index&&record.payload?.answer!==answer&&manualSourceMatches(record,index))return true
 return answer===false&&record.payload?.actual===true&&positiveStageAnswers[record.kind]===index
}
function manualSupportingStageEvidence(record:any,manual:any,snapshot:any){
 if(!manualStageKinds.has(record.kind)||record.payload?.actual!==true)return false
 const confirmedMs=Date.parse(manual.confirmedAt),occurredMs=Date.parse(record.occurredAt),receivedMs=Date.parse(record.receivedAt)
 const withinSignedFact=receivedMs>confirmedMs?occurredMs<confirmedMs:occurredMs<=confirmedMs
 if(!withinSignedFact)return false
 return manual.path.some((answer:any,index:number)=>answer===true&&manualEvidenceMatches(record,index,true,{boxId:snapshot.boxId}))
}
function manualConfirmationStale(snapshot:any,manual:any){
 const visible=snapshot.replay.records.filter((record:any)=>!afterSnapshot(record.receivedAt,snapshot.asOf))
 const confirmedMs=Date.parse(manual.confirmedAt)
 const receivedMs=(record:any)=>Date.parse(record.receivedAt)
 const prior=visible.filter((record:any)=>receivedMs(record)<confirmedMs)
 const equalTime=visible.filter((record:any)=>receivedMs(record)===confirmedMs)
 const basis=visible.filter((record:any)=>!afterSnapshot(record.receivedAt,manual.confirmedAt))
 const later=visible.filter((record:any)=>afterSnapshot(record.receivedAt,manual.confirmedAt))
 if(!later.length&&!equalTime.length)return false
 const priorBodies=new Map<string,Set<string>>()
 for(const record of prior){
  if(!manualCurrentnessRelevant(record,manual.path))continue
  const key=replayEvidenceKey(record),versions=priorBodies.get(key)??new Set<string>()
  versions.add(replayBodyKey(record))
  priorBodies.set(key,versions)
 }
 const substantiveEqual=[]
 for(const record of equalTime){
  if(!manualCurrentnessRelevant(record,manual.path))continue
  const versions=priorBodies.get(replayEvidenceKey(record))
  if(versions?.has(replayBodyKey(record)))continue
  substantiveEqual.push(record)
  if(versions)return true
  if(manual.path.some((answer:any,index:number)=>typeof answer==='boolean'&&recordContradictsManualAnswer(record,index,answer)))return true
 }
 const equalStages=substantiveEqual.filter((record:any)=>manualStageKinds.has(record.kind))
 if(equalStages.length){
  try{
   const before=projectManualStage(prior.filter((record:any)=>manualStageKinds.has(record.kind)),snapshot)
   const after=projectManualStage([...prior,...substantiveEqual].filter((record:any)=>manualStageKinds.has(record.kind)),snapshot)
   if(projectionSignature(before)!==projectionSignature(after)){
    const onlySupportingBackfill=equalStages.every((record:any)=>manualSupportingStageEvidence(record,manual,snapshot))
    if(!onlySupportingBackfill||conflictSignature(before)!==conflictSignature(after))return true
   }
  }catch{
   return true
  }
 }
 const postConfirmationBodies=new Map<string,Set<string>>()
 for(const record of [...equalTime,...later]){
  if(!manualCurrentnessRelevant(record,manual.path))continue
  const key=replayEvidenceKey(record),versions=postConfirmationBodies.get(key)??new Set<string>()
  versions.add(replayBodyKey(record))
  postConfirmationBodies.set(key,versions)
 }
 for(const [key,versions] of postConfirmationBodies){
  const before=priorBodies.get(key)
  if(before){
   if([...versions].some(body=>!before.has(body)))return true
  }else if(versions.size>1)return true
 }
 if(!later.length)return false
 const basisBodies=new Map<string,Set<string>>()
 for(const record of basis){
  if(!manualCurrentnessRelevant(record,manual.path))continue
  const key=replayEvidenceKey(record),versions=basisBodies.get(key)??new Set<string>()
  versions.add(replayBodyKey(record))
  basisBodies.set(key,versions)
 }
 const substantiveLater=later.filter((record:any)=>!basisBodies.get(replayEvidenceKey(record))?.has(replayBodyKey(record)))
 const contradicted=manual.path.some((answer:any,index:number)=>{
  if(typeof answer!=='boolean')return false
  return substantiveLater.some((record:any)=>recordContradictsManualAnswer(record,index,answer))
 })
 if(contradicted)return true
 const stageLater=later.filter((record:any)=>manualStageKinds.has(record.kind))
 if(!stageLater.length)return false
 stageLater.sort((a:any,b:any)=>Date.parse(a.receivedAt)-Date.parse(b.receivedAt)||replayEvidenceKey(a).localeCompare(replayEvidenceKey(b)))
 let current=basis.filter((record:any)=>manualStageKinds.has(record.kind))
 let index=0
 try{
  while(index<stageLater.length){
   const receivedAt=stageLater[index].receivedAt,batch=[]
   while(index<stageLater.length&&stageLater[index].receivedAt===receivedAt)batch.push(stageLater[index++])
   const before=projectManualStage(current,snapshot)
   const next=[...current,...batch]
   const after=projectManualStage(next,snapshot)
   if(projectionSignature(before)!==projectionSignature(after)){
    const onlySupportingBackfill=batch.every((record:any)=>manualSupportingStageEvidence(record,manual,snapshot))
    if(!onlySupportingBackfill||conflictSignature(before)!==conflictSignature(after))return true
   }
   current=next
  }
 }catch{
  return true
 }
 return false
}
function manualEvidenceMatches(record:any,index:number,answer:boolean,snapshot:any){
 if(snapshot.boxId&&record.boxId!==snapshot.boxId)return false
 const question='H0'+(index+1),payload=record.payload
 if(!manualSourceMatches(record,index))return false
 if(record.kind==='REPLY'&&payload.actual===true&&payload.question===question&&payload.answer===answer)return true
 if(answer!==true||payload.actual!==true)return false
 return (index===0&&record.kind==='LOADED')||(index===1&&record.kind==='GATED')||(index===2&&record.kind==='PICKED')
}
export function manualEvidenceKeyForAnswer(records:any[],input:{boxId:string|null;index:number;answer:boolean}){
 const rows=records.filter(record=>manualEvidenceMatches(record,input.index,input.answer,input))
 const row=rows.findLast(record=>record.kind==='REPLY')??rows.at(-1)
 return row?replayEvidenceKey(row):''
}
export function validateManualEvidence(records:any[],input:{boxId:string|null;asOf:string;confirmedAt:string;path:any[];evidenceIds:string[]}){
 const missingEvidence:string[]=[]
 const missing=(x:string)=>{if(!missingEvidence.includes(x))missingEvidence.push(x)}
 const evidenceRecords=new Map<string,any[]>()
 for(const record of records){
  const id=replayEvidenceKey(record),rows=evidenceRecords.get(id)??[]
  rows.push(record)
  evidenceRecords.set(id,rows)
 }
 if(input.evidenceIds.length!==input.path.length)missing('与确认路径数量一致的人工分流证据')
 if(new Set(input.evidenceIds).size!==input.evidenceIds.length)missing('各确认位置相互独立的人工分流证据')
 for(let i=0;i<Math.min(input.path.length,3);i++){
  const id=input.evidenceIds[i]
  if(!id){
   missing('H0'+(i+1)+' 分流结论证据')
   continue
  }
  const rows=(evidenceRecords.get(id)??[]).filter(record=>!afterSnapshot(record.receivedAt,input.asOf)&&!afterSnapshot(record.receivedAt,input.confirmedAt))
  if(rows.length!==1)missing('H0'+(i+1)+' 分流结论有效证据')
  else if(typeof input.path[i]!=='boolean'||!manualEvidenceMatches(rows[0],i,input.path[i],input))missing('H0'+(i+1)+' 分流结论语义对应证据')
 }
 return {valid:missingEvidence.length===0,missingEvidence}
}
export function reviewManualCurrency(snapshot:any){
 const reasons:string[]=[],missingEvidence:string[]=[]
 const reason=(x:string)=>{if(!reasons.includes(x))reasons.push(x)}
 const missing=(x:string)=>{if(!missingEvidence.includes(x))missingEvidence.push(x)}
 const manual=snapshot.manual
 if(!manual){
  reason('人工分流未确认')
  missing('H01–H03 人工确认')
  return {state:'missing',current:false,stale:false,reviewRequired:false,reasons,missingEvidence}
 }
 if(afterSnapshot(manual.confirmedAt,snapshot.asOf)){
  reason('人工确认时间晚于快照时间，未来人工分流不能追溯使用')
  missing('不晚于快照时间的 H01–H03 人工确认')
  return {state:'future',current:false,stale:false,reviewRequired:false,reasons,missingEvidence}
 }
 if(manual.result==='VERIFY'){
  reason('尚未形成有效人工签认')
  missing('H01–H03 人工确认')
  return {state:'pending',current:false,stale:false,reviewRequired:false,reasons,missingEvidence}
 }
 const path=manual.path
 const legal=legalManualPaths.some(([,answers])=>sameAnswerPath(path,answers))
 const recomputed=manualRoute(path[2]??null,path[1]??null,path[0]??null)
 const evidence=validateManualEvidence(snapshot.replay.records,{boxId:snapshot.boxId,asOf:snapshot.asOf,confirmedAt:manual.confirmedAt,path,evidenceIds:manual.evidenceIds})
 if(!manual.result){
  reason('候选路径不能代替人工确认')
  missing('H01–H03 人工确认')
 }
 if(!legal){
  reason('人工分流路径不是 H01–H03 的合法确认路径')
  missing('合法的 H01–H03 人工分流路径')
 }else if(recomputed!==manual.result){
  reason('人工分流记录与结论不一致')
  missing('一致的人工分流记录')
 }
 if(!evidence.valid){
  reason('人工分流结论缺少证据')
  for(const item of evidence.missingEvidence)missing(item)
 }
 const stale=manualConfirmationStale(snapshot,manual)
 if(stale){
  reason('人工确认后收到改变箱况或分流结论的新证据，需重审受影响路径')
  missing('确认后重审的 H01–H03 人工分流签认')
 }
 const valid=!!manual.result&&legal&&recomputed===manual.result&&evidence.valid
 return {state:stale?'stale':valid?'current':'invalid',current:valid&&!stale,stale,reviewRequired:stale,reasons,missingEvidence}
}
function manualCheck(snapshot:any,out:any){
 const checks=blankChecks()
 const manual=snapshot.manual
 if(!manual){
  out.reason('人工分流未确认，不能进入 04 办理路径')
  out.missing('H01–H03 人工确认')
  return checks
 }
 if(afterSnapshot(manual.confirmedAt,snapshot.asOf)){
  out.reason('人工确认时间晚于快照时间，未来人工分流不能追溯使用')
  out.missing('不晚于快照时间的 H01–H03 人工确认')
  return checks
 }
 let pass=true
 if(!manual.result){
  pass=false
  out.reason('候选路径不能代替人工确认')
  out.missing('H01–H03 人工确认')
 }else{
  if(manual.result!=='04'){
   pass=false
   out.reason('人工分流未确认 04 路径')
   out.missing('进入 04 的人工确认')
  }
  const path=manual.path
  const legal=legalManualPaths.some(([,answers])=>sameAnswerPath(path,answers))
  if(!legal){
   pass=false
   out.reason('人工分流路径不是 H01–H03 的合法确认路径')
   out.missing('合法的 H01–H03 人工分流路径')
  }else{
   const recomputed=manualRoute(path[2]??null,path[1]??null,path[0]??null)
   if(recomputed!==manual.result){
    pass=false
    out.reason('人工分流记录与结论不一致')
    out.missing('一致的人工分流记录')
   }
  }
  const evidenceReview=validateManualEvidence(snapshot.replay.records,{boxId:snapshot.boxId,asOf:snapshot.asOf,confirmedAt:manual.confirmedAt,path,evidenceIds:manual.evidenceIds})
  if(!evidenceReview.valid){
   pass=false
   out.reason('人工分流结论缺少证据')
   for(const item of evidenceReview.missingEvidence)out.missing(item)
  }
  if(manualConfirmationStale(snapshot,manual)){
   pass=false
   out.reason('人工确认后收到改变箱况或分流结论的新证据，需重审受影响路径')
   out.missing('确认后重审的 H01–H03 人工分流签认')
  }
 }
 if(pass)checks.manual='pass'
 return checks
}
function quoteCheck(snapshot:any,out:any){
 const p=snapshot.proposal,q=p.quote
 let pass=true
 if(p.amount===null){
  pass=false;out.reason('费用待确认');out.missing('当前报价金额')
 }
 if(q.state!=='confirmed'){
  pass=false
  if(q.state==='expired')out.reason('报价版本过期')
  else out.reason('费用待确认')
  out.missing('当前报价凭证')
 }
 if(q.state==='confirmed'&&!q.evidenceId){
  pass=false;out.reason('报价缺少有效证据');out.missing('当前报价凭证')
 }
 if(q.amount===null){
  pass=false;out.reason('费用待确认');out.missing('当前报价金额')
 }
 if(p.amount!==null&&q.amount!==null&&p.amount!==q.amount){
  pass=false;out.reason('报价与方案金额不一致');out.missing('一致的当前报价')
 }
 if(q.currency===null){
  pass=false;out.reason('报价币种待确认');out.missing('当前报价币种')
 }else if(q.currency!==p.currency){
  pass=false;out.reason('报价币种与方案不一致');out.missing('同币种当前报价')
 }
 if(p.budget===null){
  pass=false;out.reason('预算待确认');out.missing('客户预算')
 }else if(p.amount!==null&&p.amount>p.budget){
  pass=false;out.reason('超预算 ¥'+(p.amount-p.budget));out.missing('客户预算调整确认')
 }
 if(Date.parse(p.deliveryDate+'T00:00:00Z')>Date.parse(p.requiredBy+'T00:00:00Z')){
  pass=false;out.reason('超出交期');out.missing('客户确认可接受交期')
 }
 return pass?'pass':'fail'
}
function spaceCheck(snapshot:any,out:any){
 const space=snapshot.proposal.space
 if(space.state==='confirmed'){
  if(space.evidenceId)return 'pass'
  out.reason('舱位缺少有效证据');out.missing('落实舱位凭证')
 }else{
  if(space.state==='waitlist')out.reason('候补舱位')
  else if(space.state==='expired')out.reason('舱位版本过期')
  else out.reason('舱位未落实')
  out.missing('落实舱位凭证')
 }
 return 'fail'
}
function permitChecks(snapshot:any,out:any){
 const result:Record<string,string>={}
 const usableEvidence=new Map<string,any>()
 for(const evidence of snapshot.evidenceStore)if(!afterSnapshot(evidence.at,snapshot.asOf))usableEvidence.set(evidence.evidenceId,evidence)
 const matching=(id:string|null,key:string,conclusion:string)=>{
  const evidence=id?usableEvidence.get(id):null
  if(!evidence||evidence.permit!==key||evidence.result!==conclusion)return null
  if(key==='yard'&&snapshot.boxId&&evidence.boxId!==snapshot.boxId)return null
  return evidence
 }
 for(const key of permitKeys){
  const row=snapshot.proposal.permits[key],[label,need]=permitLabels[key]
  if(row.state==='verified'&&matching(row.evidenceId,key,'verified')){
   result[key]='pass';continue
  }
  result[key]='fail'
  if(row.state==='verified'){
   out.reason(label+'缺少有效证据');out.missing(need)
  }else if(row.state==='failed'){
   if(!row.evidenceId){
    out.reason(label+'否定结论缺少证据');out.missing(label+'否定依据')
   }else if(!matching(row.evidenceId,key,'failed')){
    out.reason(label+'否定结论缺少有效证据');out.missing(label+'否定依据')
   }else out.reason(label+'未通过（证据 '+row.evidenceId+'）')
  }else{
   if(key==='inspection')out.reason('查验未解除')
   else out.reason(label+'未核实')
   out.missing(need)
  }
 }
 return result
}
function authorizationCheck(snapshot:any,out:any){
 const p=snapshot.proposal
 const affected=snapshot.bills.filter((bill:any)=>bill.affected)
 const targets=affected
 if(!targets.length){
  out.reason('缺少受影响分提单范围')
  out.missing('受影响分提单范围')
  return 'fail'
 }
 let pass=true
 const requiredAgreed=['schedule','cost','scope']
 for(const bill of targets){
  const id=bill.billId,a=bill.authorization
  if(!a){
   pass=false;out.reason(id+' 客户未回复');out.missing(id+' 客户授权原文');continue
  }
  if(!a.source||!a.source.evidenceId||!a.source.text||!a.source.at){
   pass=false;out.reason(id+' 授权缺少原文来源');out.missing(id+' 客户授权原文')
  }else if(afterSnapshot(a.source.at,snapshot.asOf)){
   pass=false
   out.reason(id+' 客户授权时间晚于快照时间，未来回复不能授权过去快照')
   out.missing(id+' 不晚于快照时间的当前方案版本授权原文')
  }
  if(a.status!=='full'){
   pass=false
   if(a.status==='partial'){
    if(a.agreed.includes('schedule')&&!a.agreed.includes('cost')){
     out.reason(id+' 只同意船期，费用未授权');out.missing(id+' 费用授权')
    }else{
     out.reason(id+' 仅部分同意');out.missing(id+' 完整授权')
    }
   }else if(a.status==='pending'){
    const timeout=a.replyDeadline&&Date.parse(a.replyDeadline)<=Date.parse(snapshot.asOf)
    out.reason(id+(timeout?' 客户授权超时未回复':' 客户未回复'))
    out.missing(id+' 客户授权原文')
   }else if(a.status==='refused'){
    out.reason(id+' 客户拒绝本版方案');out.missing(id+' 调整方案后的授权')
   }else if(a.status==='ambiguous'){
    out.reason(id+' 客户回复含糊');out.missing(id+' 明确授权原文')
   }else if(a.status==='expired'){
    out.reason(id+' 授权已过期');out.missing(id+' 当前方案版本授权')
   }
   continue
  }
  const missingAgreed=requiredAgreed.filter(x=>!a.agreed.includes(x))
  if(missingAgreed.length){
   pass=false;out.reason(id+' 授权项不完整');out.missing(id+' 完整授权')
  }
  if(a.amount===null){
   pass=false;out.reason(id+' 授权金额缺失');out.missing(id+' 费用授权')
  }
  const mismatches=[]
  if(a.proposalVersion!==p.version)mismatches.push('方案版本')
  if(a.operation!==p.operation)mismatches.push('操作')
  if(!sameScope(a.scope,p.scope))mismatches.push('范围')
  if(a.amount!==null&&p.amount!==null&&a.amount!==p.amount)mismatches.push('金额')
  if(a.currency!==p.currency)mismatches.push('币种')
  if(a.payer!==p.payer)mismatches.push('承担方')
  if(a.deliveryDate!==p.deliveryDate)mismatches.push('交期')
  if(mismatches.length){
   pass=false
   out.reason(id+' 授权已失效：'+mismatches.join('、')+'与当前方案不一致')
   out.missing(id+' 当前方案版本授权')
  }
 }
 return pass?'pass':'fail'
}
export function reviewExecution(snapshot:unknown,request:unknown){
 const s=validateSnapshot(snapshot),r=validateRequest(request)
 const out=collect()
 if(afterSnapshot(r.submittedAt as string,s.asOf as string)){
  out.reason('请求提交时间晚于快照时间，不能用未来信息追溯办理')
  out.missing('不晚于快照时间的请求')
 }
 const futureEvents=s.executions.filter((x:any)=>afterSnapshot(x.at,s.asOf as string))
 if(futureEvents.length){
  out.reason('办理历史包含晚于快照时间的未来事件，不能追溯使用')
  out.missing('不晚于快照时间的办理历史')
 }
 const usableExecutions=s.executions.filter((x:any)=>!afterSnapshot(x.at,s.asOf as string))
 const prior=r.type==='execute'?usableExecutions.find((x:any)=>x.type==='receipt'&&x.requestKey===r.key):null
 if(prior){
  const missingPayload=!prior.request
  const conflict=missingPayload||!sameRequestPayload(prior.request,r)
  const firstReason=missingPayload
   ?'幂等键冲突：首次操作号 '+prior.operationId+' 缺少业务请求 payload，不能安全重放'
   :conflict?'幂等键冲突：首次操作号 '+prior.operationId+' 已绑定其他业务请求':'重复提交：首次操作号 '+prior.operationId+' 已办理，未重复办理'
  return{
   allowed:false,
   reasons:[firstReason,...out.reasons],
   missingEvidence:out.missingEvidence,
   operationId:prior.operationId,
   duplicate:!conflict,
   checks:blankChecks('not-evaluated')
  }
 }
 const checks=r.type==='prepare'?blankChecks():manualCheck(s,out)
 const knownBills=new Set(s.bills.map((bill:any)=>bill.billId))
 const unknownBills=r.billIds.filter((id:string)=>!knownBills.has(id))
 if(r.type==='prepare'){
  if(unknownBills.length){
   out.reason('请求票号不在案件范围：'+unknownBills.join('、'))
   out.missing('正确受影响票号')
  }
  checks.manual='not-required'
  checks.version='not-required'
  checks.quote='not-required'
  checks.space='not-required'
  checks.authorization='not-required'
  for(const key of permitKeys)checks.permits[key]='not-required'
  const prepareScope=prepareOperationScopes[r.operation as string]
  if(!prepareScope){
   out.reason('准备动作不在安全白名单')
   out.missing('独立的询价或准备动作')
  }else{
   if(!sameScope(r.scope as string[],prepareScope)){
    out.reason('准备动作范围超出独立询价边界')
    out.missing('不覆盖执行范围的准备动作')
   }
   if((r.scope as string[]).some(scope=>s.proposal.scope.includes(scope))){
    out.reason('准备动作不能覆盖执行范围')
    out.missing('独立的询价或准备动作')
   }
  }
  if(r.operation===s.proposal.operation){
   out.reason('准备动作不能覆盖执行范围')
   out.missing('独立的询价或准备动作')
  }
  return{allowed:out.reasons.length===0&&out.missingEvidence.length===0,reasons:out.reasons,missingEvidence:out.missingEvidence,operationId:null,duplicate:false,checks}
 }
 if(unknownBills.length){
  out.reason('请求票号不在案件范围：'+unknownBills.join('、'))
  out.missing('正确受影响票号')
  out.missing('全部受影响分提单范围')
 }else if(!r.shared){
  out.reason('共同操作未声明覆盖全部受影响票')
  out.missing('全部受影响分提单范围')
 }else{
  const affectedIds=s.bills.filter((bill:any)=>bill.affected).map((bill:any)=>bill.billId)
  const affectedSet=new Set(affectedIds)
  const missingBills=affectedIds.filter((id:string)=>!r.billIds.includes(id))
  const extraBills=r.billIds.filter((id:string)=>!affectedSet.has(id))
  let scopeInvalid=false
  if(!r.billIds.length){
   scopeInvalid=true
   out.reason('共同执行请求未显式声明全部受影响分提单')
  }
  if(missingBills.length){
   scopeInvalid=true
   out.reason('共同执行请求缺少受影响分提单 '+missingBills.join('、')+' 的显式声明')
  }
  if(extraBills.length){
   scopeInvalid=true
   out.reason('共同执行请求包含非受影响分提单 '+extraBills.join('、'))
  }
  if(scopeInvalid)out.missing('全部受影响分提单范围')
  else if(r.proposalVersion===null){
   out.reason('执行请求缺少当前方案版本绑定')
   out.missing('当前方案版本请求')
  }else if(r.proposalVersion!==s.proposal.version){
   out.reason('请求版本过期')
   out.missing('当前方案版本请求')
  }else if(r.operation!==s.proposal.operation||!sameScope(r.scope,s.proposal.scope)){
   out.reason('请求操作或范围与当前方案不一致')
   out.missing('当前方案版本请求')
  }else checks.version='pass'
 }
 checks.quote=quoteCheck(s,out)
 checks.space=spaceCheck(s,out)
 checks.permits=permitChecks(s,out)
 checks.authorization=authorizationCheck(s,out)
 const passed=checks.manual==='pass'&&checks.version==='pass'&&checks.quote==='pass'&&checks.space==='pass'&&checks.authorization==='pass'&&permitKeys.every(key=>checks.permits[key as keyof typeof checks.permits]==='pass')&&out.reasons.length===0
 return{allowed:passed,reasons:out.reasons,missingEvidence:out.missingEvidence,operationId:null,duplicate:false,checks}
}
export function recordExecution(snapshot:unknown,event:unknown){
 const s=validateSnapshot(snapshot),row=validateExecutionEvent(event,'execution event')
 if(row.type==='receipt'&&!Object.hasOwn(row,'request'))bad('execution event 缺少请求 payload，不能写入新 receipt')
 if(s.executions.some((x:any)=>afterSnapshot(x.at,s.asOf as string)))bad('snapshot.executions 时间晚于快照时间')
 if(afterSnapshot(row.at,s.asOf as string))bad('execution event 时间晚于快照时间，不能记录未来回执')
 if(s.executions.some((x:any)=>x.operationId===row.operationId))bad('execution event 重复操作号')
 if(row.type==='receipt'&&s.executions.some((x:any)=>x.type==='receipt'&&x.requestKey===row.requestKey))bad('execution event 重复幂等键')
 if(row.type==='correction'){
  const target=s.executions.find((x:any)=>x.type==='receipt'&&x.operationId===row.corrects)
  if(!target)bad('execution event 更正对象')
  if(target.planVersion!==row.planVersion)bad('execution event 更正方案版本')
 }
 if(row.type==='restoration'){
  const target=s.executions.find((x:any)=>x.type==='receipt'&&x.operationId===row.restores)
  if(!target)bad('execution event 恢复对象')
  if(target.planVersion!==row.planVersion)bad('execution event 恢复方案版本')
 }
 return {...s,executions:[...s.executions,structuredClone(row)]}
}
