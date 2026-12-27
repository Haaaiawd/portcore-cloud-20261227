import {useSyncExternalStore} from 'react'
import {
  Anchor,
  CalendarDays,
  ClipboardCheck,
  Container,
  Download,
  Eye,
  FileText,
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
  const x=ctl.x
  const historic=ctl.pos<c.events.length-1
  const cursorReceipt=c.events[ctl.pos]
  const activeBox=x.records.some((row:any)=>row.boxId)?c.box:'待分配箱号'
  const deliveryTarget=flow.proposal?.deliveryDate?flow.proposal.deliveryDate.slice(5).replace('-','/'):''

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
        <div className="hidden items-center gap-2.5 px-4 pt-4 pb-2 md:flex">
          <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><Anchor className="size-4"/></div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold tracking-tight leading-tight">港序海运</div>
            <div className="text-xs text-muted-foreground leading-tight">货运控制塔</div>
          </div>
        </div>
        <div className="hidden px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground md:block">在办运单（{ctl.cases.length}）</div>
        <div id="list" className="flex gap-1.5 overflow-x-auto px-2.5 py-2 md:flex-col md:gap-1 md:overflow-visible md:px-2.5 md:py-1">
          {ctl.cases.map((item,index)=>{
            const projection=activeCaseProjection(ctl,item,index)
            const active=index===ctl.caseIndex
            const hasIssue=projection.pending.length>0||projection.incidents.length>0
            return (
              <button key={item.id} type="button" onClick={()=>ctl.openCase(index)} aria-pressed={active} className={cn('case-nav',active&&'active')}>
                <span className="case-meta min-w-0 flex-1 text-left">
                  <span className="flex items-center justify-between gap-1.5 whitespace-nowrap text-[13px] font-semibold">
                    <span>{item.id}</span>
                    <span className="hidden text-xs font-normal text-muted-foreground md:inline">厦门→{item.port}</span>
                  </span>
                  <small className="mt-0.5 block truncate text-xs text-muted-foreground">{ctl.status(projection)}</small>
                </span>
                <i className={cn('dot',hasIssue&&'warn')}/>
              </button>
            )
          })}
        </div>
        <div className="mt-auto hidden px-3.5 pb-4 md:block">
          <Separator className="mb-3"/>
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Ship className="size-3.5"/>海运客服 · 单岗办理</div>
        </div>
      </aside>

      <div className="md:ml-52 xl:ml-60">
        <Tabs value={ctl.activeTab} onValueChange={v=>ctl.setTab(v as TabName)} className="gap-0">
          <header className="z-20 border-b bg-card/98 px-3 pt-2 backdrop-blur md:sticky md:top-0 md:px-4 md:pt-3 xl:px-5">
            <div className="mx-auto max-w-[1400px]">
              <div className="flex flex-col gap-1.5 md:flex-row md:items-start md:justify-between md:gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                    <h1 id="heading" className="text-[17px] font-semibold tracking-tight md:text-[20px]">厦门 → {c.port}　{c.id}</h1>
                    <Badge id="headBadge" data-tone={flow.flowTone} variant="outline" className={cn('status-badge',`tone-${flow.flowTone}`)}>{flow.flowStateText}</Badge>
                    <span id="replayPill" hidden={!historic} className="replay-pill">
                      <span>历史回放</span>
                      <button type="button" id="backLatest" onClick={()=>ctl.seekAndStop(c.events.length-1)}>回到最新</button>
                    </span>
                  </div>
                  <div id="meta" className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground md:mt-1 md:gap-x-3 md:text-[13px]">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground/85"><Ship className="size-3.5 shrink-0 text-muted-foreground"/><span className="hidden sm:inline">海运整箱 · </span>{c.ship}</span>
                    <span className="inline-flex items-center gap-1"><FileText className="size-3.5 shrink-0 text-muted-foreground"/>{c.events[0].billId}</span>
                    <span className="hidden items-center gap-1 font-mono text-xs sm:inline-flex"><Container className="size-3.5 shrink-0 text-muted-foreground"/>{activeBox}</span>
                    {c.transfer&&<span className="hidden sm:inline">经 {c.transfer} 中转</span>}
                    {deliveryTarget&&<span className="hidden lg:inline">目标交付 {deliveryTarget}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 md:shrink-0">
                  <Button type="button" id="date" variant="outline" size="sm" data-historic={historic?'true':'false'} title="回到最后一条回执" onClick={()=>ctl.seekAndStop(c.events.length-1)}>
                    <CalendarDays/><span id="clock">{cursorReceipt?cursorReceipt.receivedAt.slice(5,10).replace('-','/')+' '+cursorReceipt.receivedAt.slice(11,16):''}</span>
                  </Button>
                  <Button type="button" id="play" variant="outline" size="sm" data-playing={ctl.playing?'true':'false'} onClick={()=>ctl.togglePlay()}>
                    <Play/><span>{ctl.playing?'暂停回放':'从头回放'}</span>
                  </Button>
                  <Button id="export" variant="outline" size="sm" className="hidden md:inline-flex" onClick={downloadExport}><Download/>导出记录</Button>
                  <Button id="mobileExport" variant="outline" size="sm" className="md:hidden" onClick={downloadExport}><Download/>导出</Button>
                </div>
              </div>

              <TabsList variant="line" className="mt-1 h-9 w-full justify-start gap-5 border-0 p-0 md:mt-1.5">
                {tabs.map(({value,label,icon:Icon})=>{
                  const count=value==='evidence'?ctl.pos+1:value==='records'?flow.timeline.length:null
                  return (
                    <TabsTrigger
                      key={value}
                      id={'tab-'+value}
                      value={value}
                      className="flex-none rounded-none px-1 pb-2 text-[13.5px] focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none data-[state=active]:font-semibold data-[state=active]:text-primary"
                    >
                      <Icon className="size-3.5"/>{label}{count!==null&&<span className="ml-0.5 text-xs font-normal text-muted-foreground">{count}</span>}
                    </TabsTrigger>
                  )
                })}
              </TabsList>
            </div>
          </header>

          <main className="px-3 py-3 md:px-4 md:py-3.5 xl:px-5">
            <div className="mx-auto max-w-[1400px]">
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
