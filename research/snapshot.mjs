import {readFileSync as read, writeFileSync as write, mkdirSync,copyFileSync as copy} from 'node:fs'
import {createHash} from 'node:crypto'
import {replay} from '../src/events.ts'
const id=process.argv[2]
if(!/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(id))throw Error('Use a new run ID such as S01-R02')
const dir='research/runs/'+id+'/'
const cases=JSON.parse(read('fixtures/cases.json','utf8'))
const states=cases.flatMap(c=>c.events.map(e=>{
 const a=replay(c.events,e.receivedAt,{caseId:c.id,boxId:c.box})
 return {caseId:c.id,asOf:e.receivedAt,candidate:a.stage,unique:a.revision,conflicts:a.conflicts.length,incidents:a.incidents.length,evidence:a.evidenceIds}
}))
const files=['src/core.ts','src/confirmation.ts','src/events.ts','src/case.html','dist/Case.html','build.mjs','fixtures/cases.json','package-lock.json','eval/gates-result.json','docs/Human-Checks.md','docs/PortCore-Flow.drawio','rules/PortCore-Tasks.html','rules/PortCore-Rulebook.md','rules/tasks.json','src/policy.ts','src/policy-view.js','rules/check.mjs','rules/receive.py','rules/activate.mjs','docs/Fit.md','research/fit.csv','research/Design.svg','test/screen.mjs','docs/Flow-1224.md','docs/Workflow-Audit.md']
const manifest={id,recordedAt:new Date().toISOString(),node:process.version,source:'simulated receipts; cached rule results, run eval/gates.mjs before capture',sha256:Object.fromEntries(files.map(f=>[f,createHash('sha256').update(read(f)).digest('hex')]))}
mkdirSync('research/runs',{recursive:true})
mkdirSync(dir)
for(const f of ['trials.csv','decisions.csv'])copy('research/'+f,dir+f)
copy('fixtures/cases.json',dir+'fixture.json')
copy('eval/gates-result.json',dir+'rules.json')
write(dir+'replay.json',JSON.stringify(states,null,2))
write(dir+'manifest.json',JSON.stringify(manifest,null,2))
console.log(id,states.length,'receipt snapshots')
