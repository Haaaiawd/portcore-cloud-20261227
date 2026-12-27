import {replay} from '../events.ts'
import {suggested, reviewRoute} from '../confirmation.ts'
import {manualEvidenceKeyForAnswer} from '#kernel/core'
import {
  createFlow,
  appendReceipt,
  confirmRoute,
  recordAuthorization,
  reviewExecutionForFlow,
  recordExecutionReceipt,
  pauseFlow,
  resumeFlow,
  reassessFlow,
  closeCase,
  projectFlow,
  type CaseFlow,
  type FlowAction,
  type FlowBill,
  type FlowProjection,
  type FlowSeed,
} from '#kernel/flow'
import {decide} from '../policy.ts'
import {
  DEFAULT_DEMO_NOW,
  DEMO_SCHEMA_VERSION,
  DEMO_STORAGE_KEY,
  clearPersistedDemoState,
  loadPersistedDemoState,
  savePersistedDemoState,
  type StorageLike,
} from './persistence.ts'

export {DEFAULT_DEMO_NOW, DEMO_STORAGE_KEY}

export function normalizeDemoNow(input: string): string {
  const trimmed = String(input ?? '').trim()
  if (!trimmed) throw Error('BAD_INPUT: demoNow')
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    const iso = `${trimmed}:00+08:00`
    if (!Number.isFinite(Date.parse(iso))) throw Error('BAD_INPUT: demoNow')
    return iso
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(trimmed)) {
    const iso = `${trimmed.replace(' ', 'T')}:00+08:00`
    if (!Number.isFinite(Date.parse(iso))) throw Error('BAD_INPUT: demoNow')
    return iso
  }
  if (/(Z|[+-]\d\d:\d\d)$/.test(trimmed) && Number.isFinite(Date.parse(trimmed))) {
    return trimmed
  }
  throw Error('BAD_INPUT: demoNow')
}

export function formatDemoNowLabel(iso: string): string {
  const d = iso.slice(0, 10)
  const t = iso.slice(11, 16)
  const tz = iso.endsWith('Z') ? 'UTC' : iso.slice(19) || '+08:00'
  return `${d} ${t} (${tz})`
}

export type Receipt = {
  caseId:string
  source:string
  eventId:string
  kind:string
  occurredAt:string
  receivedAt:string
  boxId?:string|null
  billId?:string
  payload:Record<string,any>
}
export type CaseData = {
  id:string
  bookingNo?:string
  transfer?:string
  port:string
  code:string
  ship:string
  vessel?:string
  voyage?:string
  box:string|null
  events:Receipt[]
}
export type PolicyPack = {
  hash:string
  reviewer:string
  rules:Record<string,{id:string;all:string[];any:string[];hold:string;resume:string}>
} | null

export type CaseRowSummary = {
  index:number
  caseId:string
  bookingNo:string
  port:string
  code:string
  transfer?:string
  vessel:string
  voyage:string
  ship:string
  box:string|null
  deliveryDate:string
  requiredBy:string
  bills:{billId:string;status:string;tone:'ok'|'warn'|'bad'}[]
  fullAuthCount:number
  affectedCount:number
  stage:string
  statusText:string
  flowStateText:string
  verdictCode:'STOP'|'CHECK'|'READY'
  tone:'ok'|'warn'|'bad'
  closed:boolean
  paused:boolean
  stale:boolean
  hasConflict:boolean
  hasMissed:boolean
  latestReceipt:Receipt|null
  latestTimeLabel:string
  latestSummary:string
  nextOwner:string
  receiptCount:number
}

function stamp(s:string){
  if(typeof s!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(s)||!Number.isFinite(Date.parse(s)))throw Error('BAD_INPUT: timestamp')
  return Date.parse(s)
}

type AnyRec = any
type Listener = () => void
type TimerHandle = ReturnType<typeof setInterval>

export const names:Record<string,string> = {BOOKED:'订舱确认',PICKED:'提箱',GATED:'进场',LOADED:'装船',MISSED:'接驳失约',DELIVERED:'送达',REPLY:'核实回复',CONNECT_PLAN:'接驳计划',CONNECT:'实际接驳',ARRIVED:'到港',AVAILABLE:'可提货',SIGN:'签收凭证'}
export const labels:Record<string,string> = {'02':'待提箱','03':'已提箱','04':'已进场','05':'已装船','01':'已交付',VERIFY:'回执待核查'}
export const actions:Record<string,string> = {'02':'向车队确认提箱时间。','03':'向车队跟进重箱进场。','04':'向船公司确认装船安排。','05':'向船公司跟进下一程动态。','01':'核对签收资料。',VERIFY:'请船公司核对同号回执，确认本箱是否装船。'}
export const routeLabels:Record<string,string> = {'02':'02 未提空箱','03':'03 已提箱未进场','04':'04 已进场未装船','05':'05 已装船及中转',VERIFY:'待核实'}
export const questions = ['首程已装船？','已还重箱进场？','已提空箱？']
export const words = (v:boolean|null)=>v===true?'是':v===false?'否':'待核实'
export const time = (s:string)=>s.slice(11,16)
export const day = (s:string)=>s.slice(5,10).replace('-','/')
export const delay = (r:Receipt)=>Math.round((stamp(r.receivedAt)-stamp(r.occurredAt))/60000)
export const isoLocal = (s:string)=>s.slice(0,16)
export const fromLocal = (s:string)=>s+':00+08:00'
export const plusSeconds = (s:string,n=1)=>new Date(Date.parse(s)+n*1000+8*3600*1000).toISOString().slice(0,19)+'+08:00'

const permitNames:Record<string,string> = {declaration:'申报',inspection:'查验',release:'放行',yard:'场站许可'}
const spaceNames:Record<string,string> = {confirmed:'已确认',waitlist:'候补',pending:'待核实',unknown:'待定',expired:'已过期'}
const agreedNames:Record<string,string> = {schedule:'船期',cost:'费用',scope:'范围'}
const authStatusNames:Record<string,string> = {full:'完整授权',partial:'部分同意',refused:'拒绝',ambiguous:'含糊',pending:'未回复',expired:'过期'}
const milestoneStateText:Record<string,string> = {actual:'有凭证',pending:'待跟踪',planned:'计划中','overdue-unverified':'到期无回执','on-time':'按时接驳',late:'晚接驳',missed:'确认失约','missing-plan':'缺计划'}
const timelineTypeName:Record<string,string> = {receipt:'回执','manual-route':'客服确认','manual-authorization':'客户授权','execution-review':'执行复核','execution-receipt':'办理回执','manual-control':'人工处理','manual-close':'结案核对'}
const inspectionTypeName:Record<string,string> = {'manual-route':'客服箱况确认','manual-authorization':'客户授权录入','execution-review':'办理条件复核','execution-receipt':'实际办理回执','manual-control':'人工处理','manual-close':'签收结案核对'}

