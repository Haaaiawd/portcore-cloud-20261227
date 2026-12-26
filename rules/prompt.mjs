export function generate(tasks,brief){
function rows(){return Object.entries(tasks)}
function promptText(){
 const first=rows()[0][0]
 const sample={schema:'PortCore.rules.v2',owner:'填写代号',rules:[{id:first,all:['凭证已核实'],any:[],hold:'待核时暂停该动作，可继续查证',resume:'业务员补录原始回执后重核',tests:[true,false,null].map((v,i)=>({facts:{凭证已核实:v},expected:['READY','STOP','CHECK'][i]}))}]}
 return brief+JSON.stringify(sample,null,2)+'\n\n## 全部业务规则，共 '+rows().length+' 项，文件名 PortCore-Rules.zip\n'+rows().map(([id,t])=>'\n### '+id+' '+t.title+' · '+t.reference+'\n动作　'+t.action+'\n研究问题　'+t.question+'\n情境　'+t.scene+'\n团队口径　'+t.basis).join('\n')
}
return promptText()
}
