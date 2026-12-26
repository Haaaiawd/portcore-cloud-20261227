export function route(picked:boolean|null, gated:boolean|null, loaded:boolean|null) {
  if (loaded === true) return '05'
  if (loaded !== false || gated == null) return 'VERIFY'
  if (gated) return '04'
  if (picked == null) return 'VERIFY'
  return picked ? '03' : '02'
}
type Answer = boolean|null
export function suggested(stage:string):Answer[] {
 switch(stage){
  case '05': return [true]
  case '04': return [false,true]
  case '03': return [false,false,true]
  case '02': return [false,false,false]
  default: return [null]
 }
}
export function reviewRoute(candidate:string,answers:Answer[],note:string) {
 const path:Answer[]=[]
 for(let i=0;i<3;i++){
  const a=answers[i]
  path.push(typeof a==='boolean'?a:null)
  if(a!==false)break
 }
 const result=route(path[2]??null,path[1]??null,path[0])
 const reason=note.trim()
 const changed=result!==candidate || candidate==='VERIFY'
 const error=(changed||result==='VERIFY')&&!reason
   ?(result==='VERIFY'?'请填写待查事项和联系对象':'请写明核实对象与改判依据'):''
 return {path,result,reason,error}
}