export const flowTitles:Record<string,string> = {
  auth:'录入客户授权',
  execute:'复核办理条件',
  receipt:'登记实际办理回执',
  evidence:'补证 / 登记业务回执',
  pause:'暂停案件跟踪',
  resume:'恢复案件跟踪',
  reassess:'确认失约后的重评',
  close:'签收结案核对'
}
export const flowDescs:Record<string,string> = {
  auth:'登记该票客户的完整书面确认（船期、费用、操作范围），保存后写入时间轴。',
  execute:'逐票核对签认、授权、报价、舱位和四项许可，有缺口会拦下并留记录。',
  receipt:'登记已完成的实际操作回执号，方便后续核对和交接。',
  evidence:'补录一条外部回执。接驳计划只记截止时间，不算实际接驳。',
  pause:'暂停在途跟进并写明原因，已有记录不变，随时可以恢复。',
  resume:'写明客户或现场的书面恢复依据，解除暂停。',
  reassess:'写明接驳失约后的替代安排和交期评估，重评完才能继续结案。',
  close:'核对签收单、各票费用授权和签认状态，通过后案件结案归档。'
}
export const flowSubmitText:Record<string,string> = {auth:'保存授权',execute:'提交复核',receipt:'保存回执',evidence:'保存补证',pause:'确认暂停',resume:'确认恢复',reassess:'保存重评',close:'提交结案核对'}

