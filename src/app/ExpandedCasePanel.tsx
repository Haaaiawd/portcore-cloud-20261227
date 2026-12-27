import {useEffect, useMemo, useState, type FormEvent} from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  Minus,
  Pause,
  Play,
  ShieldAlert,
  Ship,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, delay, names, routeLabels, time} from './controller.ts'
import {buildExpandedCaseModel, type AxisEntry} from './timeline-model.ts'
import {EvidencePage} from './EvidencePage.tsx'
import {RecordsPage} from './RecordsPage.tsx'
import {Button} from '@/components/ui/button'
import {Textarea} from '@/components/ui/textarea'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {cn} from '@/lib/utils'

const actionDefs = [
  ['authBtn', 'auth', '录入客户授权'],
  ['executeBtn', 'execute', '复核办理条件'],
  ['receiptBtn', 'receipt', '登记办理回执'],
  ['evidenceBtn', 'evidence', '补证 / 登记回执'],
  ['pauseBtn', 'pause', '暂停'],
  ['resumeBtn', 'resume', '恢复'],
  ['reassessBtn', 'reassess', '失约后重评'],
  ['closeBtn', 'close', '签收结案核对'],
] as const

type SubTab = 'process' | 'evidence' | 'records'

export function ExpandedCasePanel({
  controller: ctl,
  onExport,
}: {
  controller: CaseController
  onExport: () => void
}) {
  const c = ctl.c
  const x = ctl.x
  const decision = ctl.decisionView()
  const flow = ctl.flowView()
  const p = flow.p
  const visEvents = ctl.visibleEvents()
  const historic = visEvents.length > 0 && ctl.pos >= 0 && ctl.pos < visEvents.length - 1
  const cursorReceipt = ctl.pos >= 0 ? visEvents[ctl.pos] : undefined

  const model = useMemo(
    () => buildExpandedCaseModel(ctl),
    [ctl, ctl.caseIndex, ctl.pos, ctl.getVersion()]
  )

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const [showAllClosedEntries, setShowAllClosedEntries] = useState(false)

  useEffect(() => {
    setSelectedEntryId(null)
    setShowAllClosedEntries(false)
  }, [ctl.caseIndex])

  useEffect(() => {
    if (selectedEntryId && !model.byId[selectedEntryId]) {
      setSelectedEntryId(null)
    }
  }, [model, selectedEntryId])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (ctl.flowOpen) return
      if (ctl.routeOpen) {
        ctl.cancelRoute()
      } else if (selectedEntryId) {
        setSelectedEntryId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [ctl, ctl.flowOpen, ctl.routeOpen, selectedEntryId])

  function handleSelectEntry(id: string) {
    setSelectedEntryId((prev) => (prev === id ? null : id))
  }

  function openRouteDrawer() {
    ctl.setTab('process')
    ctl.openRoute()
    requestAnimationFrame(() => {
      document.getElementById('routeForm')?.scrollIntoView({behavior: 'smooth', block: 'nearest'})
    })
  }

  function handleTriggerEntryAction(entry: AxisEntry) {
    if (entry.actionTrigger === 'route') {
      openRouteDrawer()
      return
    }
    if (entry.actionTrigger === 'flow') {
      if (flow.primaryAction) {
        const def = actionDefs.find(([id]) => id === flow.primaryAction)
        if (def) {
          ctl.openFlow(def[1])
          return
        }
      }
      if (p.tracking.reassessmentRequired) {
        ctl.openFlow('reassess')
      } else if (p.paused) {
        ctl.openFlow('resume')
      } else {
        ctl.openFlow('evidence')
      }
    }
  }

  const visibleActions = actionDefs.filter(([id]) => (flow.visibility as Record<string, boolean>)[id])
  const primaryFlowDef = visibleActions.find(([id]) => id === flow.primaryAction)
  const secondaryFlowDefs = visibleActions.filter(([id]) => id !== flow.primaryAction)
  const routeIsSolePrimary = !primaryFlowDef && !p.closed

  const routeTitleText = model.transfer
    ? `${model.origin} → ${model.transfer} → ${model.destination}`
    : `${model.origin} → ${model.destination}`

  const verifiedPermits = flow.permitChips.filter((ch: any) => ch.tone === 'ok').length

  // Determine active step index for the 6-gate horizontal stepper (UX-06)
  const currentStepIdx = useMemo(() => {
    if (p.closed) return 5
    if (!p.manual || !p.manual.current || p.manual.result === 'VERIFY') return 1
    if (flow.fullBills < flow.affected) return 2
    if (p.stage === '04' && !flow.latestReview?.decision?.allowed) return 3
    if (p.stage === '04' && !flow.receiptAction) return 4
    return 5
  }, [flow.affected, flow.fullBills, flow.latestReview, flow.receiptAction, p.closed, p.manual, p.stage])

  // UX-08/Screenshot 08: When closed and timeline has many nodes, fold earlier completed entries by default
  const canFoldClosed = p.closed && model.entries.length > 9 && !showAllClosedEntries
  const hiddenCount = canFoldClosed ? model.entries.length - 5 : 0
  const displayedEntries = canFoldClosed ? model.entries.slice(hiddenCount) : model.entries

  return (
    <div
      id="expandedCasePanel"
      data-case-id={c.id}
      className="oocl-expanded-drawer border-t border-border/70"
      aria-label={`案件 ${c.id} 展开详情与时间轴`}
    >
      {/* 1. Streamlined Verdict Header + Actions (UX-02, UX-04, UX-05, UX-13) */}
      <div className="px-4 pt-4 pb-3 md:px-6 space-y-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Left: Single Verdict Icon + Decisive Headline + Quiet Stage/Box Context */}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <VerdictIcon tone={model.verdictTone} closed={p.closed}/>
              <h2 id="decisionTitle" className="text-[18px] md:text-[20px] font-bold tracking-tight text-foreground leading-snug">
                {p.closed ? '已结案，记录只读' : decision.title}
              </h2>
              <span id="replayPill" hidden={!historic} className="replay-pill">
                <span>历史回放</span>
                <button type="button" id="backLatest" onClick={() => ctl.seekAndStop(Math.max(0, visEvents.length - 1))}>
                  回到最新
                </button>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted-foreground">
              <span id="heading" className="font-medium text-foreground/85">{routeTitleText}</span>
              <span>
                阶段{' '}
                <strong
                  id="flowState"
                  data-tone={flow.flowTone}
                  className={cn(
                    'font-semibold',
                    model.verdictTone === 'bad'
                      ? 'text-[var(--bad)]'
                      : model.verdictTone === 'warn'
                        ? 'text-[var(--warn)]'
                        : 'text-foreground'
                  )}
                >
                  {flow.flowStateText}
                </strong>
              </span>
              <span>
                箱况{' '}
                <span id="state" aria-live="polite" className="font-medium text-foreground">
                  {ctl.status(x)}
                </span>
              </span>
              <span>
                {p.closed ? (
                  <strong id="ownerText" className="font-medium text-foreground">{p.nextOwner}</strong>
                ) : (
                  <>
                    由 <strong id="ownerText" className="font-semibold text-foreground">{p.nextOwner}</strong> 处理
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Right: Sole Primary CTA + Compact Secondary Controls (No Duplicate Collapse) */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {primaryFlowDef && (
              <Button
                key={primaryFlowDef[0]}
                type="button"
                id={primaryFlowDef[0]}
                data-tone={flow.primaryTone === 'danger' ? 'danger' : flow.primaryTone === 'ok' ? 'ok' : undefined}
                className="h-9 px-4 text-[14px] font-semibold cta-primary"
                onClick={() => ctl.openFlow(primaryFlowDef[1])}
              >
                {primaryFlowDef[2]}
              </Button>
            )}

            {!p.closed && (
              <Button
                type="button"
                id="editRoute"
                variant={routeIsSolePrimary ? 'default' : 'outline'}
                data-tone={routeIsSolePrimary && decision.alert === 'block' ? 'danger' : undefined}
                className={cn(
                  'h-9 text-[14px]',
                  routeIsSolePrimary
                    ? 'px-4 font-semibold cta-primary'
                    : 'bg-card font-medium'
                )}
                onClick={openRouteDrawer}
              >
                <ClipboardCheck className="size-4"/>
                <span>{routeIsSolePrimary && model.hasConflictFreeze ? '核对箱况并签认' : '核对箱况'}</span>
              </Button>
            )}

            {secondaryFlowDefs.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" id="moreActions" variant="outline" className="h-9 bg-card text-[14px]">
                    更多操作
                    <ChevronDown className="size-4"/>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {secondaryFlowDefs.map(([actionId, mode, label]) => (
                    <DropdownMenuItem key={actionId} id={actionId} className="text-[14px]" onSelect={() => ctl.openFlow(mode)}>
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              type="button"
              id="export"
              variant="outline"
              className="h-9 bg-card text-[14px]"
              onClick={onExport}
            >
              <Download className="size-4"/>
              <span>导出</span>
            </Button>
          </div>
        </div>

        {/* 2. Horizontal Connected 6-Gate Stepper (UX-06) */}
        <div id="phaseLine" className="stepper-track" aria-label="办理进度">
          {flow.phases.map((phase: any, idx: number) => {
            const isLast = idx === flow.phases.length - 1
            const isBad = phase.tone === 'bad'
            const isDone = phase.tone === 'ok' || (idx === 0 && (p.manual?.current || x.stage !== 'VERIFY'))
            const isCurrent = !p.closed && idx === currentStepIdx && !isBad
            return (
              <div key={phase.name} className="stepper-item">
                <div
                  className={cn(
                    'stepper-node',
                    isCurrent && 'is-current',
                    isBad && 'is-bad'
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isBad ? (
                      <XCircle className="size-4 text-[var(--bad)] shrink-0" aria-hidden="true"/>
                    ) : isDone ? (
                      <Check className="size-4 text-foreground shrink-0" aria-hidden="true"/>
                    ) : isCurrent ? (
                      <Circle className="size-3.5 text-primary fill-primary/15 shrink-0" aria-hidden="true"/>
                    ) : (
                      <Circle className="size-3.5 text-muted-foreground/60 shrink-0" aria-hidden="true"/>
                    )}
                    <span className="text-[14px] text-muted-foreground whitespace-nowrap">{phase.name}</span>
                  </div>
                  <b
                    className={cn(
                      'text-[14px] font-semibold truncate pl-5',
                      isBad
                        ? 'text-[var(--bad)]'
                        : isCurrent || isDone
                          ? 'text-foreground'
                          : 'text-muted-foreground font-normal'
                    )}
                  >
                    {phase.value}
                  </b>
                </div>
                {!isLast && (
                  <span className="stepper-connector" aria-hidden="true">
                    <ArrowRight className="size-4"/>
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {/* 3. Unified Gold-Underline Sub-Tabs + Compact Replay Scrubber (UX-14, UX-15) */}
        <div className="flex flex-col gap-3 border-b border-border/80 pt-1 md:flex-row md:items-end md:justify-between">
          <div role="tablist" aria-label="展开视图切换" className="flex items-center gap-6">
            {(
              [
                ['process', '时间轴与办理', null],
                ['evidence', '回执原文', visEvents.length > 0 && ctl.pos >= 0 ? ctl.pos + 1 : 0],
                ['records', '操作留痕', flow.timeline.length],
              ] as [SubTab, string, number | null][]
            ).map(([val, lbl, cnt]) => {
              const active = ctl.activeTab === val
              return (
                <button
                  key={val}
                  id={'tab-' + val}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => ctl.setTab(val)}
                  className={cn(
                    'msc-scope-tab inline-flex items-baseline gap-1.5 pb-2.5 text-[14px] font-semibold transition-colors whitespace-nowrap',
                    active && 'active'
                  )}
                >
                  <span>{lbl}</span>
                  {cnt !== null && (
                    <span className="type-mono font-normal text-muted-foreground">{cnt}</span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Quiet Inline Replay Controls (No Micro-Label or Heavy Box) */}
          <div className="flex flex-wrap items-center gap-1.5 pb-2">
            <Button
              type="button"
              id="prev"
              variant="ghost"
              size="icon-sm"
              aria-label="上一条"
              disabled={ctl.pos <= 0}
              onClick={() => ctl.seekAndStop(ctl.pos - 1)}
            >
              <ChevronLeft className="size-4"/>
            </Button>
            <input
              type="range"
              min="0"
              max={Math.max(0, visEvents.length - 1)}
              step="1"
              aria-label="接收时间游标"
              id="range"
              value={Math.max(0, ctl.pos)}
              disabled={visEvents.length <= 1}
              onChange={(e) => ctl.seekAndStop(Number(e.target.value))}
              className="scrubber-range w-24 sm:w-28"
            />
            <Button
              type="button"
              id="next"
              variant="ghost"
              size="icon-sm"
              aria-label="下一条"
              disabled={ctl.pos >= visEvents.length - 1}
              onClick={() => ctl.seekAndStop(ctl.pos + 1)}
            >
              <ChevronRight className="size-4"/>
            </Button>
            <span id="count" className="type-mono text-[14px] text-muted-foreground px-1 whitespace-nowrap">
              {visEvents.length > 0 && ctl.pos >= 0 ? ctl.pos + 1 : 0} / {visEvents.length}
            </span>
            <button
              type="button"
              id="date"
              data-historic={historic ? 'true' : 'false'}
              title="回到当前最新回执"
              onClick={() => ctl.seekAndStop(Math.max(0, visEvents.length - 1))}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[14px] text-foreground hover:bg-secondary/70 whitespace-nowrap"
            >
              <CalendarDays className="size-4 text-muted-foreground"/>
              <span id="clock" className="type-mono">
                {cursorReceipt ? `${day(cursorReceipt.receivedAt)} ${time(cursorReceipt.receivedAt)}` : `${day(ctl.demoNow)} ${time(ctl.demoNow)}`}
              </span>
            </button>
            <Button
              type="button"
              id="play"
              variant="ghost"
              size="sm"
              data-playing={ctl.playing ? 'true' : 'false'}
              disabled={visEvents.length <= 1}
              className="h-8 px-2 text-[14px] text-muted-foreground hover:text-foreground"
              onClick={() => ctl.togglePlay()}
            >
              {ctl.playing ? <Pause className="size-4"/> : <Play className="size-4"/>}
              <span>{ctl.playing ? '暂停' : '回放'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* 4. Sub-Tab Content (UX-28: Single column <1280px, 2 columns xl:1280px+) */}
      <div className="px-4 pb-5 md:px-6">
        {ctl.activeTab === 'process' && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.88fr)] items-start">
            {/* LEFT: OOCL Single-Axis Vertical Timeline + In-place Route Form */}
            <section
              id="ooclTimeline"
              aria-label="案件单轴竖向时间轴"
              className="rounded-xl border border-border/80 bg-card px-4 py-4 md:px-5 space-y-4 min-w-0"
            >
              {ctl.routeOpen && (
                <div aria-label="人工箱况签认" className="border-b border-border pb-4">
                  <RouteForm controller={ctl}/>
                </div>
              )}

              {canFoldClosed && (
                <button
                  type="button"
                  onClick={() => setShowAllClosedEntries(true)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-medium text-primary hover:underline"
                >
                  <ChevronRight className="size-4"/>
                  <span>展开早期记录（已折叠 {hiddenCount} 条已完成节点）</span>
                </button>
              )}
              {p.closed && showAllClosedEntries && model.entries.length > 9 && (
                <button
                  type="button"
                  onClick={() => setShowAllClosedEntries(false)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <ChevronDown className="size-4"/>
                  <span>折叠早期记录</span>
                </button>
              )}

              <ol className="oocl-axis" aria-label="时间轴节点">
                {displayedEntries.map((entry, idx) => {
                  const isLast = idx === displayedEntries.length - 1
                  const isSelected = selectedEntryId === entry.id
                  const isPlannedStop = entry.kind === 'planned-stop'
                  const showConflictFork =
                    entry.kind === 'conflict' && entry.verbatimReceipts && entry.verbatimReceipts.length > 1
                  const showCompareId = showConflictFork && decision.compare.length > 0

                  return (
                    <li
                      key={entry.id}
                      className={cn(
                        'oocl-axis-row',
                        isLast && 'is-last',
                        entry.dashedNext && 'dashed-next',
                        isPlannedStop && 'mt-3 pt-3 border-t border-dashed border-border',
                        isSelected && 'is-selected'
                      )}
                    >
                      <button
                        type="button"
                        data-node={entry.dataNode}
                        data-entry-id={entry.id}
                        aria-expanded={isSelected}
                        onClick={() => handleSelectEntry(entry.id)}
                        className={cn(
                          'oocl-axis-btn w-full text-left',
                          isSelected && 'selected'
                        )}
                      >
                        {/* Col 1: Timestamp + Optional Concise Tag */}
                        <div className="oocl-axis-time">
                          <div className="type-mono font-semibold text-foreground leading-snug">
                            {entry.timeText}
                          </div>
                          {entry.subTag && (
                            <div className={cn('text-[14px] leading-snug mt-0.5', toneTextClass(entry.tone))}>
                              {entry.subTag}
                            </div>
                          )}
                        </div>

                        {/* Col 2: Axis Rail */}
                        <div className="oocl-axis-rail" aria-hidden="true">
                          <AxisMarker kind={entry.kind} tone={entry.tone}/>
                          {!isLast && (
                            <span
                              className={cn(
                                'oocl-axis-line',
                                entry.dashedNext || entry.kind === 'plan' || entry.kind === 'gate'
                                  ? 'is-dashed'
                                  : entry.tone === 'bad'
                                    ? 'line-bad'
                                    : entry.tone === 'warn'
                                      ? 'line-warn'
                                      : ''
                              )}
                            />
                          )}
                        </div>

                        {/* Col 3: Milestone / Action Body */}
                        <div className="oocl-axis-body min-w-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span className="text-[15px] font-semibold text-foreground leading-snug">
                              {entry.title}
                            </span>
                            <span className="text-[14px] text-muted-foreground whitespace-nowrap">
                              {entry.locationOrParty}
                            </span>
                          </div>
                          {entry.summary && (
                            <p className="mt-1 text-[14px] leading-6 text-muted-foreground break-words">
                              {entry.summary}
                            </p>
                          )}
                          {entry.detailBullets && entry.detailBullets.length > 0 && !isSelected && (
                            <ul className="mt-1.5 space-y-1 text-[14px] text-[var(--bad)]">
                              {entry.detailBullets.slice(0, 3).map((reason, rIdx) => (
                                <li key={rIdx} className="flex items-start gap-1.5 leading-5">
                                  <X className="size-4 shrink-0 mt-0.5" aria-hidden="true"/>
                                  <span className="min-w-0 break-words">{reason}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {entry.kind !== 'conflict' && entry.occurredAt && entry.receivedAt && entry.lagMinutes && entry.lagMinutes > 0 ? (
                            <div className="mt-1 type-mono text-[14px] text-[var(--warn)]">
                              发生 {time(entry.occurredAt)} → 接收 {time(entry.receivedAt)}（+{entry.lagMinutes} 分钟）
                            </div>
                          ) : null}
                        </div>
                      </button>

                      {/* UX-01 / UX-08: Inline A/B Conflict Fork directly on the vertical timeline! */}
                      {showConflictFork && (
                        <div className="oocl-fork-wrap">
                          <div className="oocl-axis-time"/>
                          <div className="oocl-axis-rail" aria-hidden="true">
                            {!isLast && <span className={cn('oocl-axis-line', !entry.isArchived && 'line-bad')}/>}
                          </div>
                          <div
                            id={showCompareId ? 'compare' : undefined}
                            className="conflict-fork min-w-0"
                            aria-label="同号冲突回执分叉"
                          >
                            {entry.verbatimReceipts!.map((ev, bIdx) => {
                              const lag = delay(ev)
                              const BranchTag = showCompareId ? 'button' : 'div'
                              return (
                                <BranchTag
                                  key={ev.source + ev.eventId + ev.receivedAt + ev.kind}
                                  {...(showCompareId
                                    ? {
                                        type: 'button' as const,
                                        onClick: () => ctl.inspectReceipt(ev),
                                      }
                                    : {})}
                                  className={cn(
                                    'conflict-branch min-w-0',
                                    entry.isArchived && 'is-archived'
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[14px]">
                                    <span className={cn('font-semibold truncate', entry.isArchived ? 'text-muted-foreground' : 'text-[var(--bad)]')}>
                                      {bIdx === 0 ? '支线 A' : '支线 B'} · {names[ev.kind] ?? ev.kind}
                                    </span>
                                    <span className="type-mono text-muted-foreground shrink-0 whitespace-nowrap">
                                      {time(ev.receivedAt)}{lag > 0 ? ` +${lag}m` : ''}
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[14px] font-medium text-foreground leading-6 break-words">
                                    “{ev.payload.text}”
                                  </div>
                                  {showCompareId && (
                                    <div className="mt-1 inline-flex items-center gap-1 text-[14px] text-primary">
                                      <span>核对原文</span>
                                      <ArrowRight className="size-3.5"/>
                                    </div>
                                  )}
                                </BranchTag>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* OOCL-style inline Vessel Leg Marker along the vertical axis */}
                      {entry.vesselLegAfter && !isLast && (
                        <div className="oocl-vessel-leg" aria-label={`海运航段 ${entry.vesselLegAfter}`}>
                          <div className="oocl-axis-time"/>
                          <div className="oocl-axis-rail" aria-hidden="true">
                            <span className="oocl-axis-line"/>
                          </div>
                          <div className="flex items-center gap-2 py-1.5 text-[14px] font-medium text-muted-foreground">
                            <Ship className="size-4 shrink-0 text-primary"/>
                            <span className="type-mono text-foreground">{entry.vesselLegAfter}</span>
                          </div>
                        </div>
                      )}

                      {/* Flat Left-Border Indented Inline Inspector (UX-08, UX-32: Max 2 layers) */}
                      {isSelected && (
                        <div className="oocl-inline-inspector-wrap">
                          <div className="oocl-axis-time"/>
                          <div className="oocl-axis-rail" aria-hidden="true">
                            {!isLast && <span className="oocl-axis-line"/>}
                          </div>
                          <NodeInspectorPanel
                            entry={entry}
                            onClose={() => setSelectedEntryId(null)}
                            onViewEvidence={
                              entry.receiptIndex !== undefined
                                ? () => {
                                    ctl.choose(entry.receiptIndex!)
                                    ctl.setTab('evidence')
                                  }
                                : undefined
                            }
                            onTriggerAction={
                              entry.actionTrigger ? () => handleTriggerEntryAction(entry) : undefined
                            }
                          />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>

              {/* Keep #compare anchor when no unverified conflict exists */}
              {decision.compare.length === 0 && <div id="compare" hidden/>}
            </section>

            {/* RIGHT: Sticky, Progressive Case Details (UX-01, UX-10, UX-11, UX-12, UX-17, UX-33) */}
            <aside className="space-y-4 min-w-0 xl:sticky xl:top-4" aria-label="案件处置与详情">
              {p.closed ? (
                /* UX-33: Clean Read-Only Closure Archive Summary (No contradictory READY / red blocker) */
                <section className="rounded-xl border border-border/80 bg-card p-4 md:p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-bold text-foreground">结案归档摘要</h3>
                    <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--ok)]">
                      <CheckCircle2 className="size-4"/>
                      <span>已结案</span>
                    </span>
                  </div>
                  <dl className="dossier-dl">
                    <div className="dossier-row">
                      <dt>客户授权</dt>
                      <dd className="type-mono font-semibold text-foreground">{flow.fullBills}/{flow.affected} 完整授权</dd>
                    </div>
                    {flow.receiptAction && (
                      <div className="dossier-row">
                        <dt>操作回执</dt>
                        <dd id="executionReceiptPanel" className="type-mono font-semibold text-foreground">
                          {flow.receiptAction.event?.operationId}
                        </dd>
                      </div>
                    )}
                    <div className="dossier-row">
                      <dt>签收状态</dt>
                      <dd className="text-foreground">已核验签收凭证与费用授权</dd>
                    </div>
                  </dl>
                  <div id="blockerBox" data-blocked="false" className="pt-2 border-t border-border text-[14px] text-muted-foreground space-y-1">
                    <div id="blockerText">{flow.can}</div>
                    <div id="action" className="sr-only">{decision.action}</div>
                  </div>
                </section>
              ) : (
                /* Active Case Card 1: Current Verdict, Blockers & Next Step */
                <section className="rounded-xl border border-border/80 bg-card p-4 md:p-5 space-y-3">
                  <h3 className="text-[16px] font-bold text-foreground">当前判断</h3>
                  <div className="text-[15px] font-semibold text-foreground leading-snug">
                    {model.headline}
                  </div>

                  {/* Compact single-line arrow trail for Execution Reviews (UX-12) */}
                  {flow.allReviews.length > 0 && (
                    <div id="executionReviewPanel" className="rounded-lg border border-border bg-secondary/45 px-3 py-2.5 text-[14px] space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {flow.allReviews.map((rev: any, idx: number) => {
                          const allowed = rev.decision?.allowed === true
                          return (
                            <span key={rev.id} className="inline-flex items-center gap-1.5">
                              {idx > 0 && <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true"/>}
                              {allowed ? (
                                <CheckCircle2 className="size-4 text-[var(--ok)] shrink-0"/>
                              ) : (
                                <XCircle className="size-4 text-[var(--bad)] shrink-0"/>
                              )}
                              <span className={cn('font-semibold', allowed ? 'text-[var(--ok)]' : 'text-[var(--bad)]')}>
                                第 {idx + 1} 次 {allowed ? '允许办理' : '复核阻断'}
                              </span>
                            </span>
                          )
                        })}
                      </div>
                      <div className="text-muted-foreground">
                        {flow.latestReview?.decision?.allowed
                          ? '下一步：登记实际办理回执（系统不自动执行）。'
                          : [...(flow.latestReview?.decision?.reasons ?? []), ...(flow.latestReview?.decision?.missingEvidence ?? [])].slice(0, 2).join('；')}
                      </div>
                    </div>
                  )}

                  {/* Compact Execution Receipt Row */}
                  {flow.receiptAction && (
                    <div id="executionReceiptPanel" className="flex items-start gap-2 rounded-lg border border-border bg-secondary/45 px-3 py-2 text-[14px]">
                      <FileCheck2 className="size-4 text-[var(--ok)] shrink-0 mt-0.5"/>
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground">已登记回执 </span>
                        <span className="type-mono font-semibold text-foreground">{flow.receiptAction.event?.operationId}</span>
                        {flow.receiptAction.note && (
                          <p className="text-muted-foreground leading-6 mt-0.5">{flow.receiptAction.note}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Operational Boundary & Blockers (#blockerBox / #blockerText + #action) */}
                  <div
                    id="blockerBox"
                    data-blocked={flow.blocks.length ? 'true' : 'false'}
                    className="pt-2.5 border-t border-border space-y-2 text-[14px] leading-6"
                  >
                    <div id="blockerText" className="text-muted-foreground">
                      {flow.blocks.length > 0 ? (
                        <ul className="space-y-1">
                          {flow.blocks.slice(0, 3).map((b, i) => (
                            <li key={i} className="flex items-start gap-1.5 text-[var(--bad)] font-medium">
                              <XCircle className="size-4 shrink-0 mt-1" aria-hidden="true"/>
                              <span className="min-w-0 break-words">{b}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span>{flow.can}</span>
                      )}
                    </div>
                    <div className="flex items-start gap-1.5 text-foreground">
                      <ArrowRight className="size-4 text-primary shrink-0 mt-1" aria-hidden="true"/>
                      <span id="action" className="font-medium">{decision.action}</span>
                    </div>
                  </div>
                </section>
              )}

              {/* Card 2: Per-Bill Authorization Matrix (UX-10) */}
              <section id="billAuthPanel" className="rounded-xl border border-border/80 bg-card p-4 md:p-5 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-foreground">逐票授权</h3>
                  <span className="type-mono text-[14px] text-muted-foreground">
                    {flow.fullBills}/{flow.affected}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14px]">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-1.5 pr-2 font-medium whitespace-nowrap">分提单</th>
                        <th className="py-1.5 px-2 text-center font-medium whitespace-nowrap">船期</th>
                        <th className="py-1.5 px-2 text-center font-medium whitespace-nowrap">费用</th>
                        <th className="py-1.5 px-2 text-center font-medium whitespace-nowrap">范围</th>
                        <th className="py-1.5 pl-2 text-right font-medium whitespace-nowrap">状态</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {flow.billRows.map((bill: any) => {
                        const agreed: string[] = bill.agreed ?? []
                        const hasSchedule = agreed.includes('schedule')
                        const hasCost = agreed.includes('cost')
                        const hasScope = agreed.includes('scope')
                        return (
                          <tr key={bill.billId} data-bill-row={bill.billId}>
                            <td className="py-2.5 pr-2 align-top">
                              <div className="type-mono font-semibold text-foreground whitespace-nowrap">{bill.billId}</div>
                              {bill.sourceText && (
                                <div className="mt-1 text-[14px] text-muted-foreground leading-5">
                                  “{bill.sourceText}”
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-1.5 text-center align-top">
                              <TermMark ok={hasSchedule} label="船期"/>
                            </td>
                            <td className="py-2.5 px-1.5 text-center align-top">
                              <TermMark ok={hasCost} label="费用"/>
                            </td>
                            <td className="py-2.5 px-1.5 text-center align-top">
                              <TermMark ok={hasScope} label="范围"/>
                            </td>
                            <td className="py-2.5 pl-2 text-right align-top whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1.5">
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 font-medium',
                                    bill.tone === 'ok'
                                      ? 'text-[var(--ok)]'
                                      : bill.tone === 'bad'
                                        ? 'text-[var(--bad)]'
                                        : 'text-[var(--warn)]'
                                  )}
                                >
                                  {bill.tone === 'ok' ? (
                                    <Check className="size-4"/>
                                  ) : bill.tone === 'bad' ? (
                                    <X className="size-4"/>
                                  ) : (
                                    <Clock className="size-3.5"/>
                                  )}
                                  <span>{bill.status}</span>
                                </span>
                                {flow.visibility.authBtn && bill.tone !== 'ok' && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    data-authorize-bill={bill.billId}
                                    className="h-8 text-[14px] bg-card"
                                    onClick={() => ctl.openFlow('auth', bill.billId)}
                                  >
                                    <UserCheck className="size-4"/>
                                    <span>录入授权</span>
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Card 3: Proposal & Permits (UX-11: Restrained neutral KV + collapsible permits & ledger) */}
              <section className="rounded-xl border border-border/80 bg-card overflow-hidden">
                <div className="p-4 md:p-5 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[16px] font-bold text-foreground">方案与许可</h3>
                    <span className="type-mono text-[14px] text-muted-foreground">V{model.proposal.version}</span>
                  </div>

                  <dl className="dossier-dl">
                    <div className="dossier-row">
                      <dt>作业范围</dt>
                      <dd className="text-foreground">
                        <span className="font-medium">{model.proposal.operationLabel}</span>
                        {model.proposal.scopeLabels.length > 0 && (
                          <span className="text-muted-foreground ml-1.5">
                            （{model.proposal.scopeLabels.join('、')}）
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="dossier-row">
                      <dt>报价预算</dt>
                      <dd className="flex flex-wrap items-center gap-x-2">
                        <span className="type-mono font-medium text-foreground">{model.proposal.amountText}</span>
                        <span className="text-muted-foreground">预算 {model.proposal.budgetText}</span>
                        {!model.proposal.budgetOk && (
                          <span className="text-[var(--warn)] font-medium">待核预算</span>
                        )}
                      </dd>
                    </div>
                    <div className="dossier-row">
                      <dt>舱位交付</dt>
                      <dd className="flex flex-wrap items-center gap-x-3 text-foreground">
                        <span className={cn(model.proposal.spaceTone !== 'ok' && toneTextClass(model.proposal.spaceTone))}>
                          舱位{model.proposal.spaceLabel}
                        </span>
                        <span className="type-mono text-muted-foreground">目标 {model.proposal.deliveryDate}</span>
                      </dd>
                    </div>
                    <div className="dossier-row">
                      <dt>四项许可</dt>
                      <dd>
                        <details>
                          <summary className="inline-flex list-none items-center gap-1.5 font-medium text-foreground cursor-pointer hover:text-primary">
                            {verifiedPermits === model.proposal.permits.length ? (
                              <Check className="size-4 text-foreground"/>
                            ) : (
                              <AlertTriangle className="size-4 text-[var(--warn)]"/>
                            )}
                            <span className="type-mono">{verifiedPermits}/{model.proposal.permits.length}</span>
                            <span>已核实</span>
                          </summary>
                          <ul className="mt-2 space-y-1 text-[14px]">
                            {model.proposal.permits.map((pm) => (
                              <li key={pm.key} className="flex items-center gap-1.5">
                                {pm.tone === 'ok' ? (
                                  <Check className="size-4 text-foreground shrink-0"/>
                                ) : pm.tone === 'bad' ? (
                                  <X className="size-4 text-[var(--bad)] shrink-0"/>
                                ) : (
                                  <Clock className="size-3.5 text-[var(--warn)] shrink-0"/>
                                )}
                                <span className="text-foreground">{pm.label}</span>
                                <span className="text-muted-foreground">{pm.stateText}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </dd>
                    </div>
                  </dl>

                  {/* Stage 05 Milestones Continuation (#miles) */}
                  {flow.inFive && (
                    <div className="pt-3 border-t border-border">
                      <div className="text-[14px] font-medium text-muted-foreground mb-2">在途里程碑</div>
                      <div id="miles" className="grid gap-2 sm:grid-cols-2">
                        {flow.milestones.map((m: any) => (
                          <div key={m.key} className={cn('mile', m.state)}>
                            <b>
                              <span>{m.label}</span>
                              <span>{m.stateText}</span>
                            </b>
                            <small>计划 {m.planned} / 实际 {m.actual}</small>
                            <small>{m.owner}</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Collapsible Full Verification Details (#execDetails — no H-codes in summary, UX-35) */}
                <details id="execDetails" className="border-t border-border bg-background/40">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 px-4 py-3 md:px-5 text-[14px] font-medium text-muted-foreground hover:text-foreground">
                    <span>办理核验明细</span>
                    <ChevronDown className="size-4"/>
                  </summary>
                  <div id="execGrid" className="execGrid grid gap-3 border-t border-border bg-card p-4 md:p-5">
                    {flow.inFive ? <FiveSections flow={flow}/> : <FourSections flow={flow}/>}
                  </div>
                </details>
              </section>
            </aside>
          </div>
        )}

        {ctl.activeTab === 'evidence' && (
          <EvidencePage controller={ctl}/>
        )}

        {ctl.activeTab === 'records' && (
          <RecordsPage controller={ctl} onExport={onExport}/>
        )}
      </div>
    </div>
  )
}

function VerdictIcon({tone, closed}: {tone: 'bad' | 'warn' | 'ok'; closed: boolean}) {
  if (closed) return <CheckCircle2 className="size-5 text-[var(--ok)] shrink-0" aria-hidden="true"/>
  if (tone === 'bad') return <XCircle className="size-5 text-[var(--bad)] shrink-0" aria-hidden="true"/>
  if (tone === 'warn') return <AlertTriangle className="size-5 text-[var(--warn)] shrink-0" aria-hidden="true"/>
  return <CheckCircle2 className="size-5 text-primary shrink-0" aria-hidden="true"/>
}

function TermMark({ok, label}: {ok: boolean; label: string}) {
  return ok ? (
    <Check className="size-4 mx-auto text-foreground" aria-label={`${label}已同意`}/>
  ) : (
    <Minus className="size-4 mx-auto text-muted-foreground/60" aria-label={`${label}未确认`}/>
  )
}

function toneTextClass(tone: string) {
  if (tone === 'bad') return 'text-[var(--bad)] font-semibold'
  if (tone === 'warn') return 'text-[var(--warn)] font-semibold'
  if (tone === 'ok') return 'text-foreground font-medium'
  if (tone === 'info' || tone === 'gate') return 'text-primary font-medium'
  return 'text-muted-foreground'
}

function AxisMarker({kind, tone}: {kind: AxisEntry['kind']; tone: AxisEntry['tone']}) {
  if (kind === 'conflict' || kind === 'missed') {
    return (
      <span className={cn('oocl-marker', `marker-${tone}`)}>
        <XCircle className="size-4"/>
      </span>
    )
  }
  if (kind === 'pending') {
    return (
      <span className="oocl-marker marker-warn">
        <AlertTriangle className="size-4"/>
      </span>
    )
  }
  if (kind === 'gate') {
    return (
      <span className={cn('oocl-marker is-gate', `marker-${tone}`)}>
        <ShieldAlert className="size-4"/>
      </span>
    )
  }
  if (kind === 'action') {
    return (
      <span className={cn('oocl-marker', `marker-${tone}`)}>
        {tone === 'bad' ? <XCircle className="size-4"/> : <Check className="size-3.5"/>}
      </span>
    )
  }
  if (kind === 'plan' || kind === 'planned-stop') {
    return (
      <span className="oocl-marker">
        <Clock className="size-3.5"/>
      </span>
    )
  }
  if (kind === 'milestone' || kind === 'reply') {
    return (
      <span className={cn('oocl-dot', tone === 'warn' && 'dot-warn', tone === 'bad' && 'dot-bad')}/>
    )
  }
  return (
    <span className="oocl-marker">
      <Circle className="size-3.5"/>
    </span>
  )
}

/* UX-08 / UX-32: Flat left-bordered indented detail panel (no 4-layer nested cards, Chinese field names) */
function NodeInspectorPanel({
  entry,
  onClose,
  onViewEvidence,
  onTriggerAction,
}: {
  entry: AxisEntry
  onClose: () => void
  onViewEvidence?: () => void
  onTriggerAction?: () => void
}) {
  return (
    <div
      id="nodeInspector"
      className={cn(
        'my-2 border-l-2 pl-4 py-2 space-y-2.5 text-[14px]',
        entry.tone === 'bad'
          ? 'border-l-[var(--bad)]'
          : entry.tone === 'warn'
            ? 'border-l-[var(--warn)]'
            : 'border-l-primary'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-semibold text-foreground">{entry.title}</div>
        <button
          type="button"
          aria-label="关闭节点详情"
          onClick={onClose}
          className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground shrink-0"
        >
          <X className="size-4"/>
        </button>
      </div>

      {entry.verbatimReceipts && entry.verbatimReceipts.length > 0 ? (
        <div className="space-y-3">
          {entry.verbatimReceipts.map((r, idx) => {
            const lag = delay(r)
            return (
              <div key={r.eventId + r.receivedAt + r.kind} className={cn(idx > 0 && 'pt-2.5 border-t border-border/70')}>
                {entry.verbatimReceipts!.length > 1 && (
                  <div className="font-semibold text-foreground mb-1">
                    {idx === 0 ? '回执 A' : '回执 B'}（{r.source} · {names[r.kind] ?? r.kind}）
                  </div>
                )}
                <p className="text-[15px] font-medium text-foreground leading-relaxed mb-2">
                  “{r.payload.text}”
                </p>
                <dl className="dossier-dl">
                  <div className="dossier-row">
                    <dt>编号</dt>
                    <dd className="type-mono text-foreground">{r.eventId}</dd>
                  </div>
                  <div className="dossier-row">
                    <dt>来源</dt>
                    <dd className="text-foreground">{r.source}</dd>
                  </div>
                  <div className="dossier-row" data-field="occurredAt">
                    <dt>发生时间</dt>
                    <dd className="type-mono text-foreground">{day(r.occurredAt)} {time(r.occurredAt)}</dd>
                  </div>
                  <div className="dossier-row" data-field="receivedAt">
                    <dt>接收时间</dt>
                    <dd className="type-mono text-foreground">
                      {day(r.receivedAt)} {time(r.receivedAt)}
                      {lag > 0 ? `（延迟 ${lag} 分钟）` : '（实时）'}
                    </dd>
                  </div>
                </dl>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="space-y-1.5 text-foreground leading-6">
          {entry.summary && <p>{entry.summary}</p>}
          {entry.detailBullets && entry.detailBullets.length > 0 && (
            <ul className="space-y-1 text-[var(--bad)]">
              {entry.detailBullets.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <X className="size-4 shrink-0 mt-1" aria-hidden="true"/>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {entry.consequence && (
        <p className="text-muted-foreground leading-6">{entry.consequence}</p>
      )}

      {(onViewEvidence || onTriggerAction) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {onTriggerAction && entry.actionLabel && (
            <Button type="button" size="sm" className="cta-primary text-[14px]" onClick={onTriggerAction}>
              {entry.actionLabel}
            </Button>
          )}
          {onViewEvidence && (
            <Button type="button" variant="outline" size="sm" className="text-[14px]" onClick={onViewEvidence}>
              在回执原文页核对
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function routeSelectIndices(ctl: CaseController) {
  const indices: number[] = []
  for (let i = 0; i < 3; i++) {
    indices.push(i)
    if (ctl.answers[i] !== false) break
  }
  return indices
}

function controllerQuestion(i: number) {
  return ['首程已装船？', '已还重箱进场？', '已提空箱？'][i]
}

function questionOutcomeHint(i: number, val: boolean | null): string {
  if (i === 0) {
    if (val === true) return '05 已装船及中转'
    if (val === false) return '继续核对重箱进场'
    return '暂存待核实'
  }
  if (i === 1) {
    if (val === true) return '04 已进场未装船'
    if (val === false) return '继续核对是否提空箱'
    return '暂存待核实'
  }
  if (val === true) return '03 已提箱未进场'
  if (val === false) return '02 未提空箱'
  return '暂存待核实'
}

/* UX-23: Inline route form inside timeline context, clear decision-tree arrow preview, calm pre-submit guidance */
function RouteForm({controller: ctl}: {controller: CaseController}) {
  const [attempted, setAttempted] = useState(false)
  const preview = ctl.previewRoute()
  const showError = Boolean(ctl.routeError) || (attempted && Boolean(preview.error))
  const pathLabel = routeLabels[preview.result] ?? preview.result
  const guidanceText = ctl.routeError || (preview.error ? `${pathLabel}（${preview.error}）` : [pathLabel, preview.hint].filter(Boolean).join(' · '))
  const tone = showError ? 'bad' : preview.result === 'VERIFY' ? 'warn' : 'ok'

  function submit(e: FormEvent) {
    e.preventDefault()
    setAttempted(true)
    ctl.submitRoute()
  }

  return (
    <form id="routeForm" onSubmit={submit} className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-bold text-foreground">核对箱况并签认分流</h3>
        <span className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <ArrowRight className="size-4 text-primary"/>
          <strong className="text-foreground">{pathLabel}</strong>
        </span>
      </div>

      <div id="choices" className="space-y-2.5">
        {routeSelectIndices(ctl).map((i) => {
          const rawVal = ctl.answers[i] ?? null
          const value = String(rawVal)
          return (
            <div key={i} className="grid gap-2 sm:grid-cols-[160px_140px_minmax(0,1fr)] sm:items-center">
              <label htmlFor={'check' + i} className="text-[14px] font-medium text-foreground">
                {controllerQuestion(i)}
              </label>
              <Select value={value} onValueChange={(v) => ctl.updateAnswer(i, v)}>
                <SelectTrigger id={'check' + i} data-value={value} className="h-9 bg-card text-[14px]">
                  <SelectValue/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="null" data-value="null" className="text-[14px]">待核实</SelectItem>
                  <SelectItem value="true" data-value="true" className="text-[14px]">是</SelectItem>
                  <SelectItem value="false" data-value="false" className="text-[14px]">否</SelectItem>
                </SelectContent>
              </Select>
              <div className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true"/>
                <span>{questionOutcomeHint(i, rawVal)}</span>
              </div>
            </div>
          )
        })}
      </div>

      {ctl.policyKeys().length > 0 && (
        <div className="grid gap-3 rounded-md border border-[var(--ai-bd)] bg-[var(--ai-bg)] p-3 md:grid-cols-2" aria-label="A5 追加证据条件">
          {ctl.policyKeys().map((key) => {
            const raw = ctl.policyFacts[key] === true ? 'Y' : ctl.policyFacts[key] === false ? 'N' : ''
            return (
              <label key={key} className="field-label">
                <span className="text-[var(--ai)] font-semibold">{key}</span>
                <Select value={raw || 'NULL'} onValueChange={(v) => ctl.updatePolicyFact(key, v === 'NULL' ? '' : v)}>
                  <SelectTrigger data-fact={key} data-value={raw} className="h-9 bg-card text-[14px]">
                    <SelectValue placeholder="待核实"/>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NULL" data-value="" className="text-[14px]">待核实</SelectItem>
                    <SelectItem value="Y" data-value="Y" className="text-[14px]">是</SelectItem>
                    <SelectItem value="N" data-value="N" className="text-[14px]">否</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            )
          })}
        </div>
      )}

      <div>
        <label htmlFor="reason" className="mb-1.5 block text-[14px] font-medium">
          核实依据与说明
        </label>
        <Textarea
          id="reason"
          rows={2}
          maxLength={400}
          value={ctl.reason}
          onChange={(e) => ctl.updateReason(e.target.value)}
          placeholder="写明船司或码头回复内容，例如：船公司回复未装船，码头确认重箱已在场内。"
          className="text-[14px]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          id="routeResult"
          aria-live="polite"
          data-tone={tone}
          className={cn(
            'route-result inline-flex items-start gap-1.5 min-w-0',
            showError ? 'text-[var(--bad)] font-semibold' : 'text-muted-foreground'
          )}
        >
          {showError && <AlertTriangle className="size-4 shrink-0 mt-0.5"/>}
          <span className="break-words">{guidanceText}</span>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button type="button" variant="outline" id="cancelRoute" onClick={() => ctl.cancelRoute()}>
            取消
          </Button>
          <Button type="submit" id="submitRoute" disabled={!!preview.error} className="cta-primary">
            {preview.result === 'VERIFY' ? '保存待核实' : '确认分流'}
          </Button>
        </div>
      </div>
    </form>
  )
}

function FourSections({flow}: {flow: any}) {
  const proposal = flow.proposal
  const budgetOk = proposal.amount != null && proposal.budget != null && proposal.amount <= proposal.budget
  const spaceLabel = flow.spaceNames[proposal.space.state] ?? proposal.space.state
  return (
    <>
      <section>
        <h3>H13–H14 手续、许可、报价与舱位</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {flow.permitChips.map((chip: any) => (
            <span key={chip.key} className="inline-flex items-center gap-1 text-[14px]">
              {chip.tone === 'ok' ? <Check className="size-4"/> : <AlertTriangle className="size-4 text-[var(--warn)]"/>}
              <span>{chip.label}</span>
            </span>
          ))}
        </div>
        <div className="exec-row">
          <span className="text-muted-foreground">报价 / 预算</span>
          <strong className="type-mono">
            {proposal.amount ?? '待定'} {proposal.currency} / {proposal.budget ?? '待定'}
          </strong>
          <span className={budgetOk ? 'text-muted-foreground' : 'text-[var(--warn)] font-medium'}>
            {budgetOk ? '预算内' : '待核预算'}
          </span>
        </div>
        <div className="exec-row">
          <span className="text-muted-foreground">舱位</span>
          <span>{spaceLabel}</span>
        </div>
      </section>
      <section>
        <h3>H15–H16 授权与办理</h3>
        <div className="space-y-1">
          {flow.billRows.map((row: any) => (
            <div key={row.billId} className="flex items-center justify-between gap-2 text-[14px]">
              <span className="type-mono font-medium">{row.billId}</span>
              <span className={toneTextClass(row.tone)}>{row.status}</span>
            </div>
          ))}
        </div>
        <div className="exec-row text-muted-foreground">
          <span>复核：{flow.reviewText}</span>
          <span>回执：{flow.receiptAction ? flow.receiptAction.event?.operationId : '未登记'}</span>
        </div>
      </section>
    </>
  )
}

function FiveSections({flow}: {flow: any}) {
  const p = flow.p
  const conn = p.tracking.connection
  const connState = flow.milestoneStateText[conn.state] ?? conn.state
  const arrAt = p.tracking.milestones[1].actualAt
    ? `${day(p.tracking.milestones[1].actualAt)} ${time(p.tracking.milestones[1].actualAt)}`
    : '无凭证'
  const delAt = p.tracking.milestones[3].actualAt
    ? `${day(p.tracking.milestones[3].actualAt)} ${time(p.tracking.milestones[3].actualAt)}`
    : '无凭证'
  const excText = p.tracking.exception
    ? '确认失约已留档' + (p.tracking.reassessmentRequired ? '，待重评' : '，已重评')
    : '未失约'
  const planned = conn.plannedAt ? `${day(conn.plannedAt)} ${time(conn.plannedAt)}` : '—'
  const actual = conn.actualAt ? `${day(conn.actualAt)} ${time(conn.actualAt)}` : '—'

  return (
    <>
      <section>
        <h3>H17–H18 转运、ETA 与客户核对</h3>
        <div className="exec-row">
          <span className="text-muted-foreground">接驳状态</span>
          <strong className="font-medium">{connState}</strong>
        </div>
        <p className="type-mono text-muted-foreground">计划 {planned} / 实际 {actual}</p>
        <div className="exec-row text-muted-foreground">
          <span>到港：{arrAt}</span>
          <span>送达：{delAt}</span>
        </div>
        <p className="text-muted-foreground">未收到改运或增费授权时只继续跟踪。</p>
      </section>
      <section>
        <h3>H19–H20 接驳复核、单证与办理</h3>
        <div className="exec-row text-muted-foreground">
          <span>{excText}</span>
          <span>复核：{flow.reviewText}</span>
          <span>回执：{flow.receiptAction ? flow.receiptAction.event?.operationId : '未登记'}</span>
        </div>
        <div className="space-y-1">
          {flow.billRows.map((row: any) => (
            <div key={row.billId} className="flex items-center justify-between gap-2 text-[14px]">
              <span className="type-mono font-medium">{row.billId}</span>
              <span className={toneTextClass(row.tone)}>{row.status}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
