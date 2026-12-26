import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
mkdirSync('dist',{recursive:true})
const events=stripTypeScriptTypes(readFileSync('src/events.ts','utf8')).replaceAll('export function','function')
const decision=stripTypeScriptTypes(readFileSync('src/confirmation.ts','utf8')).replaceAll('export function','function')
const cases=JSON.stringify(JSON.parse(readFileSync('fixtures/cases.json','utf8'))).replaceAll('<','\\u003c')
import * as icons from '@lucide/icons'
function icon(_,name) {
 const data=icons[name]
 if(!data)throw Error('Missing icon '+name)
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+data.node.map(([tag,props])=>'<'+tag+' '+Object.entries(props).filter(([k])=>k!=='key').map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}
const css=readFileSync('node_modules/basecoat-css/dist/basecoat-mira.cdn.min.css','utf8')
const font=readFileSync('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2').toString('base64')
const notices=['basecoat-css/LICENSE.md','@lucide/icons/LICENSE','@fontsource-variable/geist/LICENSE'].map(f=>readFileSync('node_modules/'+f,'utf8')).join('\n')
const view=readFileSync('src/case.html','utf8').replace(/@([A-Z][a-zA-Z0-9]*)/g,icon).replace('/*BASE*/',()=>css).replace('/*FONT*/',()=>font)+'\n<!--'+notices+'-->'
const args=process.argv.slice(2)
let pack=null
if(args.length){
 if(args.length!==3)throw Error('Provide candidate, digest and reviewer')
 const {authorize}=await import('./rules/check.mjs')
 pack=authorize(...args)
 if(!pack.rules.A5)throw Error('Case view requires A5')
}
const code=stripTypeScriptTypes(readFileSync('src/policy.ts','utf8')).replaceAll('export function','function')
const policy=code+'\nconst policyPack='+JSON.stringify(pack).replaceAll('<','\\u003c')+';\n'+readFileSync('src/policy-view.js','utf8')
writeFileSync(pack?'dist/Case-'+pack.hash+'.html':'dist/Case.html',view.replace('/*POLICY*/',()=>policy).replace('/*EVENTS*/',()=>events+'\n'+decision).replace('/*CASES*/',()=>cases))
