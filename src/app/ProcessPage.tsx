import {useEffect, useMemo, useState, type FormEvent, type ReactNode} from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Clock,
  FileText,
  History,
  Package,
  Ship,
  XCircle,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, routeLabels, time} from './controller.ts'
import {buildSwimlaneModel, type ItineraryStop, type SwimlaneNode} from './swimlane-model.ts'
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

  function focusNodeFromBelow(nodeId: string) {
    if (!model.catalog[nodeId]) return
    handleSelectNode(nodeId, false)
    requestAnimationFrame(() => {
      document.getElementById('swimlane')?.scrollIntoView({behavior: 'smooth', block: 'nearest'})
    })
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

  const id = model.identity
  const prop = model.proposalSummary
  const routeTitleText = id.transfer
    ? `${id.origin} → ${id.transfer} → ${id.destination}`
    : `${id.origin} → ${id.destination}`

  const passCount = model.rules.filter((r) => r.status === 'pass').length
  const issueRules = model.rules.filter((r) => r.status !== 'pass')
  const verifiedPermits = flow.permitChips.filter((ch: any) => ch.tone === 'ok').length
  const execSummaryTag = flow.inFive
    ? `授权 ${flow.fullBills}/${flow.affected} · ${p.tracking.exception ? '失约已留档' : '在途跟踪'}`
    : `授权 ${flow.fullBills}/${flow.affected} · 许可 ${verifiedPermits}/${flow.permitChips.length}`

  const deliveryTargetShort =
    prop.deliveryDate && prop.deliveryDate !== '待定'
      ? prop.deliveryDate.slice(5).replace('-', '/')
      : ''
  const ownerSub = p.closed
    ? '只读留痕'
    : p.stage === '04'
      ? `V${prop.version} · ${prop.amountText}`
      : p.tracking.connection.plannedAt
        ? `原计划接驳 ${time(p.tracking.connection.plannedAt)}`
        : deliveryTargetShort
          ? `预计交付 ${deliveryTargetShort}`
          : ''

  const activeRuleObj = model.rules.find((r) => r.id === activeRuleId) ?? null
  const selectedNodeObj = selectedNodeId ? model.catalog[selectedNodeId] ?? null : null
  const dockReceipt =
    selectedNodeObj?.receipt ??
    (activeRuleObj?.evidenceReceiptIdx !== undefined ? ctl.rows()[activeRuleObj.evidenceReceiptIdx] : null) ??
    ctl.c.events[ctl.pos]

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-3 pt-1 pb-10 md:px-6 xl:px-7 space-y-6">
      {/* ═══════════════════════════════════════════════════════════════════
          HERO FLOATING SURFACE: Case Identity Cluster + Enlarged Swimlane
         ═══════════════════════════════════════════════════════════════════ */}
      <article className="case-hero-sheet" data-tone={model.verdictTone} aria-label="案件核心视图与多方时序泳道">
        {/* 1. Integrated Case Header: Route + Verdict + Primary Human Action */}
        <header className="case-hero-header">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Case Route, Status & Verdict */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 id="heading" className="type-display text-foreground">
                  {routeTitleText}
                </h1>
                <span className="type-mono text-muted-foreground">
                  {id.originCode} → {id.destinationCode}
                </span>
                <Badge
                  id="headBadge"
                  data-tone={model.verdictTone}
                  variant="outline"
                  className={cn('status-badge type-mono font-bold', `tone-${model.verdictTone}`)}
                >
                  {model.verdictGlyph} {model.verdictCode}
                </Badge>
                <span id="replayPill" hidden={!historic} className="replay-pill">
                  <span>历史回放</span>
                  <button type="button" id="backLatest" onClick={() => ctl.seekAndStop(c.events.length - 1)}>
                    回到最新
                  </button>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
                <span
                  id="flowState"
                  data-tone={flow.flowTone}
                  className={cn(
                    'font-semibold',
                    model.verdictTone === 'bad'
                      ? 'text-[var(--bad)]'
                      : model.verdictTone === 'warn'
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--ok)]'
                  )}
                >
                  {flow.flowStateText}
                </span>
                <span className="text-border" aria-hidden="true">·</span>
                <span id="state" aria-live="polite" className="font-medium text-muted-foreground">
                  {ctl.status(x)}
                </span>
                <span className="text-border" aria-hidden="true">·</span>
                <span id="decisionTitle" className="font-semibold text-foreground">
                  {decision.title}
                </span>
              </div>
            </div>

            {/* Right: Next Owner + Unique Deep Harbor Blue Primary CTA + Secondary Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end shrink-0">
              <div id="ownerBox" className="text-left lg:text-right">
                <div id="ownerText" className="text-[15px] font-semibold text-foreground leading-snug">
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
                    className="h-10 px-4 text-[14px] font-semibold cta-primary"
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
                      'h-10 text-[14px]',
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
                      <Button type="button" id="moreActions" variant="outline" className="h-10 bg-card text-[14px]">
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
              </div>
            </div>
          </div>

          {/* 2. Connected Case Identity Cluster (Case → Booking → Vessel/Voyage → Container → Affected Bills) */}
          <div id="caseIdentity" className="case-identity-cluster" aria-label="案件与航次提单关联关系">
            {/* Node 1: Case & Booking */}
            <div className="id-group">
              <div className="id-kicker">
                <span>案件详情</span>
                <span className="id-dot" aria-hidden="true">·</span>
                <span>订舱号</span>
              </div>
              <div className="id-value-row">
                <strong className="type-mono text-[15px] font-bold text-foreground">{id.caseId}</strong>
                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true"/>
                <span className="type-mono text-[15px] font-semibold text-primary">{id.bookingNo}</span>
              </div>
            </div>

            {/* Node 2: Vessel & Voyage */}
            <div className="id-group">
              <div className="id-kicker">
                <Ship className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true"/>
                <span>船名与航次</span>
              </div>
              <div className="id-value-row">
                <strong className="type-mono text-[15px] font-semibold text-foreground">{id.vessel}</strong>
                <span className="id-voyage type-mono">航次 {id.voyage}</span>
              </div>
            </div>

            {/* Node 3: Container & All Affected House Bills */}
            <div className="id-group id-group-wide">
              <div className="id-kicker">
                <Package className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true"/>
                <span>集装箱与受影响分提单</span>
                {id.bills.length > 1 && (
                  <span className="id-shared-tag">同箱 {id.bills.length} 票</span>
                )}
              </div>
              <div className="id-value-row flex-wrap">
                <strong className="type-mono text-[15px] font-semibold text-foreground">{id.containerNo}</strong>
                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true"/>
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  {id.bills.map((bill, idx) => (
                    <span key={bill.billId} className="inline-flex items-center gap-1.5">
                      {idx > 0 && <span className="text-muted-foreground" aria-hidden="true">+</span>}
                      <span className="id-bill-link">
                        <span className={cn('id-bill-dot', `tone-${bill.tone}`)} aria-hidden="true"/>
                        <span className="type-mono font-semibold text-foreground">{bill.billId}</span>
                      </span>
                    </span>
                  ))}
                </span>
              </div>
            </div>

            {/* Node 4: Target Delivery & Route Context */}
            <div className="id-group id-group-compact">
              <div className="id-kicker">
                <span>航线与目标交付</span>
              </div>
              <div className="id-value-row">
                <span className="text-[14px] font-medium text-foreground">
                  {id.transfer ? `经${id.transfer}中转` : '直达航线'}
                </span>
                <span className="text-border" aria-hidden="true">·</span>
                <span className="type-mono text-muted-foreground">
                  {prop.deliveryDate !== '待定' ? `交付 ${prop.deliveryDate}` : '交期待定'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Inline Human Sign-off Drawer (Directly below Identity Cluster, above Swimlane) */}
        {ctl.routeOpen && (
          <div className="border-b border-border bg-secondary/70 px-4 py-4 md:px-6" aria-label="人工箱况签认">
            <RouteForm controller={ctl}/>
          </div>
        )}

        {/* 3. ENLARGED HERO SWIMLANE (Embedded seamlessly in the floating sheet) */}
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

        {/* Stage-05 Post-Loading Milestones Continuation (Only visible in 05 / Closed) */}
        {flow.inFive && (
          <div className="miles-strip">
            <div id="miles" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
      </article>

      {/* ═══════════════════════════════════════════════════════════════════
          ZONE 1: PLAIN-LANGUAGE OPERATIONAL STORY & NEXT ACTION
         ═══════════════════════════════════════════════════════════════════ */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)]" aria-label="当前局势说明与下一步行动">
        {/* Left: What Happened & Why It Matters */}
        <div className="story-surface" data-tone={model.verdictTone}>
          <div className="story-eyebrow" data-tone={model.verdictTone}>
            {model.story.eyebrow}
          </div>
          <h2 className="mt-2 text-[20px] font-bold leading-snug tracking-tight text-foreground">
            {model.story.headline}
          </h2>
          <p className="mt-3 text-[15px] md:text-[16px] leading-7 text-foreground/85">
            {model.story.body}
          </p>

          {/* Unverified Conflict Verbatim Comparison (#compare — strictly visible while conflict is unverified) */}
          {decision.compare.length > 0 ? (
            <div id="compare" className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="同号冲突回执对比">
              {decision.compare.map((ev: any, idx: number) => (
                <button
                  key={ev.source + ev.eventId + ev.receivedAt}
                  type="button"
                  onClick={() => ctl.inspectReceipt(ev)}
                  className="conflict-card"
                >
                  <div className="flex items-center justify-between gap-2 text-[14px] text-[var(--bad)] font-semibold">
                    <span className="type-mono">
                      {idx === 0 ? '◆ 冲突回执 A' : '◇ 冲突回执 B'} · {ev.source} · {time(ev.receivedAt)}
                    </span>
                    <span>原文 →</span>
                  </div>
                  <div className="mt-2 text-[15px] font-semibold text-foreground leading-relaxed">
                    “{ev.payload.text}”
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div id="compare" hidden/>
          )}

          {/* Arrived Written Verification Replies (Clickable to spotlight on swimlane) */}
          {model.story.replies.length > 0 && (
            <div className="mt-4 rounded-xl border border-[var(--ok-bd)] bg-[var(--ok-bg)]/55 p-3.5 space-y-2">
              <div className="text-[14px] font-semibold text-[var(--ok)]">
                已收到的责任方书面核实（点击定位到泳道）
              </div>
              <div className="space-y-1.5">
                {model.story.replies.map((rep) => (
                  <button
                    key={rep.nodeId}
                    type="button"
                    onClick={() => focusNodeFromBelow(rep.nodeId)}
                    className="flex w-full items-baseline justify-between gap-3 rounded-lg bg-card/85 px-3 py-2 text-left text-[14px] border border-transparent hover:border-[var(--ok-bd)] transition-colors"
                  >
                    <span className="text-foreground leading-6">
                      <strong className="font-semibold text-[var(--ok)] mr-2">{rep.source}</strong>
                      {rep.summary}
                    </span>
                    <span className="type-mono text-muted-foreground shrink-0">{rep.timeText}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Next Step, Owner & Human Gate Boundary */}
        <aside className="action-story-card" data-tone={model.verdictTone}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-muted-foreground">下一步怎么做</span>
            <span className="text-[14px] font-semibold text-primary">{p.nextOwner}</span>
          </div>

          <h3 className="mt-2 text-[18px] font-bold leading-snug text-foreground">
            {model.story.nextStepTitle}
          </h3>
          <p className="mt-2.5 text-[15px] leading-7 text-foreground/85">
            {model.story.nextStepDetail}
          </p>

          {model.story.humanGateNote && (
            <p className="mt-3 rounded-lg border border-border bg-background px-3.5 py-2.5 text-[14px] leading-6 text-muted-foreground">
              {model.story.humanGateNote}
            </p>
          )}

          {/* Clear Operational Boundary (#blockerBox / #blockerText + #action) */}
          <div
            id="blockerBox"
            data-blocked={flow.blocks.length ? 'true' : 'false'}
            className="mt-4 pt-3.5 border-t border-border space-y-2 text-[14px] leading-6"
          >
            <div id="blockerText" className="text-foreground/85">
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
            <div className="text-muted-foreground">
              <span className="mr-1.5">跟进要点：</span>
              <span id="action" className="font-medium text-foreground">{decision.action}</span>
            </div>
          </div>
        </aside>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          ZONE 2: VOYAGE ITINERARY & PHYSICAL JOURNEY
         ═══════════════════════════════════════════════════════════════════ */}
      <section className="floating-section p-5 md:p-6" aria-label="本票行程说明与当前位置">
        <div className="flex flex-col gap-2 md:flex-row md:items-baseline md:justify-between">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-[18px] font-bold text-foreground">本票行程与当前位置</h2>
            <span className="text-[14px] font-semibold text-primary">
              {model.itinerary.currentStageLabel}
            </span>
          </div>
          <div className="type-mono text-muted-foreground">
            {prop.deliveryDate !== '待定'
              ? `目标交付 ${prop.deliveryDate}${prop.requiredBy !== '待定' ? ` · 最晚 ${prop.requiredBy}` : ''}`
              : '目标交付待定'}
          </div>
        </div>

        <p className="mt-2.5 text-[15px] leading-7 text-foreground/85 max-w-4xl">
          {model.itinerary.narrative}
        </p>

        {/* Visual Connected Route Milestones */}
        <ol className="itinerary-track mt-5" aria-label="运输节点进度">
          {model.itinerary.stops.map((stop, index) => (
            <ItineraryStopItem
              key={stop.id}
              stop={stop}
              isLast={index === model.itinerary.stops.length - 1}
              onSelect={stop.nodeId ? () => focusNodeFromBelow(stop.nodeId!) : undefined}
            />
          ))}
        </ol>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          ZONE 3: CASE DOSSIER — PROPOSAL, PER-BILL CONSENT, GATES & RULES
         ═══════════════════════════════════════════════════════════════════ */}
      <section className="floating-section overflow-hidden" aria-label="案件档案、逐票授权与规则依据">
        <div className="grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Left: Proposal, Budget, Space & Permits */}
          <div className="p-5 md:p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-bold text-foreground">当前方案与作业条件</h2>
              <span className="type-mono text-muted-foreground">方案 V{prop.version}</span>
            </div>

            <dl className="dossier-dl">
              <div className="dossier-row">
                <dt>作业与范围</dt>
                <dd>
                  <strong className="font-semibold text-foreground">{prop.operationLabel}</strong>
                  {prop.scopeLabels.length > 0 && (
                    <span className="text-muted-foreground ml-2">（{prop.scopeLabels.join('、')}）</span>
                  )}
                </dd>
              </div>
              <div className="dossier-row">
                <dt>报价与预算</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span className="type-mono font-semibold text-foreground">{prop.amountText}</span>
                  <span className="text-muted-foreground">/ 预算 {prop.budgetText}</span>
                  <span className={cn('text-[14px] font-semibold', prop.budgetOk ? 'text-[var(--ok)]' : 'text-[var(--warn)]')}>
                    · {prop.budgetOk ? '预算内' : '待核预算'}
                  </span>
                </dd>
              </div>
              <div className="dossier-row">
                <dt>承担方与舱位</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span className="text-foreground">{prop.payerLabel}</span>
                  <span className="text-border">·</span>
                  <span className={cn(
                    'font-semibold',
                    prop.spaceTone === 'ok' ? 'text-[var(--ok)]' : prop.spaceTone === 'bad' ? 'text-[var(--bad)]' : 'text-[var(--warn)]'
                  )}>
                    舱位{prop.spaceLabel}
                  </span>
                </dd>
              </div>
              <div className="dossier-row">
                <dt>四项许可</dt>
                <dd className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {prop.permits.map((pm) => (
                    <span key={pm.key} className="inline-flex items-center gap-1.5 text-[14px]">
                      <span
                        className={cn(
                          'size-2 rounded-full shrink-0',
                          pm.tone === 'ok' ? 'bg-[var(--ok)]' : pm.tone === 'bad' ? 'bg-[var(--bad)]' : 'bg-[var(--warn)]'
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-foreground">{pm.label}</span>
                      <span className="text-muted-foreground">{pm.stateText}</span>
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </div>

          {/* Right: Per-Bill Authorization & 6-Gate Handling Progress */}
          <div className="p-5 md:p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-bold text-foreground">
                逐票客户授权（{id.fullAuthCount}/{id.affectedCount}）
              </h2>
              <span className="type-mono text-muted-foreground">箱号 {id.containerNo}</span>
            </div>

            <div className="space-y-2.5">
              {id.bills.map((bill) => (
                <div key={bill.billId} className="rounded-lg border border-border bg-background/70 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="type-mono font-semibold text-foreground">{bill.billId}</span>
                    <span
                      className={cn(
                        'text-[14px] font-semibold',
                        bill.tone === 'ok'
                          ? 'text-[var(--ok)]'
                          : bill.tone === 'bad'
                            ? 'text-[var(--bad)]'
                            : 'text-[var(--warn)]'
                      )}
                    >
                      {bill.status}
                    </span>
                  </div>
                  {bill.sourceText && (
                    <p className="mt-1.5 text-[14px] leading-6 text-muted-foreground">
                      “{bill.sourceText}”
                      {bill.sourceAt && <span className="type-mono ml-2">{bill.sourceAt}</span>}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Quiet 6-Checkpoint Handling Progress (#phaseLine) */}
            <div className="pt-1">
              <div className="text-[14px] font-medium text-muted-foreground mb-2">案件办理关口</div>
              <div id="phaseLine" className="phase-strip-quiet">
                {flow.phases.map((phase: any) => (
                  <div key={phase.name} className={cn('phase-step', phase.tone && 'tone-' + phase.tone)}>
                    <span>{phase.name}</span>
                    <b>{phase.value}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Rules & Verbatim Evidence Dock (Bidirectionally synced with Swimlane) */}
        <div className="border-t border-border">
          <button
            type="button"
            id="causalToggle"
            className="causal-summary"
            aria-expanded={dockOpen}
            aria-controls="causalDock"
            onClick={() => setDockOpen((v) => !v)}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
              <span className="text-[15px] font-semibold text-foreground whitespace-nowrap">规则核验依据与原文</span>
              <span className="type-mono text-muted-foreground whitespace-nowrap">
                {passCount}/{model.rules.length} 项满足
              </span>
              {issueRules.length > 0 ? (
                <span className="text-[14px] text-muted-foreground truncate">
                  待处理：{issueRules.map((r) => r.name).join(' · ')}
                </span>
              ) : (
                <span className="text-[14px] font-medium text-[var(--ok)]">全部规则满足，无阻断项</span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-medium text-primary whitespace-nowrap shrink-0">
              {dockOpen ? '收起详情' : '展开核对'}
              {dockOpen ? <ChevronUp className="size-4"/> : <ChevronDown className="size-4"/>}
            </span>
          </button>

          {dockOpen && (
            <div id="causalDock" className="grid border-t border-border bg-background/70 lg:grid-cols-[44%_56%]">
              <div className="p-4 md:p-5 border-b lg:border-b-0 lg:border-r border-border">
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <span className="text-[14px] font-semibold text-muted-foreground">规则条目（点击高亮泳道）</span>
                  <span className="type-mono text-muted-foreground">{passCount}/{model.rules.length}</span>
                </div>
                <div className="rounded-lg border border-border bg-card overflow-hidden">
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

              <div className="p-4 md:p-5">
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
                  <div className="grid gap-3 sm:grid-cols-2">
                    {model.conflictReceipts.slice(0, 2).map((ev, idx) => (
                      <div
                        key={ev.eventId + ev.receivedAt + ev.kind}
                        className="rounded-lg border border-[var(--bad-bd)] border-t-2 border-t-[var(--bad)] bg-card p-3.5"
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
                  <div className="rounded-lg border border-border border-l-3 border-l-[var(--primary)] bg-card p-4">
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
        </div>

        {/* Collapsible Full H13–H20 Compliance, Cost & Authorization Ledger (#execDetails) */}
        <details id="execDetails" className="border-t border-border bg-card">
          <summary className="flex flex-wrap cursor-pointer items-center justify-between gap-x-3 gap-y-1 px-4 py-3.5 md:px-5 text-[15px] font-semibold text-foreground hover:bg-background/60">
            <span>完整办理核验明细</span>
            <span className="type-mono font-normal text-muted-foreground">{execSummaryTag}</span>
          </summary>
          <div id="execGrid" className="execGrid grid gap-3.5 border-t border-border bg-background/70 p-5 md:grid-cols-2">
            {flow.inFive ? <FiveSections flow={flow}/> : <FourSections flow={flow}/>}
          </div>
        </details>

        {/* Quiet Case Archive Navigation Footer inside Dossier */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/50 px-5 py-3">
          <div id="meta" className="type-mono flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
            <span>案件 {id.caseId}</span>
            <span>订舱 {id.bookingNo}</span>
            <span>船名航次 {id.ship}</span>
            <span>箱号 {id.containerNo}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => ctl.setTab('evidence')}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              <FileText className="size-4"/>
              <span>回执原文核验（{ctl.pos + 1} 条）</span>
            </button>
            <button
              type="button"
              onClick={() => ctl.setTab('records')}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              <History className="size-4"/>
              <span>操作留痕（{flow.timeline.length} 条）→</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function ItineraryStopItem({
  stop,
  isLast,
  onSelect,
}: {
  stop: ItineraryStop
  isLast: boolean
  onSelect?: () => void
}) {
  const icon =
    stop.state === 'done' ? (
      <CheckCircle2 className="size-5 text-[var(--ok)] shrink-0"/>
    ) : stop.state === 'conflict' ? (
      <XCircle className="size-5 text-[var(--bad)] shrink-0"/>
    ) : stop.state === 'missed' ? (
      <AlertTriangle className="size-5 text-[var(--warn)] shrink-0"/>
    ) : stop.state === 'current' ? (
      <Clock className="size-5 text-primary shrink-0"/>
    ) : (
      <Circle className="size-5 text-muted-foreground/55 shrink-0"/>
    )

  const content = (
    <div className={cn('itinerary-card', `state-${stop.state}`, onSelect && 'clickable')}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[15px] font-semibold text-foreground leading-tight">{stop.label}</span>
      </div>
      <div className="mt-1.5 text-[14px] text-muted-foreground">{stop.location}</div>
      <div
        className={cn(
          'mt-1 text-[14px] leading-snug',
          stop.state === 'conflict'
            ? 'font-semibold text-[var(--bad)]'
            : stop.state === 'missed'
              ? 'font-semibold text-[var(--warn)]'
              : stop.state === 'current'
                ? 'font-semibold text-primary'
                : stop.state === 'done'
                  ? 'text-[var(--ok)]'
                  : 'text-muted-foreground'
        )}
      >
        {stop.detail}
      </div>
    </div>
  )

  return (
    <li className={cn('itinerary-item', !isLast && 'has-next', `state-${stop.state}`)}>
      {onSelect ? (
        <button type="button" onClick={onSelect} className="w-full text-left">
          {content}
        </button>
      ) : (
        content
      )}
    </li>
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
    <form id="routeForm" onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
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
