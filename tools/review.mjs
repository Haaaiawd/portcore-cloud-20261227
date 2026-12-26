import {readFileSync} from 'node:fs'
const load=f=>JSON.parse(readFileSync('.skeinn/'+f+'.json','utf8'))
const stages=load('reviews'), tasks=load('tasks').tasks
if(stages.length!==6)throw Error('Missing stages')
for(const [i,s] of stages.entries()){
 if(s.stage!==i || s.task!==(i===5?null:'TASK-00'+(i+2)))throw Error('Stage sequence')
 if(i&&tasks.find(t=>t.id===stages[i-1].task)?.status!=='done'){
  console.log('先完成并展示 '+stages[i-1].task);process.exit(0)
 }
 if(s.status!=='approved'||['artifact','discussion','evidence','userQuote','time'].some(k=>!s[k]?.trim())){
  console.log('停在 0'+i+'，展示并讨论，等待用户确认。');process.exit(0)
 }
 if(s.task&&tasks.find(t=>t.id===s.task)?.status!=='done'){
  console.log('本轮仅允许 '+s.task);process.exit(0)
 }
}
console.log('最终讨论完成')
