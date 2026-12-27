import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import casesData from '../fixtures/cases.json'
import flowSeedsData from '../fixtures/flow-seeds.json'
import {createCaseController, type CaseData} from './app/controller.ts'
import {injectedPolicyPack} from './app/policy-injected.ts'
import {App} from './app/App.tsx'

const controller=createCaseController({
  cases:casesData as CaseData[],
  flowSeeds:flowSeedsData,
  policyPack:injectedPolicyPack,
})

const win=window as unknown as Record<string,unknown>
Object.defineProperty(win,'c',{get:()=>controller.c,configurable:true})
Object.defineProperty(win,'pos',{get:()=>controller.pos,configurable:true})
Object.defineProperty(win,'observations',{get:()=>controller.observations,configurable:true})
Object.defineProperty(win,'journal',{get:()=>controller.journal,configurable:true})
win.openCase=(i:number)=>controller.openCase(i)
win.seek=(i:number)=>controller.seek(i)
win.filterRows=(i:number)=>controller.filterRows(i)
win.choose=(i:number)=>controller.choose(i)
win.__portcore={
  controller,
  setTab:(tab:'process'|'evidence'|'records')=>controller.setTab(tab),
  activeTab:()=>controller.activeTab,
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App controller={controller}/>
  </StrictMode>
)
