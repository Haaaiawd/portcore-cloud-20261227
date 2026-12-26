// Page 04 fixture. Amounts are whole CNY, dates refer to January 2027.
import {route as manualRoute} from './confirmation.ts'
type Choice = 0 | 1
type Input = {
  v:number; plan:Choice; fee:number; limit:number; due:number
  hold:number; space:number; unknown:number; lost?:Choice|null; done:boolean
  auth:null|{v:number; plan:Choice; amount:number|null; full:boolean}
}

export type Verification={state:'verified'|'pending'|'missing'|'failed';evidenceId:string|null}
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
export type ExecutionEvent=
 {type:'receipt';operationId:string;requestKey:string;receiptId:string;at:string;evidenceId:string;planVersion:number}|
 {type:'correction';operationId:string;corrects:string;receiptId:string;at:string;evidenceId:string;note:string;planVersion:number}|
 {type:'restoration';operationId:string;restores:string;receiptId:string;at:string;evidenceId:string;note:string;planVersion:number}
export type ExecutionSnapshot={
 caseId:string;boxId:string|null;asOf:string
 replay:{stage:string;revision:number;evidenceIds:string[]}
 manual:ExecutionManual|null;proposal:ExecutionProposal
 bills:{billId:string;affected:boolean;authorization:BillAuthorization|null}[]
 executions:ExecutionEvent[]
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
 const row=requireObject(x,label,keys)
 text(row.type,label+' 类型')
 text(row.operationId,label+' 操作号')
 text(row.receiptId,label+' 回执号')
 dateTime(row.at,label+' 时间')
 text(row.evidenceId,label+' 证据')
 integer(row.planVersion,label+' 方案版本')
 if(row.type==='receipt'){
  text(row.requestKey,label+' 幂等键')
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
 const s=requireObject(snapshot,'snapshot',['caseId','boxId','asOf','replay','manual','proposal','bills','executions'])
 text(s.caseId,'snapshot.caseId')
 text(s.boxId,'snapshot.boxId',true)
 dateTime(s.asOf,'snapshot.asOf')
 const replay=requireObject(s.replay,'snapshot.replay',['stage','revision','evidenceIds'])
 text(replay.stage,'snapshot.replay.stage')
 integer(replay.revision,'snapshot.replay.revision')
 list(replay.evidenceIds,'snapshot.replay.evidenceIds')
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
   const receiptKey=event.requestKey+'\n'+event.planVersion
   if(receiptKeys.has(receiptKey))bad('snapshot.executions 重复幂等键')
   receiptKeys.add(receiptKey)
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
 }else if(manual.result!=='04'){
  pass=false
  out.reason('人工分流未确认 04 路径')
  out.missing('进入 04 的人工确认')
 }else{
  const path=manual.path
  const recomputed=manualRoute(path[2]??null,path[1]??null,path[0]??null)
  if(recomputed!==manual.result){
   pass=false
   out.reason('人工分流记录与结论不一致')
   out.missing('一致的人工分流记录')
  }
  let incomplete=false
  const evidenceSet=new Set(snapshot.replay.evidenceIds)
  for(let i=0;i<path.length;i++){
   if(!manual.evidenceIds[i]){
    incomplete=true
    out.missing('H0'+(i+1)+' 分流结论证据')
   }else if(!evidenceSet.has(manual.evidenceIds[i])){
    incomplete=true
    out.missing('H0'+(i+1)+' 分流结论有效证据')
   }
  }
  if(incomplete){
   pass=false
   out.reason('人工分流结论缺少证据')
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
 for(const key of permitKeys){
  const row=snapshot.proposal.permits[key],[label,need]=permitLabels[key]
  if(row.state==='verified'&&row.evidenceId){
   result[key]='pass';continue
  }
  result[key]='fail'
  if(row.state==='verified'&&!row.evidenceId){
   out.reason(label+'缺少有效证据');out.missing(need)
  }else if(row.state==='failed'){
   if(row.evidenceId)out.reason(label+'未通过（证据 '+row.evidenceId+'）')
   else{out.reason(label+'否定结论缺少证据');out.missing(label+'否定依据')}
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
 const prior=r.type==='execute'?usableExecutions.find((x:any)=>x.type==='receipt'&&x.requestKey===r.key&&x.planVersion===s.proposal.version):null
 if(prior)return{
  allowed:false,
  reasons:['重复提交：首次操作号 '+prior.operationId+' 已办理，未重复办理',...out.reasons],
  missingEvidence:out.missingEvidence,
  operationId:prior.operationId,
  duplicate:true,
  checks:blankChecks('not-evaluated')
 }
 const checks=manualCheck(s,out)
 const knownBills=new Set(s.bills.map((bill:any)=>bill.billId))
 const unknownBills=r.billIds.filter((id:string)=>!knownBills.has(id))
 if(r.type==='prepare'){
  if(unknownBills.length){
   out.reason('请求票号不在案件范围：'+unknownBills.join('、'))
   out.missing('正确受影响票号')
  }
  checks.version='not-required'
  checks.quote='not-required'
  checks.space='not-required'
  checks.authorization='not-required'
  for(const key of permitKeys)checks.permits[key]='not-required'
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
 if(s.executions.some((x:any)=>afterSnapshot(x.at,s.asOf as string)))bad('snapshot.executions 时间晚于快照时间')
 if(afterSnapshot(row.at,s.asOf as string))bad('execution event 时间晚于快照时间，不能记录未来回执')
 if(s.executions.some((x:any)=>x.operationId===row.operationId))bad('execution event 重复操作号')
 if(row.type==='receipt'&&s.executions.some((x:any)=>x.type==='receipt'&&x.requestKey===row.requestKey&&x.planVersion===row.planVersion))bad('execution event 重复幂等键')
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
