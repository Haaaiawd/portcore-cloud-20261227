// Page 04 fixture. Amounts are whole CNY, dates refer to January 2027.
type Choice = 0 | 1
type Input = {
  v:number; plan:Choice; fee:number; limit:number; due:number
  hold:number; space:number; unknown:number; lost?:Choice|null; done:boolean
  auth:null|{v:number; plan:Choice; amount:number|null; full:boolean}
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
