import {replay} from './events.ts'
import {reviewRoute} from './confirmation.ts'
import {reviewExecution,recordExecution,validateManualEvidence,reviewManualCurrency} from './core.ts'

type Receipt={
 caseId:string;source:string;eventId:string;kind:string;occurredAt:string;receivedAt:string
 boxId?:string|null;billId?:string;payload:Record<string,unknown>
}
type FlowAction=Record<string,any>&{id:string;type:string;action:string;at:string;actor?:string}
export type CaseFlow={
 caseId:string;boxId:string|null;proposal:any;bills:any[];evidenceStore:any[]
 receipts:Receipt[];actions:FlowAction[]
}
const clone=(x:any)=>structuredClone(x)
const ms=(s:string)=>Date.parse(s)
function canonical(v:any):string{
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 if(v&&typeof v==='object')return '{'+Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}'
 return JSON.stringify(v)
}
function bad(label:string):never{throw Error('BAD_INPUT: '+label)}
function validTime(s:unknown,label:string){
 if(typeof s!=='string'||!Number.isFinite(Date.parse(s)))bad(label)
 return s
}
function validZonedTime(s:unknown,label:string){
 if(typeof s!=='string')bad(label)
 const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(s)
 if(!match||!Number.isFinite(Date.parse(s)))bad(label)
 const [year,month,day,hour,minute,second]=match.slice(1,7).map(Number)
 const days=[31,(year%4===0&&year%100!==0)||year%400===0?29:28,31,30,31,30,31,31,30,31,30,31]
 if(month<1||month>12||day<1||day>days[month-1]||hour>23||minute>59||second>59)bad(label)
 return s
}
function receiptKey(r:Receipt){return JSON.stringify([r.caseId,r.source,r.eventId])}
function validateReceipt(row:any,flow:CaseFlow){
 if(!row||typeof row!=='object')bad('receipt')
 for(const k of ['caseId','source','eventId','kind','occurredAt','receivedAt','payload'])if(!row[k])bad('receipt '+k)
 if(row.caseId!==flow.caseId)bad('receipt caseId')
 if(flow.boxId&&row.boxId&&row.boxId!==flow.boxId)bad('receipt boxId')
 validTime(row.occurredAt,'receipt occurredAt');validTime(row.receivedAt,'receipt receivedAt')
 if(ms(row.occurredAt)>ms(row.receivedAt))bad('receipt time')
 if(!row.payload||typeof row.payload!=='object'||Array.isArray(row.payload))bad('receipt payload')
 if(row.kind==='CONNECT_PLAN')validZonedTime(row.payload.dueAt,'CONNECT_PLAN dueAt')
 return row as Receipt
}
export function createFlow(seed:{caseId:string;boxId:string|null;proposal:any;bills:any[];evidenceStore:any[]}):CaseFlow{
 if(!seed?.caseId||!seed.proposal||!Array.isArray(seed.bills)||!Array.isArray(seed.evidenceStore))bad('flow seed')
 return {caseId:seed.caseId,boxId:seed.boxId??null,proposal:clone(seed.proposal),bills:clone(seed.bills),evidenceStore:clone(seed.evidenceStore),receipts:[],actions:[]}
}
export function appendReceipt(flow:CaseFlow,receipt:Receipt){
 const row=validateReceipt(clone(receipt),flow)
 return {...flow,receipts:[...flow.receipts,row]}
}
function sameAction(a:FlowAction,b:FlowAction){return canonical(a)===canonical(b)}
function appendAction(flow:CaseFlow,action:FlowAction){
 validTime(action.at,'action at')
 if(!action.id||!action.type||!action.action)bad('action')
 const prior=flow.actions.find(x=>x.id===action.id)
 if(prior){
  if(!sameAction(prior,action))bad('action id conflict')
  return {flow,duplicate:true,action:prior}
 }
 const next={...flow,actions:[...flow.actions,clone(action)]}
 return {flow:next,duplicate:false,action}
}
function visibleActions(flow:CaseFlow,asOf:string){
 const cutoff=ms(asOf)
 return flow.actions.map((action,seq)=>({action,seq})).filter(x=>ms(x.action.at)<=cutoff).sort((a,b)=>ms(a.action.at)-ms(b.action.at)||a.seq-b.seq).map(x=>x.action)
}
function latestManual(actions:FlowAction[]){
 return actions.filter(a=>a.type==='manual-route').at(-1)??null
}
function authorizedBills(flow:CaseFlow,actions:FlowAction[]){
 const bills=clone(flow.bills)
 const byId=new Map(bills.map((bill:any)=>[bill.billId,bill]))
 for(const action of actions.filter(a=>a.type==='manual-authorization')){
  const bill=byId.get(action.billId)
  if(bill)bill.authorization=clone(action.authorization)
 }
 return bills
}
function executionEvents(actions:FlowAction[]){
 return actions.filter(a=>a.type==='execution-receipt').map(a=>clone(a.event))
}
function replayAt(flow:CaseFlow,asOf:string){
 const scope:{caseId:string;boxId?:string}={caseId:flow.caseId}
 if(flow.boxId)scope.boxId=flow.boxId
 return replay(flow.receipts,asOf,scope)
}
function buildExecutionSnapshot(flow:CaseFlow,asOf:string){
 const actions=visibleActions(flow,asOf),view=replayAt(flow,asOf),manual=latestManual(actions)
 return {
  caseId:flow.caseId,boxId:flow.boxId,asOf,
  replay:{stage:view.stage,revision:view.revision,evidenceIds:[...view.evidenceIds],records:clone(view.records)},
  manual:manual?{candidate:manual.candidate,result:manual.result,path:[...manual.path],evidenceIds:[...manual.evidenceIds],actor:manual.actor,confirmedAt:manual.at}:null,
  proposal:clone(flow.proposal),bills:authorizedBills(flow,actions),executions:executionEvents(actions),evidenceStore:clone(flow.evidenceStore)
 }
}
export function confirmRoute(flow:CaseFlow,input:{id:string;at:string;actor:string;answers:(boolean|null)[];note:string;evidenceIds:string[]}){
 const view=replayAt(flow,input.at)
 const reviewed=reviewRoute(view.stage,input.answers,input.note)
 if(reviewed.error)return {flow,duplicate:false,result:reviewed.result,error:reviewed.error}
 const evidenceIds=Array.isArray(input.evidenceIds)?input.evidenceIds.filter(x=>typeof x==='string'):[]
 while(evidenceIds.length&&evidenceIds.at(-1)==='')evidenceIds.pop()
 const firstUnknown=reviewed.path.findIndex(answer=>answer===null)
 const confirmedPath=firstUnknown<0?reviewed.path:reviewed.path.slice(0,firstUnknown)
 if(confirmedPath.length){
  const evidenceReview=validateManualEvidence(view.records,{boxId:flow.boxId,asOf:input.at,confirmedAt:input.at,path:confirmedPath,evidenceIds})
  if(!evidenceReview.valid)return {flow,duplicate:false,result:reviewed.result,error:'BAD_INPUT: 人工分流证据无效（'+evidenceReview.missingEvidence.join('；')+'）'}
 }else if(reviewed.result!=='VERIFY'||evidenceIds.length){
  return {flow,duplicate:false,result:reviewed.result,error:'BAD_INPUT: 人工分流证据无效（缺少可绑定证据）'}
 }
 const saved=appendAction(flow,{
  id:input.id,type:'manual-route',action:'route',at:input.at,actor:input.actor,
  candidate:view.stage,result:reviewed.result,path:[...reviewed.path],reason:reviewed.reason,evidenceIds
 })
 return {...saved,result:reviewed.result,error:''}
}
export function recordAuthorization(flow:CaseFlow,input:{id:string;billId:string;at:string;actor:string;authorization:any}){
 if(!flow.bills.some(bill=>bill.billId===input.billId))bad('authorization billId')
 if(!input.authorization||typeof input.authorization!=='object')bad('authorization')
 return appendAction(flow,{id:input.id,type:'manual-authorization',action:'authorize',at:input.at,actor:input.actor,billId:input.billId,authorization:clone(input.authorization)})
}
export function reviewExecutionForFlow(flow:CaseFlow,request:any){
 const snapshot=buildExecutionSnapshot(flow,request.submittedAt)
 const decision=reviewExecution(snapshot,request)
 const reviewCount=flow.actions.filter(a=>a.type==='execution-review'&&a.request?.key===request.key).length+1
 const saved=appendAction(flow,{id:'EXECREVIEW-'+request.key+'-'+reviewCount,type:'execution-review',action:'review',at:request.submittedAt,actor:'客服',request:clone(request),decision:clone(decision)})
 return {...saved,decision}
}
export function recordExecutionReceipt(flow:CaseFlow,input:{id:string;request:any;receipt:any;note?:string}){
 const prior=visibleActions(flow,input.receipt.at).find(a=>a.type==='execution-review'&&a.request?.key===input.request.key&&a.decision?.allowed===true)
 if(!prior)bad('execution receipt without allowed review')
 const snapshot=buildExecutionSnapshot(flow,input.receipt.at)
 const current=reviewExecution(snapshot,input.request)
 if(!current.allowed)bad('execution receipt review no longer current: '+[...current.reasons,...current.missingEvidence].join('；'))
 recordExecution(snapshot,input.receipt)
 return appendAction(flow,{id:input.id,type:'execution-receipt',action:'receipt',at:input.receipt.at,actor:'客服',event:clone(input.receipt),note:input.note??''})
}
export function pauseFlow(flow:CaseFlow,input:{id:string;at:string;actor:string;reason:string}){
 if(!input.reason?.trim())bad('pause reason')
 return appendAction(flow,{id:input.id,type:'manual-control',action:'pause',at:input.at,actor:input.actor,reason:input.reason})
}
export function resumeFlow(flow:CaseFlow,input:{id:string;at:string;actor:string;note:string}){
 if(!input.note?.trim())bad('resume note')
 return appendAction(flow,{id:input.id,type:'manual-control',action:'resume',at:input.at,actor:input.actor,note:input.note})
}
export function reassessFlow(flow:CaseFlow,input:{id:string;at:string;actor:string;note:string}){
 if(!input.note?.trim())bad('reassess note')
 return appendAction(flow,{id:input.id,type:'manual-control',action:'reassess',at:input.at,actor:input.actor,note:input.note})
}
function latestByKind(records:Receipt[],kind:string){
 return records.filter(r=>r.kind===kind&&r.payload.actual===true).sort((a,b)=>ms(a.receivedAt)-ms(b.receivedAt)||a.eventId.localeCompare(b.eventId)).at(-1)??null
}
function evaluateTracking(records:Receipt[],asOf:string,actions:FlowAction[]){
 const plan=records.filter(r=>r.kind==='CONNECT_PLAN').sort((a,b)=>ms(b.receivedAt)-ms(a.receivedAt))[0]??null
 const connect=latestByKind(records,'CONNECT'),missed=latestByKind(records,'MISSED')
 const dueAt=plan?(typeof plan.payload.dueAt==='string'?plan.payload.dueAt:plan.occurredAt):null
 let state='missing-plan'
 if(missed&&(!connect||ms(missed.receivedAt)>=ms(connect.receivedAt)))state='missed'
 else if(connect){
  const late=connect.payload.onTime===false||(dueAt&&ms(connect.occurredAt)>ms(dueAt))
  state=late?'late':'on-time'
 }else if(plan)state=dueAt&&ms(dueAt)<=ms(asOf)?'overdue-unverified':'planned'
 const actual=(kind:string)=>latestByKind(records,kind)
 const milestone=(key:string,label:string,kind:string,owner:string)=>{
  const row=actual(kind)
  return {key,label,state:row?'actual':'pending',owner,plannedAt:null,actualAt:row?.occurredAt??null,evidenceId:row?receiptKey(row):null}
 }
 const milestones=[
  {key:'connection',label:'接驳',state,owner:'船公司中转客服',plannedAt:dueAt,actualAt:connect?.occurredAt??null,evidenceId:connect?receiptKey(connect):null},
  milestone('arrival','到港','ARRIVED','船公司 / 目的港代理'),
  milestone('available','可提货','AVAILABLE','目的港代理'),
  milestone('delivery','送达','DELIVERED','派送车队 / 收货人')
 ]
 const exception=missed
 const reassess=exception?actions.filter(a=>a.action==='reassess'&&ms(a.at)>=ms(exception.receivedAt)).at(-1):null
 const sign=latestByKind(records,'SIGN')
 return {
  connection:{state,plannedAt:dueAt,actualAt:connect?.occurredAt??null,evidenceId:connect?receiptKey(connect):null},
  milestones,exception:exception?{kind:exception.kind,eventId:exception.eventId,evidenceId:receiptKey(exception),receivedAt:exception.receivedAt,text:exception.payload.text}:null,
  reassessmentRequired:!!exception&&!reassess,signEvidenceId:sign?receiptKey(sign):null
 }
}
export function closeCase(flow:CaseFlow,input:{id:string;at:string;actor:string;signEvidenceId:string;costAuthorizationId:string;note:string}){
 const projection=projectFlow(flow,input.at)
 const reasons:string[]=[]
 const sign=projection.receipts.find(r=>receiptKey(r)===input.signEvidenceId&&r.kind==='SIGN'&&r.payload.actual===true)
 if(!sign)reasons.push('缺少对应签收凭证')
 const authAction=projection.actions.find(a=>a.type==='manual-authorization'&&a.id===input.costAuthorizationId)
 if(!authAction)reasons.push('缺少费用授权核对记录')
 if(projection.manualStatus?.reviewRequired)reasons.push('人工确认后收到改变箱况或分流结论的新证据，需重审受影响路径')
 if(projection.tracking.reassessmentRequired)reasons.push('确认失约后需重评后续方案')
 const incomplete=projection.bills.filter((bill:any)=>bill.affected).filter((bill:any)=>{
  const a=bill.authorization
  return !a||a.status!=='full'||a.proposalVersion!==flow.proposal.version||a.amount!==flow.proposal.amount||a.currency!==flow.proposal.currency||!['schedule','cost','scope'].every(x=>a.agreed?.includes(x))
 })
 if(incomplete.length)reasons.push('费用授权未覆盖全部受影响票或不符当前方案：'+incomplete.map((b:any)=>b.billId).join('、'))
 const allowed=reasons.length===0
 const saved=appendAction(flow,{id:input.id,type:'manual-close',action:'close',at:input.at,actor:input.actor,signEvidenceId:input.signEvidenceId,costAuthorizationId:input.costAuthorizationId,note:input.note,allowed,reasons:[...reasons]})
 return {...saved,decision:{allowed,reasons}}
}
export function projectFlow(flow:CaseFlow,asOf:string){
 validTime(asOf,'asOf')
 const view=replayAt(flow,asOf),actions=visibleActions(flow,asOf),manual=latestManual(actions)
 const bills=authorizedBills(flow,actions),executions=executionEvents(actions),tracking=evaluateTracking(view.records,asOf,actions)
 const snapshot=buildExecutionSnapshot(flow,asOf)
 const manualStatus=reviewManualCurrency(snapshot)
 const manualView=manual?{...clone(manual),current:manualStatus.current,stale:manualStatus.stale,reviewRequired:manualStatus.reviewRequired}:null
 const effectiveManual=manualStatus.current?manual:null
 const pause=[...actions].reverse().find(a=>a.action==='pause'||a.action==='resume')
 const paused=pause?.action==='pause'
 const close=actions.filter(a=>a.type==='manual-close'&&a.allowed===true).at(-1)??null
 const closed=!!close
 const advancedAfterManual=view.records.some(r=>['LOADED','DELIVERED'].includes(r.kind)&&r.payload.actual===true&&!view.conflicts.includes(r)&&(!view.conflicts.length||(manual&&ms(r.receivedAt)>=ms(manual.at))))
 const baseStage=(view.stage==='05'||view.stage==='01'||advancedAfterManual)?'05':(effectiveManual?.result??view.stage)
 const stage=closed?'CLOSED':baseStage
 const receipts=flow.receipts.filter(r=>ms(r.receivedAt)<=ms(asOf))
 const actionOrder=new Map(flow.actions.map((action,seq)=>[action,seq]))
 const timeline=[
  ...receipts.map((r,i)=>({id:'R-'+receiptKey(r)+'-'+r.receivedAt,type:'receipt',kind:r.kind,at:r.receivedAt,occurredAt:r.occurredAt,source:r.source,eventId:r.eventId,text:r.payload.text??'',actual:r.payload.actual===true,seq:i})),
  ...actions.map(a=>({id:a.id,type:a.type,action:a.action,at:a.at,actor:a.actor??'',text:a.reason??a.note??a.result??a.decision?.reasons?.[0]??'',allowed:a.allowed,seq:actionOrder.get(a)??0}))
 ].sort((a,b)=>ms(a.at)-ms(b.at)||(a.type==='receipt'?0:1)-(b.type==='receipt'?0:1)||a.seq-b.seq)
 const blockers:string[]=[]
 if(view.conflicts.length&&(!effectiveManual||effectiveManual.result==='VERIFY'))blockers.push('箱况回执冲突，需人工核实')
 if(manualStatus.reviewRequired)blockers.push('人工确认后收到改变箱况或分流结论的新证据，需重审受影响路径')
 if((stage==='05'||closed)&&tracking.connection.state==='overdue-unverified')blockers.push('接驳到期尚无回执，进入待查证；不得新增失约')
 if((stage==='05'||closed)&&tracking.connection.state==='missing-plan')blockers.push('接驳计划缺失')
 if(tracking.reassessmentRequired)blockers.push('确认失约后需重评后续方案')
 if(paused)blockers.push('案件已暂停：'+pause.reason)
 let nextOwner='客服'
 if(closed)nextOwner='已结案'
 else if(paused)nextOwner='暂停中 · '+(pause.actor??'客服')
 else if(manualStatus.reviewRequired)nextOwner='客服 · 重审 H01–H03 箱况签认'
 else if(stage==='05'){
  if(tracking.reassessmentRequired)nextOwner='客服 · 重评后续方案'
  else if(!['on-time','late'].includes(tracking.connection.state))nextOwner='船公司中转客服'
  else if(tracking.milestones[1].state!=='actual')nextOwner='船公司 / 目的港代理'
  else if(tracking.milestones[2].state!=='actual')nextOwner='目的港代理'
  else if(tracking.milestones[3].state!=='actual')nextOwner='派送车队 / 收货人'
  else nextOwner='客服 · 核对签收与费用授权'
 }else if(stage==='04')nextOwner='客服 · 核对授权、许可与办理'
 else if(stage==='03')nextOwner='客服 · 核实装箱与用箱'
 else if(stage==='02')nextOwner='客服 · 核实需求和提箱'
 else nextOwner='客服 · 补查箱况'
 return {
  caseId:flow.caseId,boxId:flow.boxId,asOf,stage,closed,paused,manual:manualView,manualStatus,replay:view,receipts,actions,bills,executions,tracking,timeline,nextOwner,blockers,
  evidenceIds:view.evidenceIds,revision:view.revision
 }
}