export function createCaseController(options:{
  cases:CaseData[]
  flowSeeds:Record<string,AnyRec>
  policyPack?:PolicyPack
  storage?:StorageLike|null
  now?:()=>Date
  performanceNow?:()=>number
  setIntervalFn?:typeof setInterval
  clearIntervalFn?:typeof clearInterval
}){
  const initialCases:CaseData[]=structuredClone(options.cases)
  const initialFlowSeeds:Record<string,AnyRec>=structuredClone(options.flowSeeds)
  let cases:CaseData[]=structuredClone(initialCases)
  let flowSeeds:Record<string,AnyRec>=structuredClone(initialFlowSeeds)
  const policyPack=options.policyPack??null
  const storage=options.storage??null
  const performanceNow=options.performanceNow??(()=>typeof performance==='undefined'?Date.now():performance.now())
  const setIntervalFn=options.setIntervalFn??setInterval
  const clearIntervalFn=options.clearIntervalFn??clearInterval

  let demoNow=DEFAULT_DEMO_NOW
  let caseIndex=1
  let c:CaseData=cases[caseIndex]??cases[0]
  let expandedCaseId:string|null=null
  let pos=0
  let x:any=replay([],new Date(0).toISOString())
  let timer:TimerHandle|null=null
  let selected=0
  let mode=0
  let byActual=false
  let find=''
  let activeTab:'process'|'evidence'|'records'='process'
  let theme:'light'|'dark'='light'
  let journal:AnyRec[]=[]
  let observations:AnyRec[]=[]
  let visit=0
  let openedAt=0
  let flows:Record<string,CaseFlow>={}
  let appendedReceipts:Record<string,Receipt[]>={}
  let cursors:Record<string,number>={}
  let persistedDirty=false
  let answers:(boolean|null)[]=[]
  let initialAnswer=''
  let reason=''
  let routeOpen=false
  let routeError=''
  let policyFacts:Record<string,boolean|null>={}
  let flowMode=''
  let flowOpen=false
  let flowError=''
  let flowNote=''
  let flowCheck=false
  let flowKind=''
  let flowOccur=''
  let flowBill=''
  let manualDetail:AnyRec|null=null
  let version=0
  const listeners=new Set<Listener>()

  function notify(){
    version++
    for(const fn of listeners)fn()
  }
  function subscribe(fn:Listener){
    listeners.add(fn)
    return ()=>listeners.delete(fn)
  }
  function getVersion(){return version}
  function visibleEventsFor(item:CaseData,atIso:string=demoNow):Receipt[]{
    const cutoff=stamp(atIso)
    return item.events.filter(r=>stamp(r.receivedAt)<=cutoff)
  }
  function visibleEvents(){return visibleEventsFor(c)}
  function clampIndexForVisible(vis:Receipt[],i:number){
    if(!vis.length)return -1
    return Math.max(0,Math.min(vis.length-1,i))
  }
  function clampIndex(i:number){return clampIndexForVisible(visibleEventsFor(c),i)}
  function project(v:CaseData,i:number){
    const vis=visibleEventsFor(v)
    if(!vis.length)return replay([],demoNow,{caseId:v.id,boxId:v.box??undefined})
    const idx=clampIndexForVisible(vis,i)
    const historicCursor=idx<vis.length-1
    const slice=historicCursor?vis.slice(0,idx+1):vis
    const asOf=historicCursor?vis[idx].receivedAt:demoNow
    return replay(slice,asOf,{caseId:v.id,boxId:v.box??undefined})
  }
  const status=(v:any)=>v.stage==='VERIFY'?labels.VERIFY:v.incidents.length?'接驳失约':labels[v.stage]
  const note=(r:Receipt)=>x.conflicts.includes(r)?'同号冲突':!x.records.includes(r)?'重复回执':delay(r)>0?'迟到回执':'已接收'
  const rows=()=>{
    const vis=visibleEventsFor(c)
    return pos<0?[]:vis.slice(0,pos+1)
  }
  function stop(){
    if(timer!==null)clearIntervalFn(timer)
    timer=null
  }
  function logStep(step:string,ref=''){
    observations.push({visit,caseId:c.id,step,ref,receiptCount:pos<0?0:pos+1,elapsedMs:Math.round(performanceNow()-openedAt)})
  }
  const recordKey=()=>JSON.stringify([c.id,c.box,x.stage,x.records])
  const visibleNotesFor=(caseId:string,asOf:string)=>journal.filter(v=>v.caseId===caseId&&v.asOf<=asOf).sort((a,b)=>a.asOf.localeCompare(b.asOf))
  function cursorTime(){
    const vis=visibleEventsFor(c)
    if(!vis.length||pos<0)return demoNow
    if(pos<vis.length-1)return vis[pos].receivedAt
    return demoNow
  }
  const visibleNotes=()=>visibleNotesFor(c.id,cursorTime())
  function flowForCase(caseId:string):CaseFlow{
    if(!flows[caseId]){
      const target=cases.find(item=>item.id===caseId)
      let flow=createFlow(structuredClone(flowSeeds[caseId]) as FlowSeed)
      if(target){
        for(const r of target.events)flow=appendReceipt(flow,r)
      }
      flows[caseId]=flow
    }
    return flows[caseId]
  }
  function flowFor():CaseFlow{
    return flowForCase(c.id)
  }
  function setFlow(flow:CaseFlow){flows[c.id]=flow}
  function flowSliceForVisible(flow:CaseFlow,visSlice:Receipt[]):CaseFlow{
    // Match receipts in exact visible-slice order so rewinding across equal-timestamp receipts hides later ones cleanly.
    const counts=new Map<string,number>()
    const sig=(r:Receipt)=>`${r.eventId}|${r.receivedAt}|${r.kind}|${r.occurredAt}|${r.source}`
    for(const r of visSlice){
      const k=sig(r)
      counts.set(k,(counts.get(k)??0)+1)
    }
    const kept:Receipt[]=[]
    for(const r of flow.receipts){
      const k=sig(r)
      const rem=counts.get(k)??0
      if(rem>0){
        counts.set(k,rem-1)
        kept.push(r)
      }
    }
    return {...flow,receipts:kept}
  }
  const flowNow=():FlowProjection=>{
    const vis=visibleEventsFor(c)
    const base=flowFor()
    const asOf=cursorTime()
    if(vis.length&&pos>=0&&pos<vis.length-1){
      return projectFlow(flowSliceForVisible(base,vis.slice(0,pos+1)),asOf)
    }
    return projectFlow(base,asOf)
  }
  const flowKey=(r:Receipt)=>JSON.stringify([r.caseId,r.source,r.eventId])
  function latestFlowAction(type:string,fn:(a:FlowAction)=>boolean=()=>true):FlowAction|null{
    return flowNow().actions.filter((a)=>a.type===type&&fn(a)).at(-1)??null
  }
  function actionCount(prefix:string){return flowFor().actions.filter((a:AnyRec)=>a.id.startsWith(prefix)).length+1}
  function evidenceForAnswers(path:(boolean|null)[]){
    return path.map((answer,i)=>{
      if(typeof answer!=='boolean')return ''
      return manualEvidenceKeyForAnswer(x.records,{boxId:c.box,index:i,answer})
    })
  }

  function persistState(){
    if(pos>=0)cursors[c.id]=pos
    persistedDirty=true
    if(!storage)return
    savePersistedDemoState(storage,{
      schemaVersion:DEMO_SCHEMA_VERSION,
      savedAt:demoNow,
      demoNow,
      expandedCaseId,
      activeCaseId:c.id,
      activeTab,
      theme,
      cursors:structuredClone(cursors),
      appendedReceipts:structuredClone(appendedReceipts),
      flows:structuredClone(flows),
      journal:structuredClone(journal),
      observations:structuredClone(observations),
    })
  }

  function hydrateFromStorage(){
    const saved=loadPersistedDemoState(storage,cases.map(item=>item.id))
    if(!saved)return false
    cases=structuredClone(initialCases)
    flowSeeds=structuredClone(initialFlowSeeds)
    demoNow=saved.demoNow
    appendedReceipts={}
    for(const item of cases){
      const extra=saved.appendedReceipts[item.id]
      if(extra&&extra.length){
        appendedReceipts[item.id]=structuredClone(extra)
        for(const r of extra){
          const exists=item.events.some(e=>e.eventId===r.eventId&&e.receivedAt===r.receivedAt&&e.kind===r.kind)
          if(!exists)item.events.push(structuredClone(r))
        }
        item.events.sort((a,b)=>stamp(a.receivedAt)-stamp(b.receivedAt))
      }
    }
    flows=structuredClone(saved.flows)
    journal=structuredClone(saved.journal)
    observations=structuredClone(saved.observations)
    cursors=structuredClone(saved.cursors)
    theme=saved.theme
    activeTab=saved.activeTab
    expandedCaseId=saved.expandedCaseId
    const idx=cases.findIndex(item=>item.id===saved.activeCaseId)
    caseIndex=idx>=0?idx:Math.min(1,cases.length-1)
    c=cases[caseIndex]
    const vis=visibleEventsFor(c)
    const savedPos=cursors[c.id]
    pos=typeof savedPos==='number'?clampIndexForVisible(vis,savedPos):vis.length-1
    selected=pos
    x=project(c,pos)
    persistedDirty=true
    return true
  }

  function setDemoNow(next:string){
    const normalized=normalizeDemoNow(next)
    stop()
    const prevVis=visibleEventsFor(c)
    const wasAtLatest=prevVis.length===0||pos>=prevVis.length-1
    demoNow=normalized
    const nextVis=visibleEventsFor(c)
    if(!nextVis.length){
      pos=selected=-1
    }else if(wasAtLatest||pos<0||pos>=nextVis.length){
      pos=selected=nextVis.length-1
    }else{
      pos=clampIndexForVisible(nextVis,pos)
      selected=pos
    }
    x=project(c,pos)
    routeOpen=false
    routeError=''
    manualDetail=null
    if(flowOpen&&flowMode==='evidence'){
      flowError=''
    }
    persistState()
    notify()
    return demoNow
  }

  function resetDemoNow(){
    return setDemoNow(DEFAULT_DEMO_NOW)
  }

  function resetDemo(){
    stop()
    clearPersistedDemoState(storage)
    demoNow=DEFAULT_DEMO_NOW
    cases=structuredClone(initialCases)
    flowSeeds=structuredClone(initialFlowSeeds)
    flows={}
    appendedReceipts={}
    cursors={}
    journal=[]
    observations=[]
    persistedDirty=false
    visit=0
    openedAt=performanceNow()
    caseIndex=Math.min(1,cases.length-1)
    c=cases[caseIndex]
    expandedCaseId=null
    pos=selected=visibleEventsFor(c).length-1
    x=project(c,pos)
    mode=0
    byActual=false
    find=''
    activeTab='process'
    answers=[]
    initialAnswer=''
    reason=''
    routeOpen=false
    routeError=''
    policyFacts={}
    flowMode=''
    flowOpen=false
    flowError=''
    flowNote=''
    flowCheck=false
    flowKind=''
    flowOccur=''
    flowBill=''
    manualDetail=null
    notify()
  }

  function saveRouteToFlow(v:AnyRec){
    const input={id:'ROUTE-'+c.id+'-'+pos+'-'+journal.length,at:cursorTime(),actor:'业务员',answers:v.path,note:v.reason,evidenceIds:evidenceForAnswers(v.path)}
    const result=confirmRoute(flowFor(),input)
    setFlow(result.flow)
    return result
  }
  function policyRule(){return policyPack?.rules?.A5}
  function policyKeys(){
    const rule=policyRule()
    return rule?[...new Set([...rule.all,...rule.any])]:[]
  }
  function resetPolicyFacts(reuse:AnyRec|undefined){
    policyFacts=Object.fromEntries(policyKeys().map(k=>[k,null]))
    if(reuse?.policy?.facts)for(const k of policyKeys())if(k in reuse.policy.facts)policyFacts[k]=reuse.policy.facts[k]
  }
  function applyPolicy(v:AnyRec){
    const chosen=policyRule()
    if(!chosen)return v
    const facts=Object.fromEntries(policyKeys().map(k=>[k,policyFacts[k]??null]))
    const result=decide(chosen,facts)
    v.policy={hash:policyPack!.hash,reviewer:policyPack!.reviewer,id:'A5',facts,...result}
    if(v.result!=='VERIFY'&&result.status!=='READY'){
      v.result='VERIFY'
      if(!v.reason)v.error='请补充待查事项和联系对象'
      v.hint=chosen.hold+' · '+chosen.resume
    }
    return v
  }
  function previewRoute(){
    return applyPolicy(reviewRoute(x.stage,answers,reason))
  }
  function openCase(i:number,opts?:{expand?:boolean;persist?:boolean}){
    stop()
    visit++
    openedAt=performanceNow()
    caseIndex=Math.max(0,Math.min(cases.length-1,i))
    c=cases[caseIndex]
    if(opts?.expand!==false){
      expandedCaseId=c.id
    }
    mode=0
    find=''
    routeOpen=false
    routeError=''
    flowOpen=false
    flowError=''
    manualDetail=null
    pos=selected=visibleEventsFor(c).length-1
    x=project(c,pos)
    logStep('open')
    if(opts?.persist!==false)persistState()
    notify()
  }
  function toggleExpand(i:number){
    const target=cases[i]
    if(!target)return
    if(expandedCaseId===target.id){
      stop()
      expandedCaseId=null
      routeOpen=false
      routeError=''
      flowOpen=false
      flowError=''
      manualDetail=null
      persistState()
      notify()
      return
    }
    openCase(i,{expand:true,persist:true})
  }
  function collapseCase(){
    if(expandedCaseId===null)return
    stop()
    expandedCaseId=null
    routeOpen=false
    routeError=''
    flowOpen=false
    flowError=''
    manualDetail=null
    persistState()
    notify()
  }
  function seek(i:number){
    pos=selected=clampIndex(i)
    x=project(c,pos)
    routeOpen=false
    routeError=''
    manualDetail=null
    persistState()
    notify()
  }
  function seekAndStop(i:number){
    stop()
    seek(i)
  }
  function choose(i:number){
    stop()
    const vis=visibleEventsFor(c)
    selected=clampIndexForVisible(vis,i)
    manualDetail=null
    if(selected>=0&&vis[selected])logStep('inspect',vis[selected].eventId)
    notify()
  }
  function inspectReceipt(ev:Receipt){
    const index=rows().indexOf(ev)
    if(index<0)return false
    mode=0
    find=''
    choose(index)
    setTab('evidence')
    return true
  }
  function filterRows(i:number){
    stop()
    mode=i
    find=''
    const k=rows().findLastIndex(r=>note(r)===['','迟到回执','重复回执','同号冲突'][i])
    if(k>=0)selected=k
    notify()
  }
  function updateFind(v:string){
    stop()
    find=v
    mode=0
    notify()
  }
  function clearFind(){
    stop()
    find=''
    mode=0
    notify()
  }
  function toggleSort(){
    byActual=!byActual
    notify()
  }
  function togglePlay(){
    if(timer!==null){
      stop()
      notify()
      return
    }
    const vis=visibleEventsFor(c)
    if(!vis.length)return
    mode=0
    find=''
    seek(0)
    timer=setIntervalFn(()=>{
      const currentVis=visibleEventsFor(c)
      seek(pos+1)
      if(pos>=currentVis.length-1)stop()
    },1700)
    notify()
  }
  function setTab(tab:'process'|'evidence'|'records'){
    activeTab=tab
    if(persistedDirty||expandedCaseId!==null)persistState()
    notify()
  }
  function setTheme(next:'light'|'dark'){
    theme=next
    persistState()
    notify()
  }
  function toggleTheme(){
    setTheme(theme==='dark'?'light':'dark')
  }
  function openRoute(){
    stop()
    logStep('review')
    const old=visibleNotes().at(-1)
    const reuse=old?.key===recordKey()?old:undefined
    resetPolicyFacts(reuse)
    answers=reuse?[...reuse.path]:suggested(x.stage)
    reason=reuse?reuse.reason:''
    initialAnswer=reason
    routeError=''
    routeOpen=true
    notify()
  }
  function cancelRoute(){
    routeOpen=false
    routeError=''
    notify()
  }
  function updateAnswer(i:number,raw:string){
    if(reason===initialAnswer)reason=''
    answers=answers.slice(0,i)
    answers.push(raw==='null'?null:raw==='true')
    routeError=''
    notify()
  }
  function updateReason(v:string){
    reason=v
    routeError=''
    notify()
  }
  function updatePolicyFact(key:string,raw:string){
    policyFacts[key]=raw===''?null:raw==='Y'
    routeError=''
    notify()
  }
  function submitRoute(){
    const v=previewRoute()
    if(v.error){
      routeError=v.error
      notify()
      return {ok:false,error:v.error}
    }
    const prev=visibleNotes().at(-1)
    if(prev?.key===recordKey()&&prev.result===v.result&&prev.reason===v.reason&&JSON.stringify(prev.policy)===JSON.stringify(v.policy)){
      routeOpen=false
      routeError=''
      notify()
      return {ok:true,duplicate:true,result:v.result}
    }
    const savedRoute=saveRouteToFlow(v)
    if(savedRoute.error){
      routeError=savedRoute.error
      notify()
      return {ok:false,error:savedRoute.error}
    }
    logStep('submit',v.result)
    const activeReceipt=rows().at(-1)??c.events[0]
    journal.push({...v,key:recordKey(),actor:'业务员',caseId:c.id,boxId:x.records.find((r:Receipt)=>r.boxId)?.boxId??null,billId:activeReceipt?.billId,
      asOf:cursorTime(),sourceIds:x.records.map((r:Receipt)=>[r.source,r.eventId,r.receivedAt]),savedAt:demoNow,candidate:x.stage})
    routeOpen=false
    routeError=''
    persistState()
    notify()
    return {ok:true,result:v.result}
  }
  function evidenceOptions(stage:string){
    return stage==='04'?[['LOADED','实际装船']]:[['CONNECT_PLAN','接驳计划（非实际）'],['CONNECT','实际接驳'],['MISSED','确认失约'],['ARRIVED','到港'],['AVAILABLE','可提货'],['DELIVERED','送达'],['SIGN','签收凭证']]
  }
  function openFlow(nextMode:string,preselectBill?:string){
    const p=flowNow()
    flowMode=nextMode
    flowOpen=true
    flowError=''
    flowCheck=false
    flowNote=''
    const options=evidenceOptions(p.stage)
    flowKind=String(options[0][0])
    flowOccur=isoLocal(cursorTime())
    const affected=p.bills.filter((b:AnyRec)=>b.affected)
    if(preselectBill&&affected.some((b:AnyRec)=>b.billId===preselectBill)){
      flowBill=preselectBill
    }else{
      const firstIncomplete=affected.find((b:AnyRec)=>b.authorization?.status!=='full')
      flowBill=firstIncomplete?.billId??affected[0]?.billId??''
    }
    notify()
  }
  function cancelFlow(){
    flowOpen=false
    flowError=''
    notify()
  }
  function updateFlowField(field:'note'|'check'|'kind'|'occur'|'bill',value:string|boolean){
    if(field==='note')flowNote=String(value)
    if(field==='check')flowCheck=Boolean(value)
    if(field==='kind')flowKind=String(value)
    if(field==='occur')flowOccur=String(value)
    if(field==='bill')flowBill=String(value)
    notify()
  }
  function addSimulatedReceipt(kind:string,text:string,occurredAt:string){
    const at=cursorTime()
    const source=({LOADED:'船公司',CONNECT:'船公司',MISSED:'船公司',ARRIVED:'船公司',AVAILABLE:'目的港代理',DELIVERED:'派送车队',SIGN:'收货人',CONNECT_PLAN:'船公司'}as Record<string,string>)[kind]??'船公司'
    const count=c.events.filter(r=>r.kind===kind).length+1
    const receivedAt=at
    const refReceipt=rows().at(-1)??c.events[0]
    const receipt:Receipt={caseId:c.id,boxId:c.box,billId:refReceipt?.billId,source,eventId:kind+'-'+c.id+'-'+count+'-M',kind,occurredAt:kind==='CONNECT_PLAN'?receivedAt:occurredAt,receivedAt,payload:{actual:kind!=='CONNECT_PLAN',text}}
    if(kind==='CONNECT'&&occurredAt<=at)receipt.payload.onTime=true
    if(kind==='CONNECT_PLAN')receipt.payload.dueAt=occurredAt
    c.events.push(receipt)
    c.events.sort((a,b)=>stamp(a.receivedAt)-stamp(b.receivedAt))
    if(!appendedReceipts[c.id])appendedReceipts[c.id]=[]
    appendedReceipts[c.id].push(structuredClone(receipt))
    setFlow(appendReceipt(flowFor(),receipt))
    logStep('evidence',receipt.eventId)
    seek(visibleEventsFor(c).indexOf(receipt))
  }
  function submitFlow(){
    const note=flowNote.trim()
    if(!flowCheck){
      flowError='请先勾选人工核对声明。'
      notify()
      return {ok:false,error:flowError}
    }
    if(note.length<6){
      flowError='请写明核对对象、依据或缺失事项。'
      notify()
      return {ok:false,error:flowError}
    }
    const at=cursorTime(),p=flowNow()
    let blocked=false
    try{
      if(flowMode==='auth'){
        const billId=flowBill,proposal=flowFor().proposal
        const authorization={proposalVersion:proposal.version,operation:proposal.operation,scope:[...proposal.scope],amount:proposal.amount,currency:proposal.currency,payer:proposal.payer,deliveryDate:proposal.deliveryDate,status:'full',agreed:['schedule','cost','scope'],replyDeadline:null,source:{evidenceId:'REPLY-'+billId+'-V'+proposal.version,text:note,at}}
        const result=recordAuthorization(flowFor(),{id:'AUTH-'+billId,billId,at,actor:'业务员',authorization})
        setFlow(result.flow)
        logStep('authorize',billId)
      }else if(flowMode==='execute'){
        const proposal=flowFor().proposal,billIds=p.bills.filter((b:AnyRec)=>b.affected).map((b:AnyRec)=>b.billId)
        const request={key:'REQ-'+c.id+'-V'+proposal.version,type:'execute',shared:true,operation:proposal.operation,scope:[...proposal.scope],billIds,submittedAt:at,proposalVersion:proposal.version}
        const result=reviewExecutionForFlow(flowFor(),request)
        setFlow(result.flow)
        logStep('execute-review',result.decision.allowed?'allowed':'blocked')
        if(!result.decision.allowed){
          blocked=true
          flowError='复核阻断：'+[...result.decision.reasons,...result.decision.missingEvidence].slice(0,2).join('；')
        }
      }else if(flowMode==='receipt'){
        const review=latestFlowAction('execution-review',a=>a.decision?.allowed===true)
        if(!review||!review.request)throw Error('没有已通过的实施复核')
        const key=review.request.key,op='OP-'+c.id.replace(/\D/g,'')+'-01'
        const receipt={type:'receipt',operationId:op,requestKey:key,receiptId:'EX-'+op,at,evidenceId:'EXECUTION-RECEIPT-'+op,planVersion:review.request.proposalVersion,request:{operation:review.request.operation,scope:[...review.request.scope],billIds:[...review.request.billIds]}}
        const result=recordExecutionReceipt(flowFor(),{id:'EXEC-RECEIPT-'+key,request:review.request,receipt,note})
        setFlow(result.flow)
        logStep('execute-receipt',op)
      }else if(flowMode==='evidence'){
        const occurred=fromLocal(flowOccur)
        if(flowKind!=='CONNECT_PLAN'&&Date.parse(occurred)>Date.parse(at))throw Error('业务发生时间不能晚于当前系统时间（'+formatDemoNowLabel(at)+'）')
        addSimulatedReceipt(flowKind,note,occurred)
      }else if(flowMode==='pause'){
        const result=pauseFlow(flowFor(),{id:'PAUSE-'+c.id+'-'+actionCount('PAUSE-'),at,actor:'业务员',reason:note})
        setFlow(result.flow)
        logStep('pause')
      }else if(flowMode==='resume'){
        const result=resumeFlow(flowFor(),{id:'RESUME-'+c.id+'-'+actionCount('RESUME-'),at,actor:'业务员',note})
        setFlow(result.flow)
        logStep('resume')
      }else if(flowMode==='reassess'){
        const result=reassessFlow(flowFor(),{id:'REASSESS-'+c.id+'-'+actionCount('REASSESS-'),at,actor:'业务员',note})
        setFlow(result.flow)
        logStep('reassess')
      }else if(flowMode==='close'){
        const auth=[...p.actions].reverse().find((a:AnyRec)=>a.type==='manual-authorization')
        const result=closeCase(flowFor(),{id:'CLOSE-'+c.id+'-'+actionCount('CLOSE-'),at,actor:'业务员',signEvidenceId:p.tracking.signEvidenceId??'',costAuthorizationId:auth?.id??'',note})
        setFlow(result.flow)
        logStep('close',result.decision.allowed?'allowed':'blocked')
        if(!result.decision.allowed){
          blocked=true
          flowError='结案阻断：'+result.decision.reasons.join('；')
        }
      }
      flowOpen=blocked
      if(!blocked)flowError=''
      persistState()
      notify()
      return {ok:!blocked,error:blocked?flowError:''}
    }catch(err){
      flowError=err instanceof Error?err.message:String(err)
      notify()
      return {ok:false,error:flowError}
    }
  }
  function inspectionText(row:AnyRec){
    if(row.type==='receipt')return row.text
    const label=inspectionTypeName[row.type]??row.type
    return label+'　'+(row.actor||'')+'　'+(row.text||'')+(row.allowed===false?'　未通过':'')
  }
  function inspectFlowItem(id:string){
    const row:any=flowNow().timeline.find((v:AnyRec)=>v.id===id)
    if(!row)return null
    if(row.type==='receipt'){
      const vis=visibleEventsFor(c)
      const index=vis.findIndex(r=>r.eventId===row.eventId&&r.receivedAt===row.at)
      if(index>=0&&index<=pos){
        mode=0
        find=''
        choose(index)
        setTab('evidence')
      }
      return row
    }
    manualDetail=row
    notify()
    return row
  }

  function caseSummary(index:number):CaseRowSummary{
    const item=cases[index]
    const vis=visibleEventsFor(item)
    const useCursor=index===caseIndex?pos:vis.length-1
    const proj=index===caseIndex?x:project(item,useCursor)
    const flowObj=flowForCase(item.id)
    const isHistoric=index===caseIndex&&vis.length>0&&useCursor>=0&&useCursor<vis.length-1
    const asOf=isHistoric?vis[useCursor].receivedAt:demoNow
    const fp=isHistoric?projectFlow(flowSliceForVisible(flowObj,vis.slice(0,useCursor+1)),asOf):projectFlow(flowObj,asOf)
    const affected=fp.bills.filter((b:FlowBill)=>b.affected)
    const bills=affected.map((b:FlowBill)=>{
      const a=b.authorization
      const st=a?(authStatusNames[a.status]??a.status):'未回复'
      const tone:'ok'|'warn'|'bad'=a?.status==='full'?'ok':(a?.status==='refused'||a?.status==='expired')?'bad':'warn'
      return {billId:b.billId,status:st,tone}
    })
    const fullAuthCount=affected.filter((b:FlowBill)=>b.authorization?.status==='full').length
    const hasConflict=proj.conflicts.length>=2&&!(fp.manual?.current&&fp.manual.result!=='VERIFY')
    const hasMissed=Boolean(fp.tracking.exception&&fp.tracking.reassessmentRequired)
    const stale=Boolean(fp.manualStatus?.reviewRequired)
    const latestRev=fp.actions.filter(a=>a.type==='execution-review').at(-1)
    const execRec=fp.actions.filter(a=>a.type==='execution-receipt').at(-1)
    const flowStateText=(fp.stage==='CLOSED'?'已结案':(routeLabels[fp.stage]??fp.stage))+(fp.paused?' · 已暂停':'')+(stale?' · 签认需重审':'')
    let verdictCode:'STOP'|'CHECK'|'READY'='READY'
    let tone:'ok'|'warn'|'bad'='ok'
    if(fp.closed){
      verdictCode='READY';tone='ok'
    }else if(hasConflict||stale){
      verdictCode='STOP';tone='bad'
    }else if(hasMissed||fp.paused||fp.tracking.connection.state==='overdue-unverified'||(fp.stage==='04'&&fullAuthCount<affected.length)||proj.stage==='VERIFY'){
      verdictCode='CHECK';tone='warn'
    }
    let rowStatusText=status(proj)
    if(fp.closed){
      rowStatusText='已结案'
    }else if(stale){
      rowStatusText='签认需重审'
    }else if(hasConflict){
      rowStatusText='回执待核查'
    }else if(hasMissed){
      rowStatusText='接驳失约'
    }else if(fp.stage==='04'){
      if(execRec)rowStatusText='回执已登记'
      else if(latestRev?.decision?.allowed)rowStatusText='复核允许 · 待办理'
      else rowStatusText='04 场内待办'
    }
    const latestReceipt=useCursor>=0?vis[useCursor]??null:null
    const latestTimeLabel=latestReceipt?`${day(latestReceipt.receivedAt)} ${time(latestReceipt.receivedAt)}`:'—'
    let latestSummary=''
    if(fp.closed){
      latestSummary='已签收并结案'
    }else if(stale){
      latestSummary='新回执改变了箱况，原签认需重审'
    }else if(hasConflict){
      latestSummary='同号回执冲突：已装船 vs 仍在堆场'
    }else if(hasMissed){
      latestSummary='中转站确认失约，需人工重评'
    }else if(fp.stage==='04'){
      latestSummary=execRec?`已登记办理回执 ${execRec.event?.operationId??''}`:latestRev?.decision?.allowed?'复核已允许，待登记办理回执':`已签认 04 在场，授权 ${fullAuthCount}/${affected.length}`
    }else if(latestReceipt){
      latestSummary=`${names[latestReceipt.kind]??latestReceipt.kind}（${latestReceipt.source}）`
    }else{
      latestSummary='当前时点暂无回执'
    }
    const shipParts=(item.ship||'').split(' ')
    const vessel=item.vessel??shipParts.slice(0,-1).join(' ')
    const voyage=item.voyage??shipParts.at(-1)??''
    return {
      index,
      caseId:item.id,
      bookingNo:item.bookingNo??`${item.id}-BKG`,
      port:item.port,
      code:item.code,
      transfer:item.transfer,
      vessel,
      voyage,
      ship:item.ship,
      box:item.box,
      deliveryDate:String(flowObj.proposal.deliveryDate??'待定'),
      requiredBy:String(flowObj.proposal.requiredBy??'待定'),
      bills,
      fullAuthCount,
      affectedCount:affected.length,
      stage:fp.stage,
      statusText:rowStatusText,
      flowStateText,
      verdictCode,
      tone,
      closed:fp.closed,
      paused:fp.paused,
      stale,
      hasConflict,
      hasMissed,
      latestReceipt,
      latestTimeLabel,
      latestSummary,
      nextOwner:fp.nextOwner,
      receiptCount:useCursor<0?0:useCursor+1,
    }
  }

  function decisionView(){
    const history=visibleNotes()
    const last=history.at(-1)
    const same=last?.key===recordKey()
    const current=same?last.result:null
    let title=current?(current==='VERIFY'?'业务员已登记待核实':'已确认 · '+routeLabels[current]):'箱况待确认'
    let hint=current?(last.reason||'业务员已核对当前回执'):(last?'有新回执，重新核对 · ':'')+(x.stage==='VERIFY'?'两份回执不一致，请补充核实结果':'建议分流 · '+routeLabels[x.stage])
    let action=x.stage==='VERIFY'?actions.VERIFY:x.incidents.length?'核对首程装船后，查询替代接驳班次。':'请先核对箱况，确认对应处理路径。'
    if(current){
      action=current==='VERIFY'?'向相关方补查，确认后再分流。':current==='05'&&x.incidents.length?'查询替代接驳班次并核对交期。':({'02':'核对备货时间、舱位与提箱安排。','03':'向车队和工厂核实是否已装货及能否沿用原箱。','04':'向报关行核实申报、查验与放行，向码头核实移箱许可。','05':'跟进实际卸箱港、接驳安排和预计交付时间。'}as Record<string,string>)[current]
    }
    const verified=!!current&&current!=='VERIFY'
    const conflict=x.conflicts.length>0
    const missed=x.incidents.some((r:Receipt)=>r.kind==='MISSED')
    const alert=conflict&&!verified||missed?'block':verified?'done':'wait'
    let compare:Receipt[]=[]
    if(conflict&&!verified){
      title=current?'装船记录冲突 · 待核实':'装船记录冲突 · 箱况待确认'
      if(!current)hint='同一箱号收到两种相反结论，须先核实原文再人工分流'
      action='向船公司核实装船清单，向场站核对在场记录。'
      compare=x.conflicts
    }else if(missed){
      title='接驳失约 · '+title
    }else if(!verified&&!current&&x.stage!=='VERIFY'){
      hint='回执显示'+labels[x.stage]
    }
    if(verified&&conflict)hint+=' · 原始冲突已留档'

    const lastStep=['02','03','04','05','01'].indexOf(verified?current:x.stage)
    const stops=['BOOKED','PICKED','GATED','LOADED','DELIVERED']
    const phases=['订舱','提空箱','重箱进场','首程装船','交付']
    const events=stops.map(k=>x.records.findLast((r:Receipt)=>r.kind===k&&!x.conflicts.includes(r)&&r.payload.actual))
    const focus=conflict&&!verified?x.conflicts.at(-1):missed?x.incidents.findLast((r:Receipt)=>r.kind==='MISSED'):null
    const risk=conflict&&!verified?3:missed?4:-1
    if(missed)phases[4]='中转接驳'
    const state=events.map((r,j)=>j===risk?'danger':j===lastStep?'here':r&&(lastStep<0||j<lastStep)?'past':'')
    const legs=phases.map((name,j)=>{
      const kind=state[j]
      const ev=kind==='danger'?focus:kind?events[j]:null
      const text=kind==='danger'?(conflict?'有冲突':'已失约'):kind==='here'&&verified?'人工确认':ev?time(ev.occurredAt):kind==='here'?'当前':'—'
      return {name,kind,ev,text,linked:kind==='past'&&['past','here'].includes(state[j+1]??''),disabled:!ev}
    })
    return {title,hint,action,alert,compare,history,current,last,verified,conflict,missed,legs}
  }
  function flowView(){
    const p=flowNow(),seed=flowFor(),proposal=seed.proposal
    const latestReview=latestFlowAction('execution-review'),receiptAction=latestFlowAction('execution-receipt')
    const allReviews=p.actions.filter((a:FlowAction)=>a.type==='execution-review')
    const affectedBills=p.bills.filter((b:AnyRec)=>b.affected)
    const fullBills=affectedBills.filter((b:AnyRec)=>b.authorization?.status==='full').length,affected=affectedBills.length
    const manualState=p.manualStatus?.state
    const manualText=p.manual?(routeLabels[p.manual.result]??p.manual.result)+(p.manual.reviewRequired?' · 需重审':p.manual.current?'':manualState==='pending'?' · 待核实':' · 无效'):'未确认'
    const manualPhase=!p.manual?'wait':p.manual.current?'ok':manualState==='pending'?'wait':'bad'
    const closeText=p.closed?'已结案':'未结案'
    const flowStateText=(p.stage==='CLOSED'?'已结案':(routeLabels[p.stage]??p.stage))+(p.paused?' · 已暂停':'')+(p.manualStatus?.reviewRequired?' · 签认需重审':'')
    const flowTone=p.closed?'ok':(p.manualStatus?.reviewRequired||p.tracking.reassessmentRequired||p.stage==='VERIFY')?'bad':p.paused?'warn':'ok'
    const phases=[
      {name:'候选',value:routeLabels[x.stage]??x.stage,tone:x.stage==='VERIFY'?'wait':''},
      {name:'客服确认',value:manualText,tone:manualPhase},
      {name:'客户授权',value:fullBills+'/'+affected,tone:fullBills===affected&&affected?'ok':'wait'},
      {name:'执行复核',value:latestReview?(latestReview.decision?.allowed?'允许':'阻断'):'未复核',tone:latestReview?(latestReview.decision?.allowed?'ok':'bad'):'wait'},
      {name:'办理回执',value:receiptAction?'已登记':'未登记',tone:receiptAction?'ok':'wait'},
      {name:'结案',value:closeText,tone:p.closed?'ok':'wait'}
    ]
    const reviewIndex=latestReview?p.actions.indexOf(latestReview):-1
    const authAfterReview=reviewIndex>=0&&p.actions.some((a:FlowAction,i:number)=>i>reviewIndex&&a.type==='manual-authorization')
    const reviewMissing=latestReview&&!latestReview.decision?.allowed&&!authAfterReview?[...(latestReview.decision?.reasons??[]),...(latestReview.decision?.missingEvidence??[])]:[]
    const blocks=p.closed?[]:[...p.blockers,...reviewMissing].filter((v:string,i:number,a:string[])=>a.indexOf(v)===i)
    const can=p.closed?'已结案，当前只读，可回放或导出记录。':p.stage==='04'?'可以先询价、补证、联系客户；移箱或正式办理要等授权、许可、报价和舱位复核通过。':p.stage==='05'?'继续在途跟进，收齐签收单和各票费用授权后再结案。':'先查清箱况再定路径，系统推测不算最终事实。'
    const inFive=p.stage==='05'||p.closed
    const reviewText=latestReview?(latestReview.decision?.allowed?'允许办理':'阻断：'+(latestReview.decision?.reasons??[]).slice(0,2).join('；')):'尚未复核'
    const reviewCls=latestReview?(latestReview.decision?.allowed?'ok':'bad'):'warn'
    const billRows=affectedBills.map((b:FlowBill)=>{
      const a=b.authorization
      const st=a?(authStatusNames[a.status]??a.status):'未回复'
      const cls=a?.status==='full'?'ok':(a?.status==='refused'||a?.status==='expired')?'bad':'warn'
      const extra=a?.status==='partial'?'（仅 '+(a.agreed||[]).map((k:string)=>agreedNames[k]??k).join('/')+'）':''
      const agreed=a?.agreed??[]
      return {
        billId:b.billId,
        status:st+extra,
        rawStatus:a?.status??'pending',
        agreed,
        tone:cls,
        sourceText:a?.source?.text??'',
        sourceAt:a?.source?.at??''
      }
    })
    const permitChips=Object.entries(proposal.permits).map(([k,v])=>({
      key:k,label:permitNames[k]+':'+(v.state==='verified'?'已核实':v.state==='failed'?'未通过':'待核实'),tone:v.state==='verified'?'ok':v.state==='failed'?'bad':'warn'
    }))
    const milestones=p.tracking.milestones.map((m)=>({...m,stateText:milestoneStateText[m.state]??m.state,planned:m.plannedAt?day(m.plannedAt)+' '+time(m.plannedAt):'—',actual:m.actualAt?day(m.actualAt)+' '+time(m.actualAt):'—'}))
    const visibility={
      authBtn:!p.closed&&['04','05'].includes(p.stage),
      executeBtn:!p.closed&&p.stage==='04',
      receiptBtn:!p.closed&&!!(latestReview?.decision?.allowed)&&!receiptAction,
      evidenceBtn:!p.closed,
      pauseBtn:!p.closed&&inFive&&!p.paused,
      resumeBtn:!p.closed&&p.paused,
      reassessBtn:!p.closed&&p.tracking.reassessmentRequired,
      closeBtn:!p.closed&&inFive
    }
    const canCloseReady=inFive&&!p.closed&&!!p.tracking.signEvidenceId&&fullBills===affected&&affected>0&&!p.manualStatus?.reviewRequired&&!p.tracking.reassessmentRequired
    let primaryAction=''
    let primaryTone='default'
    let hint=''
    if(p.closed){
      hint='案件已结案，当前只读，可回放记录或导出。'
    }else if(p.paused){
      primaryAction='resumeBtn';primaryTone='default';hint='已暂停，拿到书面确认后点「恢复」。'
    }else if(p.tracking.reassessmentRequired){
      primaryAction='reassessBtn';primaryTone='danger';hint='已确认接驳失约，先完成「失约后重评」再继续。'
    }else if(p.manualStatus?.reviewRequired){
      primaryAction='';primaryTone='default';hint='新回执改变了箱况，点「核对箱况」重新签认。'
    }else if(p.stage==='04'){
      if(fullBills<affected){primaryAction='authBtn';hint='先逐票补齐客户授权（当前 '+fullBills+'/'+affected+'），再做复核。'}
      else if(!latestReview?.decision?.allowed){primaryAction='executeBtn';hint='授权与许可已齐，点「复核办理条件」核验门槛。'}
      else if(!receiptAction){primaryAction='receiptBtn';primaryTone='ok';hint='复核已放行，办理完成后登记实际操作号。'}
      else{primaryAction='evidenceBtn';hint='回执已登记，收到装船凭证后补录进入在途跟踪。'}
    }else if(inFive){
      if(canCloseReady){primaryAction='closeBtn';primaryTone='ok';hint='签收单和费用授权已齐，可以提交结案核对。'}
      else if(fullBills<affected){primaryAction='authBtn';hint='继续在途跟进，结案前需补齐签收单和客户费用授权。'}
      else{primaryAction='evidenceBtn';hint='收到到港、放行、送达或签收凭证后补录留痕。'}
    }else{
      primaryAction=''
      hint='先核对箱况定路径，或补录外部回执。'
    }
    const timeline=p.timeline.map((row:AnyRec)=>{
      const kind=row.type==='receipt'?(names[row.kind]??row.kind):timelineTypeName[row.type]??row.type
      return {...row,kindLabel:kind,textLabel:inspectionText(row),actorLabel:row.actor??row.source??'',timeLabel:day(row.at)+' '+time(row.at)}
    })
    return {p,proposal,latestReview,allReviews,receiptAction,affectedBills,fullBills,affected,manualText,flowStateText,flowTone,phases,blocks,can,inFive,reviewText,reviewCls,billRows,permitChips,milestones,visibility,canCloseReady,primaryAction,primaryTone,hint,timeline,milestoneStateText,permitNames,spaceNames,agreedNames,authStatusNames}
  }
  function evidenceRows(){
    const groups:[string,string,(r:Receipt)=>boolean][]=[['list','全部记录',()=>true],['history','迟到回执',r=>note(r)==='迟到回执'],['copy','重复回执',r=>note(r)==='重复回执'],['alert','同号冲突',r=>note(r)==='同号冲突']]
    const q=find.trim().toLowerCase()
    const result=rows().map((r,i)=>({r,i})).filter(({r})=>groups[mode][2](r)&&[r.eventId,names[r.kind],r.source,r.payload.text,note(r),time(r.occurredAt),time(r.receivedAt)].join(' ').toLowerCase().includes(q))
    const field=byActual?'occurredAt':'receivedAt'
    result.sort((l,b)=>stamp((b.r as AnyRec)[field])-stamp((l.r as AnyRec)[field])||b.i-l.i)
    return {groups,result,q,activeTag:mode>0?groups[mode][1]:q?'搜索「'+q+'」':''}
  }
  function detailView(){
    const vis=visibleEventsFor(c)
    const a=selected>=0?vis[selected]:undefined
    if(!a)return {selected:null as Receipt|null,rows:[] as Receipt[],note:'暂无回执',isCurrent:true}
    const e=x.conflicts.includes(a)?x.conflicts:[a]
    return {selected:a,rows:e,note:note(a),isCurrent:note(a)==='已接收'}
  }
  function exportPayload(){
    const fp=flowNow()
    return {version:'S01-R04',flowVersion:'T005-R01',demoNow,asOf:cursorTime(),visit,observations:observations.filter(o=>o.caseId===c.id&&o.receiptCount<=(pos<0?0:pos+1)),receipts:rows(),manual:visibleNotes().map(({key,...v})=>v),flow:{stage:fp.stage,closed:fp.closed,paused:fp.paused,nextOwner:fp.nextOwner,blockers:fp.blockers,tracking:fp.tracking,bills:fp.bills,executions:fp.executions,manual:fp.manual,manualStatus:fp.manualStatus,timeline:fp.timeline}}
  }

  // Hydrate persisted demo state if present; otherwise start cleanly on MSC list (all rows collapsed).
  if(!hydrateFromStorage()){
    caseIndex=Math.min(1,cases.length-1)
    c=cases[caseIndex]
    expandedCaseId=null
    pos=selected=visibleEventsFor(c).length-1
    x=project(c,pos)
    openedAt=performanceNow()
  }

  return {
    subscribe,getVersion,
    get demoNow(){return demoNow},get caseIndex(){return caseIndex},get cases(){return cases},get c(){return c},get expandedCaseId(){return expandedCaseId},get pos(){return pos},get x(){return x},get selected(){return selected},get mode(){return mode},get byActual(){return byActual},get find(){return find},get activeTab(){return activeTab},get theme(){return theme},get playing(){return timer!==null},get journal(){return journal},get observations(){return observations},get visit(){return visit},get answers(){return answers},get reason(){return reason},get routeOpen(){return routeOpen},get routeError(){return routeError},get policyFacts(){return policyFacts},get flowMode(){return flowMode},get flowOpen(){return flowOpen},get flowError(){return flowError},get flowNote(){return flowNote},get flowCheck(){return flowCheck},get flowKind(){return flowKind},get flowOccur(){return flowOccur},get flowBill(){return flowBill},get manualDetail(){return manualDetail},get hasPersistedState(){return persistedDirty},
    visibleEvents,visibleEventsFor,project,status,note,rows,stop,logStep,recordKey,visibleNotes,flowFor,cursorTime,flowNow,flowKey,latestFlowAction,previewRoute,policyKeys,caseSummary,
    setDemoNow,resetDemoNow,openCase,toggleExpand,collapseCase,seek,seekAndStop,choose,inspectReceipt,filterRows,updateFind,clearFind,toggleSort,togglePlay,setTab,setTheme,toggleTheme,resetDemo,
    openRoute,cancelRoute,updateAnswer,updateReason,updatePolicyFact,submitRoute,
    evidenceOptions,openFlow,cancelFlow,updateFlowField,submitFlow,inspectionText,inspectFlowItem,decisionView,flowView,evidenceRows,detailView,exportPayload
  }
}

export type CaseController = ReturnType<typeof createCaseController>
