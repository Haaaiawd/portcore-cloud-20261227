import {readFileSync as read, writeFileSync as write} from 'node:fs'
const load=f=>read('eval/'+f,'utf8').replace(/^\uFEFF/,'')
const gates=JSON.parse(load('gates-result.json'))
write('eval/Review.html',load('score.template').replace('__GATES__',()=>JSON.stringify({...gates,rows:gates.rows.map(({name,expected,actual})=>({name,expected,actual}))})))
