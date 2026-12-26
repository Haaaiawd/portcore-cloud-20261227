import {authorize,tasks} from './check.mjs'
import {writeFileSync as write} from 'node:fs'
const [file,hash,reviewer]=process.argv.slice(2)
const result=authorize(file,hash,reviewer)
const out='dist/approved-'+hash+'.json'
write(out,JSON.stringify({schema:'PortCore.approved.v2',...result,actions:Object.fromEntries(Object.keys(result.rules).map(id=>[id,tasks[id].action]))},null,2),{flag:'wx'})
console.log(out)
