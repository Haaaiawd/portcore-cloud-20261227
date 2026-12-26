import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {decide} from '../src/policy.ts'
export const tasks=JSON.parse(read(new URL('tasks.json',import.meta.url)))
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function requireOK(x,label){if(!x)throw Error('检查未通过 · '+label)}
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=400
const shape=(x,s)=>x&&Object.keys(x).sort().join(' ' )===s.split(' ').sort().join(' ')
export function verify(r){
 const id=r?.id
 requireOK(typeof id==='string'&&Object.hasOwn(tasks,id)&&shape(r,'id all any hold resume tests'),id+' 字段')
 requireOK(Array.isArray(r.all)&&r.all.length&&Array.isArray(r.any)&&str(r.hold)&&str(r.resume),id+' 条件或恢复')
 const fields=[...r.all,...r.any]
 requireOK(fields.length<=10&&new Set(fields).size===fields.length&&fields.every(k=>str(k)&&k.length<=48&&!['__proto__','prototype','constructor'].includes(k)),id+' 条件名')
 requireOK(Array.isArray(r.tests)&&r.tests.length>=3&&r.tests.length<=20,id+' 样例数')
 const seen=new Set()
 for(const t of r.tests){
  requireOK(shape(t,'facts expected')&&t.facts&&typeof t.facts==='object'&&!Array.isArray(t.facts)&&Object.entries(t.facts).every(([k,v])=>fields.includes(k)&&[true,false,null].includes(v)),id+' 样例输入')
  const result=decide(r,t.facts)
  requireOK(result.status===t.expected,id+' 预期 '+t.expected+' 实际 '+result.status)
  seen.add(t.expected)
 }
 requireOK(seen.size===3,id+' 需覆盖 READY STOP CHECK')
 return r
}
export function collect(packs){
 requireOK(Array.isArray(packs)&&packs.length===1,'仅接收一个完整 ZIP')
 const rules={}
 for(const {doc,note} of packs){
  requireOK(typeof note==='string'&&note.trim()&&shape(doc,'schema owner rules')&&doc.schema==='PortCore.rules.v2'&&str(doc.owner)&&Array.isArray(doc.rules),'版本或署名')
  const want=Object.keys(tasks)
  const got=doc.rules.map(x=>x?.id)
  const absent=want.filter(id=>!got.includes(id))
  requireOK(!absent.length,'缺少 '+absent.join('、'))
  requireOK(got.length===want.length,'编号重复或超出范围')
  for(const r of doc.rules)rules[r.id]=verify(r)
 }
 const missing=Object.keys(tasks).filter(i=>!rules[i])
 return {rules,missing,hash:digest({tasks,packs,engine:read(new URL('../src/policy.ts',import.meta.url),'utf8')})}
}
export function authorize(file,hash,reviewer){
 const packs=JSON.parse(read(file,'utf8'))
 const result=collect(packs)
 requireOK(result.hash===hash&&str(reviewer),'请确认完整摘要及复核人')
 return {...result,reviewer}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const packs=JSON.parse(read(0,'utf8'))
 const {rules,missing,hash}=collect(packs)
 requireOK(process.argv[2]?.endsWith('.json'),'目标为新 JSON')
 write(process.argv[2],JSON.stringify(packs,null,2),{flag:'wx'})
 for(const r of Object.values(rules)) console.log(r.id,tasks[r.id].action,'全部',r.all.join('、'),'任选其一',r.any.join('、')||'无','暂停',r.hold,'恢复',r.resume)
 console.log('已收',Object.keys(rules).length,'未收',missing.join()||'无','版本',hash)
}
