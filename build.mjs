import {existsSync,readFileSync,writeFileSync,mkdirSync,rmSync,readdirSync,statSync} from 'node:fs'
import path from 'node:path'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {viteSingleFile} from 'vite-plugin-singlefile'

mkdirSync('dist',{recursive:true})
const args=process.argv.slice(2)
let pack=null
if(args.length){
  if(args.length!==3)throw Error('Provide candidate, digest and reviewer')
  const {authorize}=await import('./rules/check.mjs')
  pack=authorize(...args)
  if(!pack.rules.A5)throw Error('Case view requires A5')
}
const root=process.cwd()
const outDir=path.join(root,'dist','.vite-build')
const defineValue=JSON.stringify(pack).replaceAll('<','\\u003c')
await build({
  root,
  configFile:false,
  logLevel:'warn',
  plugins:[react(),tailwindcss(),viteSingleFile()],
  resolve:{alias:{'@':path.resolve(root,'src'),'#kernel/core':path.resolve(root,'src/core.ts'),'#kernel/flow':path.resolve(root,'src/flow.ts')}},
  define:{__PORTCORE_POLICY_PACK__:defineValue},
  build:{
    outDir,
    emptyOutDir:true,
    assetsInlineLimit:100_000_000,
    chunkSizeWarningLimit:4_000,
    rollupOptions:{input:path.resolve(root,'src/case.html')},
  },
})
function findHtml(dir){
  for(const name of readdirSync(dir)){
    const file=path.join(dir,name)
    if(statSync(file).isDirectory()){
      const found=findHtml(file)
      if(found)return found
    }else if(name.endsWith('.html'))return file
  }
  return null
}
const generated=findHtml(outDir)
if(!generated)throw Error('Vite did not emit HTML')
const notices=[
  '@fontsource-variable/geist/LICENSE',
  'lucide-react/LICENSE',
  'react/LICENSE',
  'react-dom/LICENSE',
  'radix-ui/LICENSE',
].map(f=>path.join(root,'node_modules',f)).filter(existsSync).map(f=>readFileSync(f,'utf8')).join('\n')
const html=readFileSync(generated,'utf8')+(notices?'\n<!--'+notices+'-->':'')
writeFileSync(pack?'dist/Case-'+pack.hash+'.html':'dist/Case.html',html)
rmSync(outDir,{recursive:true,force:true})
console.log(pack?'dist/Case-'+pack.hash+'.html':'dist/Case.html')
