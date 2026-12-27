import {useEffect, useMemo, useState, type FormEvent, type ReactNode} from 'react'
import {ChevronDown, ChevronUp, ClipboardCheck} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, routeLabels, time} from './controller.ts'
import {buildSwimlaneModel, type SwimlaneNode} from './swimlane-model.ts'
import {SwimlaneChart} from './SwimlaneChart.tsx'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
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

export function ProcessPage({controller: ctl}: {controller: CaseController}) {
  const c = ctl.c
  const x = ctl.x
  const decision = ctl.decisionView()
  const flow = ctl.flowView()
  const p = flow.p
  const historic = ctl.pos < c.events.length - 1

  const model = useMemo(
    () => buildSwimlaneModel(ctl),
    [ctl, ctl.caseIndex, ctl.pos, ctl.getVersion()]
  )

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [activeRuleId, setActiveRuleId] = useState<string | null>(null)
  const [dockOpen, setDockOpen] = useState(false)

  // Cleanly reset transient selection & drawers when switching cases
  useEffect(() => {
    setSelectedNodeId(null)
    setActiveRuleId(null)
    setDockOpen(false)
  }, [ctl.caseIndex])

  // Clear selection if rewinding cursor hides the selected node
  useEffect(() => {
    if (selectedNodeId && !model.catalog[selectedNodeId]) {
      setSelectedNodeId(null)
    }
    if (activeRuleId && !model.rules.some((r) => r.id === activeRuleId)) {
      setActiveRuleId(null)
    }
  }, [model, selectedNodeId, activeRuleId])

  // Global Esc closes signoff form or clears selected swimlane node
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (ctl.flowOpen) return
      if (ctl.routeOpen) {
        ctl.cancelRoute()
      } else if (selectedNodeId) {
        setSelectedNodeId(null)
        setActiveRuleId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [ctl, ctl.flowOpen, ctl.routeOpen, selectedNodeId])

  function handleSelectNode(nodeId: string | null, toggle = true) {
    if (!nodeId || (toggle && selectedNodeId === nodeId)) {
      setSelectedNodeId(null)
      setActiveRuleId(null)
      return
    }
    setSelectedNodeId(nodeId)
    const node = model.catalog[nodeId]
    const matchedRule = model.rules.find(
      (r) => (node && node.rules.includes(r.id)) || r.nodes.includes(nodeId)
    )
    setActiveRuleId(matchedRule ? matchedRule.id : null)
  }

  function handleSelectRule(ruleId: string, keepDock = false) {
    if (activeRuleId === ruleId && !keepDock) {
      setActiveRuleId(null)
      return
    }
    setActiveRuleId(ruleId)
    const rule = model.rules.find((r) => r.id === ruleId)
    if (rule) {
      const firstValid = rule.nodes.find((nid) => Boolean(model.catalog[nid]))
      if (firstValid) setSelectedNodeId(firstValid)
    }
  }

  function openRouteDrawer() {
    ctl.openRoute()
    requestAnimationFrame(() => {
      document.getElementById('routeForm')?.scrollIntoView({behavior: 'smooth', block: 'nearest'})
    })
  }

  function handleTriggerNodeAction(node: SwimlaneNode) {
    if (node.actionTrigger === 'route') {
      openRouteDrawer()
      return
    }
    if (node.actionTrigger === 'flow') {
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

  // Visible flow actions & sole primary CTA resolution
  const visibleActions = actionDefs.filter(([id]) => (flow.visibility as Record<string, boolean>)[id])
  const primaryFlowDef = visibleActions.find(([id]) => id === flow.primaryAction)
  const secondaryFlowDefs = visibleActions.filter(([id]) => id !== flow.primaryAction)
  const routeIsSolePrimary = !primaryFlowDef && !p.closed

  // Determine calm vs emphatic CTA styling (READY stays calm; CHECK missed uses amber; STOP conflict uses crimson)
  function primaryCtaClass(): string {
    if (flow.primaryAction === 'reassessBtn') return 'cta-check'
    if (flow.primaryTone === 'danger') return 'cta-stop'
    if (flow.primaryTone === 'ok') return 'cta-ok-solid'
    if (model.verdictCode === 'READY') return 'cta-ready'
    if (model.verdictCode === 'CHECK') return 'cta-check'
    return 'cta-primary'
  }

  const routeTitleText = c.transfer ? `厦门 → ${c.transfer} → ${c.port}` : `厦门 → ${c.port}`
  const passCount = model.rules.filter((r) => r.status === 'pass').length
  const issueRules = model.rules.filter((r) => r.status !== 'pass')
  const verifiedPermits = flow.permitChips.filter((ch: any) => ch.tone === 'ok').length
  const execSummaryTag = flow.inFive
    ? `授权 ${flow.fullBills}/${flow.affected} · ${p.tracking.exception ? '失约已留档' : '在途跟踪'}`
    : `授权 ${flow.fullBills}/${flow.affected} · 许可 ${verifiedPermits}/${flow.permitChips.length}`
  const activeBox = x.records.some((row: any) => row.boxId) ? c.box : '待分配箱号'
  const deliveryTarget = flow.proposal?.deliveryDate ? flow.proposal.deliveryDate.slice(5).replace('-', '/') : ''
  const ownerSub = p.closed
    ? '只读留痕'
    : p.stage === '04'
      ? `V${flow.proposal.version} ¥${flow.proposal.amount ?? '待定'}`
      : p.tracking.connection.plannedAt
        ? `原计划 ${time(p.tracking.connection.plannedAt)}`
        : deliveryTarget
          ? `预计交付 ${deliveryTarget}`
          : ''

  // Active evidence displayed in the converged causal dock
  const activeRuleObj = model.rules.find((r) => r.id === activeRuleId) ?? null
  const selectedNodeObj = selectedNodeId ? model.catalog[selectedNodeId] ?? null : null
  const dockReceipt =
    selectedNodeObj?.receipt ??
    (activeRuleObj?.evidenceReceiptIdx !== undefined ? ctl.rows()[activeRuleObj.evidenceReceiptIdx] : null) ??
    ctl.c.events[ctl.pos]

  return (
    <div className="flex-1 flex flex-col">
      {/* 1. Unified Case Judgment & Action Band (Integrated above Swimlane) */}
      <section className="judgment-band" data-tone={model.verdictTone} aria-label="案件裁决与主操作">
        <div className="mx-auto max-w-[1440px] px-3 py-3 md:px-5 md:py-3.5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Destination + Status + Verdict */}
            <div className="flex flex-col gap-1.5 min-w-0 lg:flex-row lg:items-center lg:gap-4 lg:flex-wrap">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 id="heading" className="type-display text-foreground">
                  {routeTitleText}
                </h1>
                <span className="type-mono text-muted-foreground">
                  {c.code} · {c.id}
                </span>
                <span id="replayPill" hidden={!historic} className="replay-pill">
                  <span>历史回放</span>
                  <button type="button" id="backLatest" onClick={() => ctl.seekAndStop(c.events.length - 1)}>
                    回到最新
                  </button>
                </span>
              </div>

              <span className="hidden h-6 w-px bg-border lg:block" aria-hidden="true"/>

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Badge
                  id="headBadge"
                  data-tone={model.verdictTone}
                  variant="outline"
                  className={cn('status-badge type-mono font-bold', `tone-${model.verdictTone}`)}
                >
                  {model.verdictGlyph} {model.verdictCode}
                </Badge>
                <span
                  id="flowState"
                  data-tone={flow.flowTone}
                  className={cn(
                    'text-[14px] font-semibold',
                    model.verdictTone === 'bad'
                      ? 'text-[var(--bad)]'
                      : model.verdictTone === 'warn'
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--ok)]'
                  )}
                >
                  {flow.flowStateText}
                </span>
                <span className="text-border">·</span>
                <span id="state" aria-live="polite" className="text-[14px] font-medium text-muted-foreground">
                  {ctl.status(x)}
                </span>
                <span className="text-border hidden sm:inline">·</span>
                <span id="decisionTitle" className="text-[15px] font-semibold text-foreground">
                  {decision.title}
                </span>
              </div>
            </div>

            {/* Right: Next Owner + Sole Primary CTA + Secondary Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end shrink-0">
              <div id="ownerBox" className="text-left lg:text-right">
                <div id="ownerText" className="text-[15px] font-semibold text-foreground leading-tight">
                  {p.nextOwner}
                </div>
                {ownerSub && (
                  <div className="type-mono text-muted-foreground leading-tight mt-0.5">{ownerSub}</div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {primaryFlowDef && (
                  <Button
                    key={primaryFlowDef[0]}
                    type="button"
                    id={primaryFlowDef[0]}
                    data-tone={flow.primaryTone === 'danger' ? 'danger' : flow.primaryTone === 'ok' ? 'ok' : undefined}
                    className={cn('h-9 px-4 text-[14px] font-semibold', primaryCtaClass())}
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
                        ? cn(
                            'px-4 font-semibold',
                            decision.alert === 'block' || p.manualStatus?.reviewRequired
                              ? 'cta-stop'
                              : model.verdictCode === 'CHECK'
                                ? 'cta-check'
                                : 'cta-primary'
                          )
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
                      {secondaryFlowDefs.map(([id, mode, label]) => (
                        <DropdownMenuItem key={id} id={id} className="text-[14px]" onSelect={() => ctl.openFlow(mode)}>
                          {label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1b. Inline Human Sign-off Drawer (Hidden by default, opens directly under Judgment Band) */}
      {ctl.routeOpen && (
        <section className="signoff-drawer" aria-label="人工箱况签认">
          <div className="mx-auto max-w-[1440px] px-3 py-3.5 md:px-5">
            <RouteForm controller={ctl}/>
          </div>
        </section>
      )}

      {/* 2. HERO STAGE: Swimlane Canvas + Converged Causal & Handling Bar */}
      <div className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-3.5 md:px-5 md:py-4 space-y-3.5">
        {/* Swimlane Hero + Stage-05 Continuation Milestones */}
        <div>
          <SwimlaneChart
            controller={ctl}
            model={model}
            selectedNodeId={selectedNodeId}
            activeRuleId={activeRuleId}
            dockOpen={dockOpen}
            onSelectNode={handleSelectNode}
            onSelectRule={handleSelectRule}
            onToggleDock={(force) => setDockOpen((prev) => (typeof force === 'boolean' ? force : !prev))}
            onTriggerNodeAction={handleTriggerNodeAction}
          />

          {/* Stage-05 Post-Loading Milestones Continuation (Only visible in 05/Closed) */}
          {flow.inFive && (
            <div className="miles-strip rounded-b-lg border-x border-b border-border -mt-1.5 pt-3">
              <div id="miles" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {flow.milestones.map((m: any) => (
                  <div key={m.key} className={cn('mile', m.state)}>
                    <b>
                      <span>{m.label}</span>
                      <span>{m.stateText}</span>
                    </b>
                    <small>计划 {m.planned} · 实际 {m.actual}</small>
                    <small>{m.owner}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Unverified Conflict Verbatim Comparison Strip (#compare — visible ONLY while conflict is unverified) */}
        {decision.compare.length > 0 ? (
          <div id="compare" className="grid gap-2.5 md:grid-cols-2" aria-label="同号冲突回执对比">
            {decision.compare.map((ev: any, idx: number) => (
              <button
                key={ev.source + ev.eventId + ev.receivedAt}
                type="button"
                onClick={() => ctl.inspectReceipt(ev)}
                className="conflict-card"
              >
                <div className="flex items-center justify-between gap-2 text-[13px] text-[var(--bad)] font-semibold">
                  <span className="type-mono">
                    {idx === 0 ? '◆ 冲突回执 A' : '◇ 冲突回执 B'} · {ev.source} · {time(ev.receivedAt)} 收到
                  </span>
                  <span>查看原文 →</span>
                </div>
                <div className="mt-1.5 text-[15px] font-semibold text-foreground leading-snug">
                  {ev.payload.text}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div id="compare" hidden/>
        )}

        {/* 3. Converged Rules, Checkpoints & Handling Bar (Details collapsed by default) */}
        <section className="causal-shell" aria-label="办理关口与规则依据">
          {/* Compact 6-Gate Handling Strip (#phaseLine) */}
          <div id="phaseLine" className="phase-strip">
            {flow.phases.map((phase: any) => (
              <div key={phase.name} className={cn('phase-cell', phase.tone && 'tone-' + phase.tone)}>
                <span>{phase.name}</span>
                <b>{phase.value}</b>
              </div>
            ))}
          </div>

          {/* Converged Rules Summary Toggle */}
          <button
            type="button"
            id="causalToggle"
            className="causal-summary"
            aria-expanded={dockOpen}
            aria-controls="causalDock"
            onClick={() => setDockOpen((v) => !v)}
          >
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="text-[14px] font-semibold text-foreground whitespace-nowrap">规则依据与原文</span>
              <span className="type-mono rounded bg-secondary px-2 py-0.5 text-muted-foreground whitespace-nowrap">
                {passCount}/{model.rules.length} 满足
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {issueRules.length > 0 ? (
                  issueRules.map((rule) => (
                    <span
                      key={rule.id}
                      className={cn(
                        'cs-pill',
                        rule.status,
                        activeRuleId === rule.id && 'linked'
                      )}
                    >
                      <span>{rule.status === 'fail' ? '✕' : '?'}</span>
                      <span className="truncate">{rule.name}</span>
                    </span>
                  ))
                ) : (
                  <span className="cs-pill pass">✓ 全部规则满足，无阻断项</span>
                )}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-medium text-muted-foreground whitespace-nowrap shrink-0">
              {dockOpen ? '收起规则与原文' : '展开规则与原文'}
              {dockOpen ? <ChevronUp className="size-4"/> : <ChevronDown className="size-4"/>}
            </span>
          </button>

          {/* Expandable 2-Column Rules & Verbatim Evidence Dock (Bidirectionally synced with Swimlane) */}
          {dockOpen && (
            <div id="causalDock" className="grid border-t border-border bg-background lg:grid-cols-[44%_56%]">
              <div className="p-4 border-b lg:border-b-0 lg:border-r border-border">
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <span className="text-[14px] font-semibold text-muted-foreground">规则依据</span>
                  <span className="type-mono text-muted-foreground">{passCount}/{model.rules.length}</span>
                </div>
                <div className="rounded-md border border-border bg-card overflow-hidden">
                  {model.rules.map((rule) => {
                    const sym = rule.status === 'pass' ? '✓' : rule.status === 'fail' ? '✕' : '?'
                    return (
                      <button
                        key={rule.id}
                        type="button"
                        data-s={rule.status}
                        className={cn('rule-row', activeRuleId === rule.id && 'active')}
                        onClick={() => handleSelectRule(rule.id, false)}
                      >
                        <span
                          className={cn(
                            'type-mono font-bold text-center',
                            rule.status === 'pass'
                              ? 'text-[var(--ok)]'
                              : rule.status === 'fail'
                                ? 'text-[var(--bad)]'
                                : 'text-[var(--warn)]'
                          )}
                        >
                          {sym}
                        </span>
                        <span className={cn('truncate text-foreground', rule.status === 'fail' && 'font-semibold')}>
                          {rule.name}
                        </span>
                        <span className="type-mono text-muted-foreground whitespace-nowrap">{rule.ref}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <span className="text-[14px] font-semibold text-muted-foreground">
                    {model.hasConflictFreeze && (!selectedNodeObj || selectedNodeObj.evidenceMode === 'conflictPair')
                      ? '同号冲突原文对照'
                      : '对应回执原文'}
                  </span>
                  <span className="type-mono text-muted-foreground">
                    {dockReceipt ? `${dockReceipt.source} · ${dockReceipt.eventId}` : ''}
                  </span>
                </div>

                {model.hasConflictFreeze &&
                model.conflictReceipts.length >= 2 &&
                (!selectedNodeObj || selectedNodeObj.evidenceMode === 'conflictPair') ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {model.conflictReceipts.slice(0, 2).map((ev, idx) => (
                      <div
                        key={ev.eventId + ev.receivedAt + ev.kind}
                        className="rounded-md border border-[var(--bad-bd)] border-t-2 border-t-[var(--bad)] bg-card p-3.5"
                      >
                        <div className="type-mono flex justify-between text-[var(--bad)] font-semibold mb-1.5">
                          <span>{idx === 0 ? '◆ 回执 A' : '◇ 回执 B'}</span>
                          <span>{day(ev.receivedAt)} {time(ev.receivedAt)}</span>
                        </div>
                        <p className="text-[15px] font-semibold text-foreground leading-relaxed">
                          “{ev.payload.text}”
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-md border border-border border-l-3 border-l-[var(--primary)] bg-card p-3.5">
                    <p className="text-[15px] font-medium text-foreground leading-relaxed">
                      “{dockReceipt?.payload?.text ?? selectedNodeObj?.text ?? ''}”
                    </p>
                    {dockReceipt && (
                      <div className="type-mono mt-2.5 flex flex-wrap justify-between gap-2 text-muted-foreground">
                        <span>{dockReceipt.source} · {dockReceipt.eventId}</span>
                        <span>发生 {day(dockReceipt.occurredAt)} {time(dockReceipt.occurredAt)} → 接收 {day(dockReceipt.receivedAt)} {time(dockReceipt.receivedAt)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Concise Inline Handling & Blocker Summary (#blockerBox / #blockerText + #action) */}
          <div
            id="blockerBox"
            data-blocked={flow.blocks.length ? 'true' : 'false'}
            className="blocker-inline flex flex-col gap-1 md:flex-row md:items-center md:justify-between md:gap-4"
          >
            <div id="blockerText" className="min-w-0">
              <span>
                {flow.can}
                {flow.blocks.length > 0 ? (
                  <>
                    {' '}
                    <span className="blk-alert">阻断：{flow.blocks.slice(0, 3).join('；')}</span>
                  </>
                ) : (
                  ' 当前无新增阻断。'
                )}
              </span>
            </div>
            <div className="shrink-0 text-muted-foreground">
              <span id="action" className="font-medium text-foreground">{decision.action}</span>
            </div>
          </div>

          {/* Collapsible Compliance, Cost & Authorization Details (#execDetails — collapsed by default) */}
          <details id="execDetails" className="border-t border-border bg-card">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-background">
              <span className="whitespace-nowrap">费用、授权与办理依据</span>
              <span className="type-mono truncate text-muted-foreground">{execSummaryTag}</span>
            </summary>
            <div id="execGrid" className="execGrid grid gap-3 border-t border-border bg-background p-4 md:grid-cols-2">
              {flow.inFive ? <FiveSections flow={flow}/> : <FourSections flow={flow}/>}
            </div>
          </details>
        </section>
      </div>

      {/* 4. Whisper-Quiet Metadata Footer */}
      <footer className="mt-auto border-t border-border bg-card">
        <div className="mx-auto max-w-[1440px] px-3 py-2.5 md:px-5 flex flex-wrap items-center justify-between gap-3">
          <div id="meta" className="type-mono flex flex-wrap items-center gap-x-5 gap-y-1 text-muted-foreground">
            <span>船名 {c.ship}</span>
            <span>箱号 {activeBox}</span>
            <span>提单 {flow.p.bills.map((b: any) => b.billId).join(' / ')}</span>
            {c.transfer && <span>中转 {c.transfer}</span>}
            {deliveryTarget && <span>目标交付 {deliveryTarget}</span>}
          </div>
          <button
            type="button"
            onClick={() => ctl.setTab('records')}
            className="text-[14px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
          >
            操作留痕（{flow.timeline.length} 条）→
          </button>
        </div>
      </footer>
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

function RouteForm({controller: ctl}: {controller: CaseController}) {
  const preview = ctl.previewRoute()
  const previewText = [preview.error || routeLabels[preview.result], preview.hint].filter(Boolean).join(' · ')
  const message = ctl.routeError || previewText
  const tone = ctl.routeError || preview.error ? 'bad' : preview.result === 'VERIFY' ? 'warn' : 'ok'

  function submit(e: FormEvent) {
    e.preventDefault()
    ctl.submitRoute()
  }

  return (
    <form id="routeForm" onSubmit={submit} className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs">
      <div id="choices" className="grid gap-3 md:grid-cols-3">
        {routeSelectIndices(ctl).map((i) => {
          const value = String(ctl.answers[i] ?? 'null')
          return (
            <label key={i} className="field-label" aria-label={'H0' + (i + 1) + ' ' + controllerQuestion(i)}>
              <span>{controllerQuestion(i)}</span>
              <Select value={value} onValueChange={(v) => ctl.updateAnswer(i, v)}>
                <SelectTrigger id={'check' + i} data-value={value} className="h-10 bg-card text-[14px]">
                  <SelectValue/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="null" data-value="null" className="text-[14px]">待核实</SelectItem>
                  <SelectItem value="true" data-value="true" className="text-[14px]">是</SelectItem>
                  <SelectItem value="false" data-value="false" className="text-[14px]">否</SelectItem>
                </SelectContent>
              </Select>
            </label>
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
                  <SelectTrigger data-fact={key} data-value={raw} className="h-10 bg-card text-[14px]">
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
          人工补充与核实依据
        </label>
        <Textarea
          id="reason"
          rows={2}
          maxLength={400}
          value={ctl.reason}
          onChange={(e) => ctl.updateReason(e.target.value)}
          placeholder="例如：船公司更正为未装船，码头确认重箱已进场。"
          className="text-[14px]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong id="routeResult" aria-live="polite" data-tone={tone} className={cn('route-result', `tone-${tone}`)}>
          {message}
        </strong>
        <div className="flex gap-2">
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

function Chip({tone, children}: {tone: string; children: ReactNode}) {
  return (
    <Badge variant="outline" className={cn('chip', `tone-${tone}`)}>
      {children}
    </Badge>
  )
}

function BillList({flow}: {flow: any}) {
  return (
    <div className="bill-list">
      {flow.billRows.map((row: any) => (
        <div className="bill-row" key={row.billId}>
          <span className="bill-id">{row.billId}</span>
          <Chip tone={row.tone}>{row.status}</Chip>
        </div>
      ))}
    </div>
  )
}

function FourSections({flow}: {flow: any}) {
  const proposal = flow.proposal
  const budgetOk = proposal.amount != null && proposal.budget != null && proposal.amount <= proposal.budget
  const spaceLabel = flow.spaceNames[proposal.space.state] ?? proposal.space.state
  const spaceCls = proposal.space.state === 'confirmed' ? 'ok' : proposal.space.state === 'expired' ? 'bad' : 'warn'
  return (
    <>
      <section>
        <h3>H13–H14 手续、许可、报价与舱位</h3>
        <div className="kv-chips">
          {flow.permitChips.map((chip: any) => (
            <Chip key={chip.key} tone={chip.tone}>{chip.label}</Chip>
          ))}
        </div>
        <div className="exec-row">
          <span>报价 / 预算</span>
          <strong className="type-mono">
            {proposal.amount ?? '待定'} {proposal.currency} / {proposal.budget ?? '待定'}
          </strong>
          <Chip tone={budgetOk ? 'ok' : 'warn'}>{budgetOk ? '预算内' : '待核预算'}</Chip>
        </div>
        <div className="exec-row">
          <span>舱位状态</span>
          <Chip tone={spaceCls}>{spaceLabel}</Chip>
        </div>
      </section>
      <section>
        <h3>H15–H16 授权与办理</h3>
        <BillList flow={flow}/>
        <div className="kv-chips">
          <Chip tone={flow.reviewCls}>复核：{flow.reviewText}</Chip>
          <Chip tone={flow.receiptAction ? 'ok' : 'warn'}>
            回执：{flow.receiptAction ? flow.receiptAction.event?.operationId : '未登记'}
          </Chip>
        </div>
      </section>
    </>
  )
}

function FiveSections({flow}: {flow: any}) {
  const p = flow.p
  const conn = p.tracking.connection
  const connState = flow.milestoneStateText[conn.state] ?? conn.state
  const connCls = conn.state === 'on-time' ? 'ok' : conn.state === 'missed' || conn.state === 'missing-plan' ? 'bad' : 'warn'
  const arrAt = p.tracking.milestones[1].actualAt
    ? `${day(p.tracking.milestones[1].actualAt)} ${time(p.tracking.milestones[1].actualAt)}`
    : '无凭证'
  const delAt = p.tracking.milestones[3].actualAt
    ? `${day(p.tracking.milestones[3].actualAt)} ${time(p.tracking.milestones[3].actualAt)}`
    : '无凭证'
  const excText = p.tracking.exception
    ? '确认失约已留档' + (p.tracking.reassessmentRequired ? '，重评未完成' : '，重评已登记')
    : '未确认失约'
  const excCls = p.tracking.reassessmentRequired ? 'bad' : p.tracking.exception ? 'warn' : 'ok'
  const planned = conn.plannedAt ? `${day(conn.plannedAt)} ${time(conn.plannedAt)}` : '—'
  const actual = conn.actualAt ? `${day(conn.actualAt)} ${time(conn.actualAt)}` : '—'

  return (
    <>
      <section>
        <h3>H17–H18 转运、ETA 与客户核对</h3>
        <div className="exec-row">
          <span>接驳状态</span>
          <Chip tone={connCls}>{connState}</Chip>
        </div>
        <p className="type-mono">计划 {planned} / 实际 {actual}</p>
        <div className="kv-chips">
          <Chip tone={p.tracking.milestones[1].actualAt ? 'ok' : 'warn'}>到港：{arrAt}</Chip>
          <Chip tone={p.tracking.milestones[3].actualAt ? 'ok' : 'warn'}>送达：{delAt}</Chip>
        </div>
        <p>未收到改运或增费授权时只继续跟踪，不替客户承诺。</p>
      </section>
      <section>
        <h3>H19–H20 接驳复核、单证与办理</h3>
        <div className="kv-chips">
          <Chip tone={excCls}>{excText}</Chip>
          <Chip tone={flow.reviewCls}>复核：{flow.reviewText}</Chip>
          <Chip tone={flow.receiptAction ? 'ok' : 'warn'}>
            回执：{flow.receiptAction ? flow.receiptAction.event?.operationId : '未登记'}
          </Chip>
        </div>
        <BillList flow={flow}/>
        <p>缺件或变更先暂停相关操作。</p>
      </section>
    </>
  )
}
