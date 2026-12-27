import {useSyncExternalStore} from 'react'
import {CalendarDays, Download, Pause, Play} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, time} from './controller.ts'
import {ProcessPage} from './ProcessPage.tsx'
import {EvidencePage} from './EvidencePage.tsx'
import {RecordsPage} from './RecordsPage.tsx'
import {FlowDialog} from './FlowDialog.tsx'
import {Button} from '@/components/ui/button'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {cn} from '@/lib/utils'

type TabName = 'process' | 'evidence' | 'records'
const tabs: {value: TabName; label: string}[] = [
  {value: 'process', label: '泳道'},
  {value: 'evidence', label: '证据'},
  {value: 'records', label: '记录'},
]

function caseToneFor(ctl: CaseController, item: CaseController['cases'][number], index: number): 'ok' | 'warn' | 'bad' {
  const proj = index === ctl.caseIndex ? ctl.x : ctl.project(item, item.events.length - 1)
  if (proj.conflicts.length > 0 || proj.stage === 'VERIFY') {
    if (index === ctl.caseIndex && ctl.decisionView().verified) return 'warn'
    return 'bad'
  }
  if (proj.incidents.length > 0) return 'warn'
  return 'ok'
}

export function App({controller: ctl}: {controller: CaseController}) {
  useSyncExternalStore(ctl.subscribe, ctl.getVersion)
  const flow = ctl.flowView()
  const c = ctl.c
  const historic = ctl.pos < c.events.length - 1
  const cursorReceipt = c.events[ctl.pos]

  function downloadExport() {
    const data = ctl.exportPayload()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}))
    a.download = c.id + '-receipts.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Tabs value={ctl.activeTab} onValueChange={(v) => ctl.setTab(v as TabName)} className="gap-0 flex-1 flex flex-col">
        {/* Unified Top Command & Case Navigation Bar */}
        <header className="workbench-topbar sticky top-0 z-30">
          <div className="mx-auto max-w-[1440px] px-2.5 md:px-4 xl:px-5">
            <div className="flex flex-wrap items-center justify-between gap-x-1.5 md:flex-nowrap md:gap-x-3 md:min-h-[50px]">
              {/* Order 1: Brand Mark */}
              <div className="order-1 flex items-center gap-1.5 py-2 md:gap-2 md:py-2.5 md:pr-3 md:border-r md:border-border shrink-0">
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <rect x="1.5" y="2.5" width="15" height="2.6" rx="1.2" fill="#1D6348"/>
                  <rect x="1.5" y="7.7" width="10.5" height="2.6" rx="1.2" fill="#183652"/>
                  <rect x="1.5" y="12.9" width="13" height="2.6" rx="1.2" fill="#545E69"/>
                </svg>
                <span className="text-[14px] md:text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap">港序</span>
              </div>

              {/* Order 3 on mobile (full-width 3-col row), Order 2 on desktop (inline tabs) */}
              <nav
                id="list"
                aria-label="案件切换"
                className="order-3 -mx-2.5 grid w-[calc(100%+1.25rem)] grid-cols-3 border-t border-border md:order-2 md:mx-0 md:flex md:w-auto md:flex-1 md:items-stretch md:gap-0.5 md:border-t-0"
              >
                {ctl.cases.map((item, index) => {
                  const projection = index === ctl.caseIndex ? ctl.x : ctl.project(item, item.events.length - 1)
                  const active = index === ctl.caseIndex
                  const tone = caseToneFor(ctl, item, index)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-tone={tone}
                      aria-pressed={active}
                      onClick={() => ctl.openCase(index)}
                      className={cn(
                        'case-tab justify-center px-1.5 py-2 md:justify-start md:px-2.5 lg:px-3.5 md:py-2.5',
                        active && 'active'
                      )}
                    >
                      <span className={cn('case-glyph', tone)} aria-hidden="true"/>
                      <span className="type-mono font-semibold text-[13px] md:text-[14px]">{item.id}</span>
                      <span className="hidden xl:inline text-[14px] text-muted-foreground">{item.port}</span>
                      <span className="sr-only">{ctl.status(projection)}</span>
                    </button>
                  )
                })}
              </nav>

              {/* Order 2 on mobile, Order 3 on desktop: Converged View Switch + Clock / Replay / Export */}
              <div className="order-2 flex items-center gap-1 py-1.5 md:order-3 md:gap-1.5 lg:gap-2 shrink-0">
                <TabsList variant="line" className="h-8 gap-0 border-0 p-0 md:h-9 md:gap-1">
                  {tabs.map(({value, label}) => {
                    const count =
                      value === 'evidence'
                        ? ctl.pos + 1
                        : value === 'records'
                          ? flow.timeline.length
                          : null
                    return (
                      <TabsTrigger
                        key={value}
                        id={'tab-' + value}
                        value={value}
                        className="flex-none rounded-none px-1.5 pb-1.5 pt-1 text-[13px] md:px-2 lg:px-2.5 md:pb-2 md:pt-1.5 md:text-[14px] focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none data-[state=active]:font-semibold data-[state=active]:text-primary"
                      >
                        <span>{label}</span>
                        {count !== null && (
                          <span className="type-mono ml-1 hidden text-muted-foreground font-normal xl:inline">{count}</span>
                        )}
                      </TabsTrigger>
                    )
                  })}
                </TabsList>

                <div className="hidden h-5 w-px bg-border sm:block" aria-hidden="true"/>

                <Button
                  type="button"
                  id="date"
                  variant="outline"
                  size="sm"
                  data-historic={historic ? 'true' : 'false'}
                  title="回到最后一条回执"
                  className="bg-card h-8 px-1.5 text-[13px] md:px-2.5"
                  onClick={() => ctl.seekAndStop(c.events.length - 1)}
                >
                  <CalendarDays className="hidden size-3.5 lg:inline"/>
                  <span id="clock" className="type-mono text-[13px]">
                    {cursorReceipt ? `${day(cursorReceipt.receivedAt)} ${time(cursorReceipt.receivedAt)}` : ''}
                  </span>
                </Button>

                <Button
                  type="button"
                  id="play"
                  variant="outline"
                  size="sm"
                  data-playing={ctl.playing ? 'true' : 'false'}
                  className="bg-card h-8 px-1.5 text-[13px] md:px-2.5"
                  onClick={() => ctl.togglePlay()}
                >
                  {ctl.playing ? <Pause className="size-3.5"/> : <Play className="size-3.5"/>}
                  <span className="hidden md:inline">{ctl.playing ? '暂停' : '回放'}</span>
                </Button>

                <Button
                  type="button"
                  id="export"
                  variant="outline"
                  size="sm"
                  className="hidden md:inline-flex bg-card h-8 px-2.5 text-[13px]"
                  onClick={downloadExport}
                >
                  <Download className="size-3.5"/>
                  <span>导出</span>
                </Button>
                <Button
                  type="button"
                  id="mobileExport"
                  variant="outline"
                  size="sm"
                  aria-label="导出记录"
                  className="md:hidden bg-card h-8 px-1.5 text-[13px]"
                  onClick={downloadExport}
                >
                  <Download className="size-3.5"/>
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 flex flex-col">
          <TabsContent value="process" className="mt-0 flex-1 flex flex-col">
            <ProcessPage controller={ctl}/>
          </TabsContent>
          <TabsContent value="evidence" className="mt-0 flex-1">
            <div className="mx-auto max-w-[1440px] px-3 py-4 md:px-5">
              <EvidencePage controller={ctl}/>
            </div>
          </TabsContent>
          <TabsContent value="records" className="mt-0 flex-1">
            <div className="mx-auto max-w-[1440px] px-3 py-4 md:px-5">
              <RecordsPage controller={ctl} onExport={downloadExport}/>
            </div>
          </TabsContent>
        </main>
      </Tabs>

      <FlowDialog controller={ctl}/>
    </div>
  )
}
