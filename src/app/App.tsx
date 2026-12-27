import {useSyncExternalStore} from 'react'
import {
  CalendarDays,
  ClipboardCheck,
  Download,
  Eye,
  Folder,
  Layers3,
  List,
  Play,
  Ship,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {ProcessPage} from './ProcessPage.tsx'
import {EvidencePage} from './EvidencePage.tsx'
import {RecordsPage} from './RecordsPage.tsx'
import {FlowDialog} from './FlowDialog.tsx'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {Separator} from '@/components/ui/separator'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {cn} from '@/lib/utils'

type TabName='process'|'evidence'|'records'
const tabs:{value:TabName;label:string;icon:typeof ClipboardCheck}[]=[
  {value:'process',label:'处理',icon:ClipboardCheck},
  {value:'evidence',label:'证据',icon:Eye},
  {value:'records',label:'记录',icon:List},
]

export function App({controller:ctl}:{controller:CaseController}){
  useSyncExternalStore(ctl.subscribe,ctl.getVersion)
  const flow=ctl.flowView()
  const c=ctl.c
  const historic=ctl.pos<c.events.length-1
  const cursorReceipt=c.events[ctl.pos]

  function downloadExport(){
    const data=ctl.exportPayload()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.download=c.id+'-receipts.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside aria-label="案件导航" className="z-30 border-b bg-sidebar md:fixed md:inset-y-0 md:left-0 md:flex md:w-52 md:flex-col md:border-r md:border-b-0 xl:w-60">
        <div className="hidden items-center gap-3 px-4 pt-4 md:flex">
          <div className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Layers3 className="size-5"/></div>
          <div className="text-[15px] font-semibold tracking-tight">港序海运</div>
        </div>
        <div id="list" className="flex gap-1.5 overflow-x-auto px-3 py-2 md:mt-5 md:flex-col md:gap-1 md:overflow-visible md:px-3 md:py-0">
          {ctl.cases.map((item,index)=>{
            const projection=activeCaseProjection(ctl,item,index)
            const active=index===ctl.caseIndex
            return (
              <button key={item.id} type="button" onClick={()=>ctl.openCase(index)} aria-pressed={active} className={cn('case-nav',active&&'active')}>
                <Folder className="mt-0.5 hidden size-4 shrink-0 text-muted-foreground md:block"/>
                <span className="case-meta min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold">
                    <span>{item.id}</span>
                    <span className="hidden font-normal text-muted-foreground md:inline">{item.port}</span>
                  </span>
                  <small className="mt-0.5 block truncate text-xs text-muted-foreground">{ctl.status(projection)}</small>
                </span>
                <i className={cn('dot',projection.pending.length?'warn':'')}/>
              </button>
            )
          })}
        </div>
        <div className="mt-auto hidden px-3 pb-4 md:block">
          <Separator className="mb-3"/>
          <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground"><Ship className="size-4"/>海运客服</div>
        </div>
      </aside>

      <div className="md:ml-52 xl:ml-60">
        <header className="sticky top-0 z-20 flex h-11 items-center justify-between border-b bg-card/95 px-3 backdrop-blur md:h-12 md:px-4 xl:px-5">
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="text-muted-foreground">海运工作台</span>
            <span className="text-muted-foreground">/</span>
            <strong className="truncate font-semibold">案件详情</strong>
            <span id="replayPill" hidden={!historic} className="replay-pill">
              <span>历史回放</span>
              <button type="button" id="backLatest" onClick={()=>ctl.seekAndStop(c.events.length-1)}>回到最新</button>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button id="export" variant="outline" size="sm" onClick={downloadExport}><Download/>导出当前记录</Button>
            <Button id="mobileExport" variant="outline" size="sm" className="md:hidden" onClick={downloadExport}><Download/>导出</Button>
          </div>
        </header>

        <Tabs value={ctl.activeTab} onValueChange={v=>ctl.setTab(v as TabName)} className="gap-0">
          <div className="border-b bg-card px-3 pb-0 md:px-4 xl:px-5">
            <div className="mx-auto max-w-[1440px]">
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 md:items-end md:py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 id="heading" className="text-lg font-semibold tracking-tight md:text-2xl">厦门 → {c.port}　{c.id}</h1>
                    <Badge id="headBadge" data-tone={flow.flowTone} variant="outline" className={cn('status-badge',`tone-${flow.flowTone}`)}>{flow.flowStateText}</Badge>
                  </div>
                  <div id="meta" className="mt-0.5 text-[13px] text-muted-foreground">{c.ship}　/　{c.events[0].billId}{c.transfer?'　/　经 '+c.transfer+' 中转':''}</div>
                </div>
                <div className="flex items-center gap-1.5 md:gap-2">
                  <Button type="button" id="date" variant="outline" size="sm" data-historic={historic?'true':'false'} title="回到最后一条回执" onClick={()=>ctl.seekAndStop(c.events.length-1)}>
                    <CalendarDays/><span id="clock">{cursorReceipt?cursorReceipt.receivedAt.slice(5,10).replace('-','/')+' '+cursorReceipt.receivedAt.slice(11,16):''}</span>
                  </Button>
                  <Button type="button" id="play" variant="outline" size="sm" data-playing={ctl.playing?'true':'false'} onClick={()=>ctl.togglePlay()}>
                    <Play/><span>{ctl.playing?'暂停回放':'从头回放'}</span>
                  </Button>
                </div>
              </div>
              <TabsList variant="line" className="h-10 w-full justify-start gap-5 border-0 p-0">
                {tabs.map(({value,label,icon:Icon})=>(
                  <TabsTrigger
                    key={value}
                    id={'tab-'+value}
                    value={value}
                    className="flex-none rounded-none px-1 pb-2 text-sm focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none data-[state=active]:font-semibold"
                  >
                    <Icon/>{label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </div>

          <main className="px-3 py-3 md:px-4 md:py-4 xl:px-5">
            <div className="mx-auto max-w-[1440px]">
              <TabsContent value="process"><ProcessPage controller={ctl}/></TabsContent>
              <TabsContent value="evidence"><EvidencePage controller={ctl}/></TabsContent>
              <TabsContent value="records"><RecordsPage controller={ctl} onExport={downloadExport}/></TabsContent>
            </div>
          </main>
        </Tabs>
      </div>
      <FlowDialog controller={ctl}/>
    </div>
  )
}

function activeCaseProjection(ctl:CaseController,item:CaseController['cases'][number],index:number){
  return index===ctl.caseIndex?ctl.x:ctl.project(item,item.events.length-1)
}
