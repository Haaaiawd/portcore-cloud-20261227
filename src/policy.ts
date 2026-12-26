export type Rule = {id:string, all:string[], any:string[], hold:string, resume:string}
export type Facts = Record<string,boolean|null>
export function decide(rule:Rule|undefined,facts:Facts){
 if(!rule || !rule.all.length)return {status:'CHECK',missing:['未配置规则'],failed:[]}
 const failed:string[]=[], missing:string[]=[]
 const read=(k:string)=>Object.hasOwn(facts,k)?facts[k]:null
 for(const k of rule.all){
  if(read(k)===false)failed.push(k)
  else if(read(k)!==true)missing.push(k)
 }
 if(rule.any.length&&!rule.any.some(k=>read(k)===true)){
  const group=rule.any.join(' 或 ')
  if(rule.any.every(k=>read(k)===false))failed.push(group)
  else missing.push(group)
 }
 return {status:failed.length?'STOP':missing.length?'CHECK':'READY',missing,failed}
}
