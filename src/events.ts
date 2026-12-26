type Receipt = {
 caseId:string, source:string, eventId:string, kind:string, receivedAt:string, occurredAt:string,
 boxId?:string|null, billId?:string, payload:Record<string,unknown>
}
type Scope = {caseId?:string,boxId?:string}
const stages=new Map([['BOOKED','02'],['PICKED','03'],['GATED','04'],['LOADED','05'],['DELIVERED','01']])
function stamp(s:string){
 if(typeof s!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(s)||!Number.isFinite(Date.parse(s)))throw Error('BAD_INPUT: timestamp')
 return Date.parse(s)
}
function canonical(v:unknown):string {
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 if(v&&typeof v==='object')return '{'+Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}'
 return JSON.stringify(v)
}
export function replay(events:Receipt[],asOf:string,scope:Scope={}){
 const cutoff=stamp(asOf)
 const visible=events.filter(x=>(!scope.caseId||x.caseId===scope.caseId)&&stamp(x.receivedAt)<=cutoff)
 if(new Set(visible.map(x=>x.caseId)).size>1)throw Error('BAD_INPUT: select case')
 const boxes=new Set(visible.map(x=>x.boxId).filter(Boolean))
 if(!scope.boxId&&boxes.size>1)throw Error('BAD_INPUT: select box')
 const key=(x:Receipt)=>JSON.stringify([x.caseId,x.source,x.eventId])
 const unique:Receipt[]=[],seen=new Map<string,Set<string>>(),conflictKeys=new Set<string>()
 for(const x of visible.sort((a,b)=>stamp(a.receivedAt)-stamp(b.receivedAt)||key(a).localeCompare(key(b)))){
  if(!x.caseId||!x.eventId||!x.source||!x.kind||!x.payload||typeof x.payload!=='object'||stamp(x.occurredAt)>stamp(x.receivedAt))throw Error('BAD_INPUT: receipt')
  const {receivedAt,...body}=x,hash=canonical(body),id=key(x)
  const versions=seen.get(id)??new Set<string>()
  if(versions.has(hash))continue
  if(versions.size)conflictKeys.add(id)
  versions.add(hash);seen.set(id,versions);unique.push(x)
 }
 const inScope=(x:Receipt)=>!scope.boxId||!x.boxId||x.boxId===scope.boxId
 const records=unique.filter(inScope),ids=new Set(records.map(key))
 const conflicts=new Set(unique.filter(x=>ids.has(key(x))&&conflictKeys.has(key(x))))
 const facts=records.filter(x=>x.payload.actual===true&&stages.has(x.kind)&&(x.boxId||x.kind==='BOOKED'))
 const times=new Map<number,Receipt>()
 for(const x of facts){
  const t=stamp(x.occurredAt),prev=times.get(t)
  if(prev&&prev.kind!==x.kind){conflicts.add(prev);conflicts.add(x)}
  times.set(t,x)
 }
 const current=conflicts.size?null:facts.sort((a,b)=>stamp(b.occurredAt)-stamp(a.occurredAt))[0]??null
 const stage=current?stages.get(current.kind):'VERIFY'
 const bills:Record<string,Receipt[]>=Object.create(null)
 for(const x of records)if(x.billId&&x.kind==='REPLY')(bills[x.billId]??=[]).push(x)
 const incidents=records.filter(x=>['MISSED','ROLLED'].includes(x.kind)&&x.payload.actual===true)
 return {stage,current,records,revision:records.length,incidents,bills,conflicts:[...conflicts],
  pending:!current?['VERIFY']:incidents.length?['REVIEW']:[],evidenceIds:records.map(key)}
}
