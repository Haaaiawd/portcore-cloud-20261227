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
        {/* Frameless Floating Case Context Controls — No Full-Width Sticky Navbar */}
        <div className="mx-auto w-full max-w-[1440px] px-3 pt-3 pb-2 md:px-6 md:pt-4 md:pb-2.5 xl:px-7">
          <div className="floating-context-row flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* Left: Quiet Brand Identity + Floating Case Switcher */}
            <div className="flex flex-wrap items-center gap-2 md:gap-3 min-w-0">
              <div className="flex items-center gap-2 pr-1 shrink-0">
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <rect x="1.5" y="2.5" width="15" height="2.6" rx="1.2" fill="var(--ok)"/>
                  <rect x="1.5" y="7.7" width="10.5" height="2.6" rx="1.2" fill="var(--primary)"/>
                  <rect x="1.5" y="12.9" width="13" height="2.6" rx="1.2" fill="var(--muted-foreground)"/>
                </svg>
                <span className="text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap">港序</span>
                <span className="hidden lg:inline text-[14px] text-muted-foreground whitespace-nowrap">/ 案件工作台</span>
              </div>

              <nav
                id="list"
                aria-label="案件切换"
                className="floating-case-switcher"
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
                      className={cn('floating-case-pill', active && 'active')}
                    >
                      <span className={cn('case-glyph', tone)} aria-hidden="true"/>
                      <span className="type-mono font-semibold">{item.id}</span>
                      <span className="hidden lg:inline text-[14px] text-muted-foreground">{item.port}</span>
                      <span className="sr-only">{ctl.status(projection)}</span>
                    </button>
                  )
                })}
              </nav>
            </div>

            {/* Right: Quiet Segmented View Switch + Time / Replay / Export */}
            <div className="flex flex-wrap items-center gap-1.5 md:gap-2 shrink-0">
              <TabsList className="floating-view-tabs h-9 p-1 gap-0.5">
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
                      className="floating-view-tab h-7 px-2.5 text-[14px] focus-visible:ring-1"
                    >
                      <span>{label}</span>
                      {count !== null && (
                        <span className="type-mono ml-1 hidden text-muted-foreground font-normal sm:inline">{count}</span>
                      )}
                    </TabsTrigger>
                  )
                })}
              </TabsList>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  id="date"
                  variant="outline"
                  size="sm"
                  data-historic={historic ? 'true' : 'false'}
                  title="回到最后一条回执"
                  className="floating-util-btn h-9 px-2.5 text-[14px]"
                  onClick={() => ctl.seekAndStop(c.events.length - 1)}
                >
                  <CalendarDays className="hidden size-4 md:inline text-muted-foreground"/>
                  <span id="clock" className="type-mono">
                    {cursorReceipt ? `${day(cursorReceipt.receivedAt)} ${time(cursorReceipt.receivedAt)}` : ''}
                  </span>
                </Button>

                <Button
                  type="button"
                  id="play"
                  variant="outline"
                  size="sm"
                  data-playing={ctl.playing ? 'true' : 'false'}
                  className="floating-util-btn h-9 px-2.5 text-[14px]"
                  onClick={() => ctl.togglePlay()}
                >
                  {ctl.playing ? <Pause className="size-4"/> : <Play className="size-4"/>}
                  <span className="hidden md:inline">{ctl.playing ? '暂停' : '回放'}</span>
                </Button>

                <Button
                  type="button"
                  id="export"
                  variant="outline"
                  size="sm"
                  className="hidden md:inline-flex floating-util-btn h-9 px-2.5 text-[14px]"
                  onClick={downloadExport}
                >
                  <Download className="size-4"/>
                  <span>导出</span>
                </Button>
                <Button
                  type="button"
                  id="mobileExport"
                  variant="outline"
                  size="sm"
                  aria-label="导出记录"
                  className="md:hidden floating-util-btn h-9 px-2 text-[14px]"
                  onClick={downloadExport}
                >
                  <Download className="size-4"/>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Floating Workspace Canvas */}
        <main className="flex-1 flex flex-col">
          <TabsContent value="process" className="mt-0 flex-1 flex flex-col">
            <ProcessPage controller={ctl}/>
          </TabsContent>
          <TabsContent value="evidence" className="mt-0 flex-1">
            <div className="mx-auto max-w-[1440px] px-3 pt-1 pb-8 md:px-6 xl:px-7">
              <EvidencePage controller={ctl}/>
            </div>
          </TabsContent>
          <TabsContent value="records" className="mt-0 flex-1">
            <div className="mx-auto max-w-[1440px] px-3 pt-1 pb-8 md:px-6 xl:px-7">
              <RecordsPage controller={ctl} onExport={downloadExport}/>
            </div>
          </TabsContent>
        </main>
      </Tabs>

      <FlowDialog controller={ctl}/>
    </div>
  )
}
