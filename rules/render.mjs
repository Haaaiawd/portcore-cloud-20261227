import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {generate} from './prompt.mjs'
const js=v=>JSON.stringify(v).replaceAll('<','\\u003c')
const tasks=JSON.parse(read('rules/tasks.json','utf8'))
const fullTask=generate(tasks,read('rules/brief.md','utf8'))
const s=read('rules/page.html','utf8').replace('/*DATA*/',()=> 'const tasks='+js(tasks)+'\nconst fullTask='+js(fullTask))
write('rules/PortCore-Tasks.html',s)
write('rules/PortCore-Rulebook.md',fullTask)
