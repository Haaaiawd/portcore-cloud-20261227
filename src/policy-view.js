const panel=document.createElement('div')
const chosen=policyPack?.rules.A5
if(chosen){
 $('reason').before(panel)
 for(const [keys,caption] of [[chosen.all,'全部核实'],[chosen.any,'至少核实一项']]){
  if(!keys.length)continue
  const head=document.createElement('strong');head.textContent=caption;panel.append(head)
  for(const key of keys){
   const label=document.createElement('label'),select=document.createElement('select')
   label.style.cssText='display:flex;justify-content:space-between;margin:6px 0;gap:8px'
   label.textContent=key;select.dataset.fact=key
   for(const [value,title] of [['','待核实'],['Y','是'],['N','否']])select.add(new Option(title,value))
   select.onchange=previewRoute;label.append(select);panel.append(label)
  }
 }
}
function applyPolicy(v){
 if(!chosen)return v
 const facts=Object.fromEntries([...panel.querySelectorAll('select')].map(s=>[s.dataset.fact,s.value===''?null:s.value==='Y']))
 const result=decide(chosen,facts)
 v.policy={hash:policyPack.hash,reviewer:policyPack.reviewer,id:'A5',facts,...result}
 if(v.result!=='VERIFY'&&result.status!=='READY'){
  v.result='VERIFY'
  if(!v.reason)v.error='请补充待查事项和联系对象'
  v.hint=chosen.hold+' · '+chosen.resume
 }
 return v
}