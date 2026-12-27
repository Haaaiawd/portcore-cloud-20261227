import type {CaseController, Receipt} from './controller.ts'
import {day, delay, labels, names, routeLabels, time} from './controller.ts'

export type SwimlaneTone = 'ok' | 'warn' | 'bad' | 'info' | 'ai' | 'draft'

export type SwimlaneEventType =
  | 'normal'
  | 'conflictA'
  | 'conflictB'
  | 'reply'
  | 'late'
  | 'dup'
  | 'plan'
  | 'pending'
  | 'missed'

export interface TimeColumn {
  key: string
  label: string
  kind: 'time' | 'break' | 'deadline' | 'gate'
  tone?: 'warn' | 'bad' | 'gate'
}

export interface SwimlaneRule {
  id: string
  status: 'pass' | 'fail' | 'missing'
  name: string
  ref: string
  nodes: string[]
  evidenceReceiptIdx?: number
}

export interface SwimlaneNode {
  nodeId: string
  category: 'event' | 'anomaly' | 'plan' | 'human'
  eventType?: SwimlaneEventType
  receiptIndex?: number
  receipt?: Receipt
  lane: 0 | 1 | 2 | 3
  colIdx: number
  winEndColIdx?: number
  backfillColIdx?: number
  backfillLane?: 1 | 2 | 3
  backfillTime?: string
  dupOfColIdx?: number
  refId: string
  shortLabel: string
  milestoneLabel?: string
  title: string
  badge: string
  tone: SwimlaneTone
  source: string
  occurred: string
  received: string
  lag?: string
  fact: string
  text: string
  impact: string
  rules: string[]
  evidenceMode: 'single' | 'conflictPair' | 'planVsMiss'
  actionTrigger?: 'route' | 'flow' | null
  actionLabel?: string
  subLabel?: string
}

export interface CaseStoryReply {
  nodeId: string
  source: string
  timeText: string
  summary: string
}

export interface CaseStory {
  eyebrow: string
  headline: string
  body: string
  nextStepTitle: string
  nextStepDetail: string
  humanGateNote: string
  replies: CaseStoryReply[]
}

export interface ItineraryStop {
  id: string
  label: string
  location: string
  state: 'done' | 'current' | 'conflict' | 'missed' | 'pending'
  detail: string
  nodeId?: string
}

export interface CaseItinerary {
  origin: string
  transfer?: string
  destination: string
  portCode: string
  ship: string
  box: string
  billsText: string
  deliveryTarget: string
  requiredBy: string
  currentStageLabel: string
  narrative: string
  stops: ItineraryStop[]
}

export interface CaseIdentityBill {
  billId: string
  status: string
  tone: 'ok' | 'warn' | 'bad'
  sourceText?: string
  sourceAt?: string
}

export interface CaseIdentity {
  caseId: string
  bookingNo: string
  vessel: string
  voyage: string
  ship: string
  containerNo: string
  containerAssigned: boolean
  origin: string
  originCode: string
  transfer?: string
  destination: string
  destinationCode: string
  bills: CaseIdentityBill[]
  affectedCount: number
  fullAuthCount: number
}

export interface CaseProposalSummary {
  version: number
  operation: string
  operationLabel: string
  scopeLabels: string[]
  amountText: string
  budgetText: string
  budgetOk: boolean
  payerLabel: string
  spaceLabel: string
  spaceTone: 'ok' | 'warn' | 'bad'
  deliveryDate: string
  requiredBy: string
  permits: {key: string; label: string; stateText: string; tone: 'ok' | 'warn' | 'bad'}[]
}

export interface SwimlaneModel {
  caseId: string
  verdictCode: 'STOP' | 'CHECK' | 'READY'
  verdictGlyph: string
  verdictTone: 'bad' | 'warn' | 'ok'
  verdictSummary: string
  identity: CaseIdentity
  proposalSummary: CaseProposalSummary
  story: CaseStory
  itinerary: CaseItinerary
  columns: TimeColumn[]
  nodes: SwimlaneNode[]
  catalog: Record<string, SwimlaneNode>
  order: string[]
  rules: SwimlaneRule[]
  physicalNodes: {colIdx: number; label: string; isHead: boolean; receiptIndex: number}[]
  hasConflictFreeze: boolean
  hasArchivedConflict: boolean
  conflictNodes: [SwimlaneNode, SwimlaneNode] | null
  hasMissedBreak: boolean
  hasReassessedMiss: boolean
  missedColIdx: number | null
  planNode: SwimlaneNode | null
  replyNodes: SwimlaneNode[]
  humanGateNode: SwimlaneNode
  breakColIdx: number | null
  gateColIdx: number
  conflictReceipts: Receipt[]
  planReceipt: Receipt | null
  missOrPendingReceipt: Receipt | null
}

function laneForReceipt(r: Receipt): 1 | 2 | 3 {
  if (r.source === '船公司') return 1
  if (['码头', '堆场', '目的港代理', '报关行'].includes(r.source)) return 2
  return 3
}

function shortEventLabel(r: Receipt, evType: SwimlaneEventType): string {
  if (evType === 'conflictA') return r.kind === 'LOADED' ? '报已装船' : (names[r.kind] ?? r.kind)
  if (evType === 'conflictB') return r.kind === 'GATED' ? '报仍在场' : (names[r.kind] ?? r.kind)
  if (evType === 'reply') {
    if (r.payload?.question === 'H01' && r.payload?.answer === false) return '核实未装船'
    if (r.payload?.question === 'H02' && r.payload?.answer === true) return '核实已在场'
    if (r.payload?.question === 'H03' && r.payload?.answer === false) return '核实未提箱'
    return '书面核实'
  }
  if (evType === 'pending') return '到期未回'
  if (evType === 'missed') return '确认失约'
  if (evType === 'plan') return '计划接驳窗'
  if (evType === 'late') {
    const d = delay(r)
    const base = r.kind === 'PICKED' ? '提箱补传' : (names[r.kind] ?? r.kind) + '补传'
    return d > 0 ? `${base}(+${d}m)` : base
  }
  if (evType === 'dup') return '重复回执'
  if (r.kind === 'BOOKED') return '订舱确认'
  if (r.kind === 'PICKED') return '提空箱'
  if (r.kind === 'GATED') return '重箱进场'
  if (r.kind === 'LOADED') return '首程装船'
  return names[r.kind] ?? r.kind
}

function milestoneLabelFor(r: Receipt, isHeadLoaded: boolean): string | undefined {
  if (r.kind === 'BOOKED') return '订舱'
  if (r.kind === 'PICKED') return '提空箱'
  if (r.kind === 'GATED') return '重箱进场'
  if (r.kind === 'LOADED') return isHeadLoaded ? '05 首程已装' : '首程已装'
  if (r.kind === 'CONNECT') return '二程接驳'
  if (r.kind === 'ARRIVED') return '到港'
  if (r.kind === 'AVAILABLE') return '可提货'
  if (r.kind === 'DELIVERED') return '送达'
  if (r.kind === 'SIGN') return '已签收'
  return undefined
}

function fmtDateTime(iso: string): string {
  return `${day(iso)} ${time(iso)}`
}

export function buildSwimlaneModel(ctl: CaseController): SwimlaneModel {
  const c = ctl.c
  const x = ctl.x
  const visible = ctl.rows()
  const decision = ctl.decisionView()
  const flow = ctl.flowView()
  const p = flow.p

  const hasConflictFreeze = x.conflicts.length >= 2 && !decision.verified
  const hasArchivedConflict = x.conflicts.length >= 2 && decision.verified
  const hasMissedBreak = Boolean(p.tracking.exception && p.tracking.reassessmentRequired)
  const hasReassessedMiss = Boolean(p.tracking.exception && !p.tracking.reassessmentRequired)
  const isStale = Boolean(p.manualStatus?.reviewRequired)
  const isOverdueUnverified = p.tracking.connection.state === 'overdue-unverified'

  // Determine overall verdict tier
  let verdictCode: 'STOP' | 'CHECK' | 'READY' = 'READY'
  let verdictTone: 'bad' | 'warn' | 'ok' = 'ok'
  let verdictGlyph = '●'
  if (hasConflictFreeze || isStale) {
    verdictCode = 'STOP'
    verdictTone = 'bad'
    verdictGlyph = '■'
  } else if (
    hasMissedBreak ||
    p.paused ||
    isOverdueUnverified ||
    (p.stage === '04' && (flow.fullBills < flow.affected || !flow.latestReview?.decision?.allowed)) ||
    (!decision.verified && x.stage === 'VERIFY')
  ) {
    verdictCode = 'CHECK'
    verdictTone = 'warn'
    verdictGlyph = '▲'
  }

  // Concise verdict summary derived strictly from real kernel state
  let verdictSummary = ''
  if (p.closed) {
    verdictSummary = '签收凭证与全票费用授权已核对，案件已结案'
  } else if (p.paused) {
    verdictSummary = '在途跟踪已人工暂停，原始回执完整保留'
  } else if (hasConflictFreeze) {
    const replyCount = visible.filter((r) => r.kind === 'REPLY' && typeof r.payload?.answer === 'boolean').length
    const conflictId = x.conflicts[0]?.eventId ?? '同号回执'
    verdictSummary =
      replyCount > 0
        ? `${conflictId} 同号矛盾，执行冻结 · 已有 ${replyCount} 条核实待签认`
        : `${conflictId} 同号矛盾，执行冻结 · 等待书面核实`
  } else if (isStale) {
    verdictSummary = '收到改变箱况的新实绩，原人工签认已失效须重审'
  } else if (hasMissedBreak) {
    verdictSummary = `${c.transfer ? c.transfer : '中转港'}二程确认失约 · 首程已装属实，须人工重评`
  } else if (isOverdueUnverified) {
    verdictSummary = '已过计划接驳截止时间，暂未收到实际接驳回执'
  } else if (p.stage === '04') {
    if (flow.receiptAction) {
      verdictSummary = `04 办理回执已登记（${flow.receiptAction.event?.operationId ?? '已落盘'}），等待装船凭证`
    } else if (flow.latestReview?.decision?.allowed) {
      verdictSummary = '04 办理条件复核已放行，待登记实际办理回执'
    } else if (flow.fullBills >= flow.affected && flow.affected > 0) {
      verdictSummary = `04 门槛齐备（授权 ${flow.fullBills}/${flow.affected} · 许可 ${flow.permitChips.filter((ch) => ch.tone === 'ok').length}/4），待人工复核`
    } else {
      verdictSummary = `已签认 04 重箱在场，待补齐客户授权（${flow.fullBills}/${flow.affected}）`
    }
  } else if (p.stage === '05') {
    if (hasReassessedMiss) {
      verdictSummary = '失约重评已落盘 · 继续跟踪替代接驳与目的港交付'
    } else if (decision.verified) {
      verdictSummary = '05 首程已装 · 正常在途（已人工确认）'
    } else {
      verdictSummary = '05 首程已装 · 正常在途，无冲突或失约'
    }
  } else {
    verdictSummary = `${labels[x.stage] ?? x.stage} · ${decision.hint}`
  }

  // ── 1. Build dynamic time columns from visible receipts ────────────────
  const uniqueDays = new Set(visible.map((r) => day(r.receivedAt)))
  const multiDay = uniqueDays.size > 1
  const columns: TimeColumn[] = []
  const receiptColMap = new Map<number, number>()
  const planEndColMap = new Map<number, number>()
  let breakColIdx: number | null = null
  let prevDayStr = ''

  visible.forEach((r, idx) => {
    if (idx > 0) {
      const gapMs = Date.parse(r.receivedAt) - Date.parse(visible[idx - 1].receivedAt)
      const gapDays = gapMs / 86_400_000
      if (gapDays >= 1.5 && breakColIdx === null) {
        breakColIdx = columns.length
        columns.push({
          key: `break-${idx}`,
          label: `${Math.round(gapDays)}天省略`,
          kind: 'break',
        })
      }
    }

    const dStr = day(r.receivedAt)
    const tStr = time(r.receivedAt)
    const showDay = multiDay && (idx === 0 || dStr !== prevDayStr)
    prevDayStr = dStr

    let lbl = showDay ? `${dStr} ${tStr}` : tStr
    let colTone: TimeColumn['tone'] = undefined
    if (r.kind === 'MISSED') {
      lbl = `${tStr} 失约`
      colTone = 'warn'
    } else if (r.kind === 'REPLY' && r.payload?.answer === null) {
      lbl = `${tStr} 未回`
    }

    const colIdx = columns.length
    receiptColMap.set(idx, colIdx)
    columns.push({
      key: `rc-${idx}-${r.eventId}`,
      label: lbl,
      kind: 'time',
      tone: colTone,
    })

    if (r.kind === 'CONNECT_PLAN' && typeof r.payload?.dueAt === 'string') {
      const endIdx = columns.length
      planEndColMap.set(idx, endIdx)
      columns.push({
        key: `due-${idx}`,
        label: `${time(r.payload.dueAt)} 截止`,
        kind: 'deadline',
        tone: 'warn',
      })
    }
  })

  // Decide whether Human Gate shares the last MISSED column or gets a dedicated rightmost column
  const lastReceipt = visible[visible.length - 1]
  const shareLastMissedCol =
    Boolean(lastReceipt && lastReceipt.kind === 'MISSED' && !hasConflictFreeze && !p.closed && visible.length >= 5)

  let gateColIdx: number
  if (shareLastMissedCol) {
    gateColIdx = receiptColMap.get(visible.length - 1) ?? columns.length - 1
  } else {
    gateColIdx = columns.length
    const gateLabel = p.closed
      ? '已结案'
      : hasConflictFreeze || isStale
        ? '人工关口'
        : p.stage === '05'
          ? '人工确认'
          : '人工关口'
    columns.push({
      key: 'human-gate-col',
      label: gateLabel,
      kind: 'gate',
      tone: 'gate',
    })
  }

  // ── 2. Classify visible receipts into SwimlaneNodes ────────────────────
  const nodes: SwimlaneNode[] = []
  const catalog: Record<string, SwimlaneNode> = {}
  const order: string[] = []
  const physicalNodes: {colIdx: number; label: string; isHead: boolean; receiptIndex: number}[] = []
  const conflictPairNodes: SwimlaneNode[] = []
  const replyNodes: SwimlaneNode[] = []
  let missedColIdx: number | null = null

  const seenConflicts: Receipt[] = []
  const lastActualStageIdx = visible.findLastIndex(
    (r) =>
      r.payload?.actual === true &&
      !x.conflicts.includes(r) &&
      x.records.includes(r) &&
      ['BOOKED', 'PICKED', 'GATED', 'LOADED', 'CONNECT', 'ARRIVED', 'AVAILABLE', 'DELIVERED', 'SIGN'].includes(r.kind)
  )

  visible.forEach((r, idx) => {
    const colIdx = receiptColMap.get(idx) ?? 0
    const lane = laneForReceipt(r)
    const noteText = ctl.note(r)

    let evType: SwimlaneEventType = 'normal'
    if (x.conflicts.includes(r)) {
      seenConflicts.push(r)
      evType = seenConflicts.length === 1 ? 'conflictA' : 'conflictB'
    } else if (r.kind === 'CONNECT_PLAN') {
      evType = 'plan'
    } else if (r.kind === 'MISSED') {
      evType = 'missed'
      missedColIdx = colIdx
    } else if (r.kind === 'REPLY' && r.payload?.answer === null) {
      evType = 'pending'
    } else if (r.kind === 'REPLY') {
      evType = 'reply'
    } else if (noteText === '重复回执') {
      evType = 'dup'
    } else if (noteText === '迟到回执') {
      evType = 'late'
    }

    const nodeId = `ev-${idx}`
    const dMin = delay(r)
    let backfillColIdx: number | undefined
    let backfillLane: 1 | 2 | 3 | undefined
    let backfillTime: string | undefined
    if (evType === 'late') {
      // Find matching earlier receipt at same occurredAt or same kind
      const matchIdx = visible.findIndex(
        (prev, pi) => pi < idx && (prev.occurredAt === r.occurredAt || prev.kind === r.kind)
      )
      if (matchIdx >= 0) {
        backfillColIdx = receiptColMap.get(matchIdx)
        backfillLane = laneForReceipt(visible[matchIdx])
        backfillTime = time(r.occurredAt)
      }
    }

    let dupOfColIdx: number | undefined
    if (evType === 'dup') {
      const origIdx = visible.findIndex(
        (prev, pi) => pi < idx && prev.eventId === r.eventId && prev.kind === r.kind
      )
      if (origIdx >= 0) {
        dupOfColIdx = receiptColMap.get(origIdx)
      }
    }

    const tone: SwimlaneTone =
      evType === 'conflictA' || evType === 'conflictB'
        ? 'bad'
        : evType === 'plan' || evType === 'pending' || evType === 'missed'
          ? 'warn'
          : evType === 'late' || evType === 'dup'
            ? 'ai'
            : 'ok'

    const badge =
      evType === 'conflictA'
        ? '◆ 冲突回执 A'
        : evType === 'conflictB'
          ? '◇ 冲突回执 B'
          : evType === 'reply'
            ? '✓ 书面核实'
            : evType === 'plan'
              ? '▤ 计划接驳窗'
              : evType === 'pending'
                ? '◷ 超期未回'
                : evType === 'missed'
                  ? '! 确认失约'
                  : evType === 'late'
                    ? '◄ 迟到补传'
                    : evType === 'dup'
                      ? '◎ 重复去重'
                      : '● 证实实绩'

    const lag =
      evType === 'conflictB' && dMin > 0
        ? `+${dMin}m 晚到且矛盾`
        : evType === 'late' && dMin > 0
          ? `+${dMin}m 迟到补传`
          : evType === 'dup' && dMin > 0
            ? `+${dMin}m 重复投递`
            : undefined

    const shortLabel = shortEventLabel(r, evType)
    const isHead = idx === lastActualStageIdx && evType === 'normal'
    const mLabel = evType === 'normal' ? milestoneLabelFor(r, isHead && r.kind === 'LOADED' && !p.tracking.exception) : undefined

    if (evType === 'normal' && mLabel) {
      physicalNodes.push({colIdx, label: mLabel, isHead, receiptIndex: idx})
    }

    // Build honest, real-data fact & impact copy
    let fact = `${r.source}在 ${fmtDateTime(r.receivedAt)} 上报「${names[r.kind] ?? r.kind}」实绩。`
    let impact = '正常推进物理确认轨，继续跟踪下一业务节点。'
    if (evType === 'conflictA') {
      fact = `${r.source}在 ${fmtDateTime(r.receivedAt)} 发出回执 ${r.eventId}，声称「${r.payload.text}」。`
      impact = hasConflictFreeze
        ? '与同号另一份回执直接矛盾，触发执行冻结；系统拒绝自动覆盖。'
        : '原始冲突回执已永久留档，当前按人工签认路径继续办理。'
    } else if (evType === 'conflictB') {
      fact = `同号回执 ${r.eventId} 于 ${fmtDateTime(r.receivedAt)} 抵达，发生时刻同为 ${time(r.occurredAt)} 但结论相反。`
      impact = hasConflictFreeze
        ? '保留双方原始回执并冻结办理关口，须核对书面回复后人工签认。'
        : '原始冲突回执已永久留档，人工签认已明确分流结论。'
    } else if (evType === 'reply') {
      fact = `${r.source}针对待核实项发出书面回复（${r.eventId}）。`
      impact = hasConflictFreeze
        ? '可作为人工签认分流的责任方绑定证据，提交签认后解除冻结。'
        : '已作为责任方核实依据留存于案件时间线。'
    } else if (evType === 'late') {
      fact = `${r.source}于 ${fmtDateTime(r.receivedAt)} 补传 ${time(r.occurredAt)} 的${names[r.kind] ?? r.kind}记录（延迟 ${dMin} 分钟）。`
      impact = '按业务发生时间向左归位至历史点，当前物理箱况不倒退。'
    } else if (evType === 'dup') {
      fact = `${r.source}于 ${fmtDateTime(r.receivedAt)} 再次推送与先前完全一致的回执 ${r.eventId}。`
      impact = '内核按同号同内容幂等去重，保留接收留痕但不重复触发告警。'
    } else if (evType === 'plan') {
      const dueStr = typeof r.payload?.dueAt === 'string' ? fmtDateTime(r.payload.dueAt) : '待定'
      fact = `${r.source}登记计划接驳窗口，计划截止 ${dueStr}；标记为非实际（actual=false）。`
      impact = '仅作为接驳时限边界，绝不视作实际装船或自动推进交付。'
    } else if (evType === 'pending') {
      fact = '已超过计划接驳截止时间，中转站尚未回传实际接驳结果。'
      impact = '仅进入核查监控态，不凭空推定失约，等待实际接驳或失约回执。'
    } else if (evType === 'missed') {
      fact = `${r.source}于 ${fmtDateTime(r.receivedAt)} 正式确认未能赶上原定二程接驳船。`
      impact = hasMissedBreak
        ? '物理轨在二程段中断，结案关口锁闭；须先完成人工失约重评。'
        : '失约实绩保留在案，人工重评结论已登记，继续追踪替代方案。'
    }

    const occurredText =
      evType === 'plan' && typeof r.payload?.dueAt === 'string'
        ? `${fmtDateTime(r.receivedAt)} – ${time(r.payload.dueAt)}`
        : fmtDateTime(r.occurredAt)

    const node: SwimlaneNode = {
      nodeId,
      category: evType === 'plan' ? 'plan' : 'event',
      eventType: evType,
      receiptIndex: idx,
      receipt: r,
      lane,
      colIdx,
      winEndColIdx: planEndColMap.get(idx),
      backfillColIdx,
      backfillLane,
      backfillTime,
      dupOfColIdx,
      refId: r.eventId,
      shortLabel,
      milestoneLabel: mLabel,
      title: `${r.source} · ${shortLabel}`,
      badge,
      tone,
      source: r.source,
      occurred: occurredText,
      received: fmtDateTime(r.receivedAt),
      lag,
      fact,
      text: String(r.payload?.text ?? ''),
      impact,
      rules: [],
      evidenceMode:
        evType === 'conflictA' || evType === 'conflictB'
          ? 'conflictPair'
          : evType === 'plan' || evType === 'pending' || evType === 'missed'
            ? 'planVsMiss'
            : 'single',
    }

    nodes.push(node)
    catalog[nodeId] = node
    order.push(nodeId)
    if (evType === 'conflictA' || evType === 'conflictB') conflictPairNodes.push(node)
    if (evType === 'reply') replyNodes.push(node)
  })

  const planNode: SwimlaneNode | null = nodes.find((n) => n.category === 'plan') ?? null
  const planReceipt: Receipt | null = planNode?.receipt ?? null
  const missOrPendingReceipt: Receipt | null =
    nodes.findLast((n) => n.eventType === 'missed')?.receipt ??
    nodes.findLast((n) => n.eventType === 'pending')?.receipt ??
    null

  // ── 3. Synthetic Selectable Anomaly Nodes (Lane 0) ─────────────────────
  if (hasConflictFreeze && conflictPairNodes.length >= 2) {
    const cA = conflictPairNodes[0]
    const cB = conflictPairNodes[1]
    const anomaly: SwimlaneNode = {
      nodeId: 'anomaly-conflict',
      category: 'anomaly',
      lane: 0,
      colIdx: (cA.colIdx + cB.colIdx) / 2,
      refId: cA.refId,
      shortLabel: '箱况冲突',
      title: `箱况冲突断点（${cA.refId}）`,
      badge: '◆ 异常对撞点',
      tone: 'bad',
      source: '物理确认轨 · 冲突拦截',
      occurred: cA.occurred,
      received: `${cB.received} 触发`,
      lag: '同号两份相反回执',
      fact: `同一回执编号 ${cA.refId} 收到相反箱况结论，物理确认轨在此截断并冻结右侧执行关口。`,
      text: '系统拒绝自动覆盖任一方回执；须核对书面回复后由人工签认分流。',
      impact: '点击「核对箱况」按责任方证据人工签认后，即可解锁进入对应办理阶段。',
      rules: [],
      evidenceMode: 'conflictPair',
      actionTrigger: 'route',
      actionLabel: '核对箱况',
    }
    nodes.push(anomaly)
    catalog[anomaly.nodeId] = anomaly
    order.push(anomaly.nodeId)
  }

  if (hasMissedBreak && missedColIdx !== null) {
    const anomaly: SwimlaneNode = {
      nodeId: 'anomaly-missed',
      category: 'anomaly',
      lane: 0,
      colIdx: missedColIdx,
      refId: p.tracking.exception?.eventId ?? 'MISSED',
      shortLabel: '! 接驳失约',
      title: `${c.transfer ? c.transfer : '中转港'}二程接驳失约断点`,
      badge: '! 失约断点',
      tone: 'warn',
      source: '物理确认轨 · 中转接驳段',
      occurred: p.tracking.exception ? fmtDateTime(p.tracking.exception.receivedAt) : '—',
      received: p.tracking.exception ? fmtDateTime(p.tracking.exception.receivedAt) : '—',
      lag: p.tracking.connection.plannedAt ? `原计划 ${time(p.tracking.connection.plannedAt)} 截止` : undefined,
      fact: '首程装船事实属实无误；异常精确发生在二程接驳窗未能兑现并经船公司正式确认失约。',
      text: '该断点绝不推翻首程已装事实，但锁定结案入口，须人工登记失约后重评结论。',
      impact: '完成「失约后重评」后解除结案锁闭，原始失约回执永久保留。',
      rules: [],
      evidenceMode: 'planVsMiss',
      actionTrigger: 'flow',
      actionLabel: '失约后重评',
    }
    nodes.push(anomaly)
    catalog[anomaly.nodeId] = anomaly
    order.push(anomaly.nodeId)
  }

  // ── 4. Selectable Human Gate / Record Node (Lane 3) ────────────────────
  let gateTitle = '人工确认关口'
  let gateShort = '待人工确认'
  let gateSub = '点击查看关口'
  let gateBadge = '● 人工关口'
  let gateTone: SwimlaneTone = 'ok'
  let gateFact = ''
  let gateText = '规则引擎仅作事实判定；所有分流、授权、复核、重评与结案均须人工落盘。'
  let gateImpact = flow.hint
  let gateAction: 'route' | 'flow' | null = null
  let gateActionLabel = ''

  if (p.closed) {
    gateTitle = '已签收结案（只读留痕）'
    gateShort = '✓ 已结案'
    gateSub = '全链已闭环'
    gateBadge = '✓ 人工已结案'
    gateTone = 'ok'
    gateFact = '签收凭证、全部受影响提单费用授权及人工签认时效均已核验通过，案件转为只读态。'
  } else if (hasConflictFreeze) {
    gateTitle = '人工签认关口（执行冻结）'
    gateShort = '待人工签认'
    gateSub = '点击查看关口'
    gateBadge = '■ 人工关口 · 冻结'
    gateTone = 'bad'
    gateFact = `因 ${x.conflicts[0]?.eventId ?? '同号'} 冲突，右侧办理关口锁闭；当前已收到 ${replyNodes.length} 条责任方核实回复。`
    gateAction = 'route'
    gateActionLabel = '核对箱况'
  } else if (isStale) {
    gateTitle = '人工签认已失效（须重审）'
    gateShort = '签认需重审'
    gateSub = '新回执改箱况'
    gateBadge = '■ 签认失效 · 需重审'
    gateTone = 'bad'
    gateFact = '收到改变箱况的新实绩回执，原人工签认已自动标为过期，办理回执与结案均被阻断。'
    gateAction = 'route'
    gateActionLabel = '重新核对箱况'
  } else if (hasMissedBreak) {
    gateTitle = '人工失约重评关口（结案锁闭）'
    gateShort = '人工失约重评'
    gateSub = '结案关口锁闭'
    gateBadge = '▲ 人工关口 · 须重评'
    gateTone = 'warn'
    gateFact = '二程接驳失约已由船公司证实；即使后续补录替代计划或延迟接驳，仍须人工重评后才可结案。'
    gateAction = 'flow'
    gateActionLabel = '失约后重评'
  } else if (p.paused) {
    gateTitle = '在途跟踪已人工暂停'
    gateShort = '跟踪已暂停'
    gateSub = '等待书面恢复'
    gateBadge = '▲ 已暂停'
    gateTone = 'warn'
    gateFact = '人工已登记暂停跟踪，既有回执未被修改或删除，随时可录入书面依据恢复。'
    gateAction = 'flow'
    gateActionLabel = '恢复'
  } else if (p.stage === '04') {
    if (flow.receiptAction) {
      gateTitle = `04 办理回执已登记（${flow.receiptAction.event?.operationId ?? ''}）`
      gateShort = '✓ 已登记回执'
      gateSub = flow.receiptAction.event?.operationId ?? '等待装船'
      gateBadge = '✓ 已登记办理回执'
      gateTone = 'ok'
      gateFact = '已完成人工签认、全票授权、执行复核与实际办理回执登记，等待正式装船凭证推进至 05。'
      gateAction = 'flow'
      gateActionLabel = '补证 / 登记回执'
    } else if (flow.latestReview?.decision?.allowed) {
      gateTitle = '04 执行复核已放行（待登记回执）'
      gateShort = '✓ 复核允许'
      gateSub = '待登记回执'
      gateBadge = '✓ 复核已放行'
      gateTone = 'ok'
      gateFact = '逐票授权、预算报价、舱位与四项许可均通过内核复核，可登记实际办理回执。'
      gateAction = 'flow'
      gateActionLabel = '登记办理回执'
    } else {
      const authReady = flow.fullBills >= flow.affected && flow.affected > 0
      gateTitle = authReady ? '04 门槛齐备（待执行复核）' : `已签认 04（授权 ${flow.fullBills}/${flow.affected}）`
      gateShort = authReady ? '待执行复核' : '✓ 人工签认 04'
      gateSub = `授权 ${flow.fullBills}/${flow.affected}`
      gateBadge = authReady ? '● 待执行复核' : '▲ 待补齐授权'
      gateTone = authReady ? 'ok' : 'warn'
      gateFact = `已人工签认进入 04 重箱在场；同箱受影响提单完整授权进度 ${flow.fullBills}/${flow.affected}，四项许可 ${flow.permitChips.filter((ch) => ch.tone === 'ok').length}/4。`
      gateAction = 'flow'
      gateActionLabel = authReady ? '复核办理条件' : '录入客户授权'
    }
  } else if (p.stage === '05') {
    if (flow.canCloseReady) {
      gateTitle = '签收与授权齐备（待结案核对）'
      gateShort = '待签收结案'
      gateSub = '前提已齐备'
      gateBadge = '● 可结案核对'
      gateTone = 'ok'
      gateFact = '签收凭证、全票费用授权及签认时效均已满足，等待人工提交签收结案核对。'
      gateAction = 'flow'
      gateActionLabel = '签收结案核对'
    } else if (hasReassessedMiss) {
      gateTitle = '人工失约重评已登记'
      gateShort = '✓ 已重评'
      gateSub = `授权 ${flow.fullBills}/${flow.affected}`
      gateBadge = '✓ 已登记重评'
      gateTone = 'ok'
      gateFact = '已完成确认失约后的方案重评，结案前置阻断已解除，继续跟踪交付与签收凭证。'
      gateAction = 'flow'
      gateActionLabel = flow.fullBills < flow.affected ? '录入客户授权' : '补证 / 登记回执'
    } else if (decision.verified) {
      gateTitle = '已人工确认 05 首程在途'
      gateShort = '✓ 已确认 05'
      gateSub = `授权 ${flow.fullBills}/${flow.affected}`
      gateBadge = '✓ 已人工确认'
      gateTone = 'ok'
      gateFact = '业务员已核对首程装船实绩并确认 05 正常在途，继续跟踪中转及目的港交付。'
      gateAction = 'flow'
      gateActionLabel = flow.fullBills < flow.affected ? '录入客户授权' : '补证 / 登记回执'
    } else {
      gateTitle = '人工确认节点（05 在途）'
      gateShort = '人工确认 05'
      gateSub = '须人工落盘'
      gateBadge = '● 人工确认关口'
      gateTone = 'ok'
      gateFact = '当前无冲突或失约，规则判定箱况为 05 首程已装；READY 不自动执行，仍须人工确认与逐票授权。'
      gateAction = 'route'
      gateActionLabel = '核对箱况'
    }
  } else {
    gateTitle = `箱况待人工确认（${routeLabels[x.stage] ?? x.stage}）`
    gateShort = '待确认箱况'
    gateSub = '须人工落盘'
    gateBadge = '▲ 人工确认关口'
    gateTone = 'warn'
    gateFact = `当前按截至 ${fmtDateTime(ctl.cursorTime())} 的回执建议分流 ${routeLabels[x.stage] ?? x.stage}，待人工核实。`
    gateAction = 'route'
    gateActionLabel = '核对箱况'
  }

  const humanGateNode: SwimlaneNode = {
    nodeId: 'human-gate',
    category: 'human',
    lane: 3,
    colIdx: gateColIdx,
    refId: flow.receiptAction?.event?.operationId ?? (p.manual ? `MANUAL-${p.manual.result}` : `GATE-${p.stage}`),
    shortLabel: gateShort,
    subLabel: gateSub,
    title: gateTitle,
    badge: gateBadge,
    tone: gateTone,
    source: `${p.nextOwner}`,
    occurred: p.manual ? fmtDateTime(p.manual.at) : '待人工落盘',
    received: p.actions.length > 0 ? `已记录 ${p.actions.length} 条人工动作` : '等待确认',
    lag: verdictCode === 'READY' && !decision.verified && !p.closed ? 'READY 仍须人工确认' : undefined,
    fact: gateFact,
    text: gateText,
    impact: gateImpact,
    rules: [],
    evidenceMode: hasConflictFreeze ? 'conflictPair' : hasMissedBreak ? 'planVsMiss' : 'single',
    actionTrigger: gateAction,
    actionLabel: gateActionLabel,
  }
  nodes.push(humanGateNode)
  catalog[humanGateNode.nodeId] = humanGateNode
  order.push(humanGateNode.nodeId)

  // ── 5. Derive Real Causal Rules (Bidirectionally Linked to Nodes) ──────
  const rules: SwimlaneRule[] = []
  const loadedNode = nodes.findLast((n) => n.receipt?.kind === 'LOADED' && n.eventType === 'normal')
  const gatedNode = nodes.findLast((n) => n.receipt?.kind === 'GATED' && n.eventType === 'normal')
  const lateNode = nodes.find((n) => n.eventType === 'late')
  const dupNode = nodes.find((n) => n.eventType === 'dup')
  const missedNode = nodes.find((n) => n.eventType === 'missed')
  const pendingNode = nodes.find((n) => n.eventType === 'pending')

  // Rule 1: Conflict / Box Fact Integrity
  if (hasConflictFreeze && conflictPairNodes.length >= 2) {
    rules.push({
      id: 'r-conflict',
      status: 'fail',
      name: `首程装船无同号冲突（${time(conflictPairNodes[0].receipt!.receivedAt)} ${conflictPairNodes[0].shortLabel} vs ${time(conflictPairNodes[1].receipt!.receivedAt)} ${conflictPairNodes[1].shortLabel}）`,
      ref: conflictPairNodes[0].refId,
      nodes: [conflictPairNodes[0].nodeId, conflictPairNodes[1].nodeId, 'anomaly-conflict', 'human-gate'],
      evidenceReceiptIdx: conflictPairNodes[0].receiptIndex,
    })
  } else if (isStale) {
    const triggerNode = loadedNode ?? nodes.findLast((n) => n.category === 'event')
    rules.push({
      id: 'r-stale',
      status: 'fail',
      name: '新实绩改变箱况，原人工签认已失效须重审',
      ref: triggerNode?.refId ?? '签认重审',
      nodes: [triggerNode?.nodeId ?? 'human-gate', 'human-gate'].filter(Boolean),
      evidenceReceiptIdx: triggerNode?.receiptIndex,
    })
  } else if (hasArchivedConflict) {
    rules.push({
      id: 'r-manual-04',
      status: 'pass',
      name: `人工签认 ${routeLabels[decision.current ?? p.stage] ?? p.stage} 已落盘（原始冲突留档）`,
      ref: '已解锁',
      nodes: ['human-gate', ...replyNodes.map((n) => n.nodeId)],
      evidenceReceiptIdx: replyNodes[0]?.receiptIndex,
    })
  } else if (loadedNode) {
    rules.push({
      id: 'r-loaded',
      status: 'pass',
      name: `首程装船实绩有效（${c.ship}）`,
      ref: loadedNode.refId,
      nodes: [loadedNode.nodeId, 'human-gate'],
      evidenceReceiptIdx: loadedNode.receiptIndex,
    })
  } else {
    const latestEv = nodes.findLast((n) => n.category === 'event')
    rules.push({
      id: 'r-stage',
      status: decision.verified ? 'pass' : 'missing',
      name: decision.verified
        ? `箱况已人工确认：${routeLabels[decision.current ?? p.stage] ?? p.stage}`
        : `当前箱况 ${labels[x.stage] ?? x.stage}，待人工确认分流`,
      ref: latestEv?.refId ?? x.stage,
      nodes: [latestEv?.nodeId ?? 'human-gate', 'human-gate'],
      evidenceReceiptIdx: latestEv?.receiptIndex,
    })
  }

  // Rule 2: Replies (when conflict case) OR Backfill/Dedupe (BK-2418) OR Plan Window (BK-2451)
  if (hasConflictFreeze) {
    const negReply = replyNodes.find((n) => n.receipt?.payload?.question === 'H01')
    const posReply = replyNodes.find((n) => n.receipt?.payload?.question === 'H02')
    rules.push({
      id: 'r-reply-h01',
      status: negReply ? 'pass' : 'missing',
      name: negReply ? '船公司书面否认首程装船' : '待船公司书面核实首程装船情况',
      ref: negReply?.refId ?? 'H01',
      nodes: negReply ? [negReply.nodeId, 'anomaly-conflict'] : ['human-gate', 'anomaly-conflict'],
      evidenceReceiptIdx: negReply?.receiptIndex,
    })
    rules.push({
      id: 'r-reply-h02',
      status: posReply ? 'pass' : 'missing',
      name: posReply ? '码头书面确认重箱仍在场内' : '待码头书面确认重箱在场记录',
      ref: posReply?.refId ?? 'H02',
      nodes: posReply ? [posReply.nodeId, 'anomaly-conflict'] : ['human-gate', 'anomaly-conflict'],
      evidenceReceiptIdx: posReply?.receiptIndex,
    })
  } else {
    if (lateNode) {
      const targetNode = nodes.find((n) => n.colIdx === lateNode.backfillColIdx && n.category === 'event')
      rules.push({
        id: 'r-late',
        status: 'pass',
        name: `迟到 ${delay(lateNode.receipt!)}m 补传已按发生时 ${lateNode.backfillTime ?? time(lateNode.receipt!.occurredAt)} 向左归位`,
        ref: lateNode.refId,
        nodes: [lateNode.nodeId, ...(targetNode ? [targetNode.nodeId] : [])],
        evidenceReceiptIdx: lateNode.receiptIndex,
      })
    }
    if (dupNode) {
      const origNode = nodes.find((n) => n.colIdx === dupNode.dupOfColIdx && n.category === 'event')
      rules.push({
        id: 'r-dup',
        status: 'pass',
        name: `${time(dupNode.receipt!.receivedAt)} 同内容重复回执已幂等去重`,
        ref: `去重 ${ctl.pos + 1 - x.revision} 条`,
        nodes: [dupNode.nodeId, ...(origNode ? [origNode.nodeId] : [])],
        evidenceReceiptIdx: dupNode.receiptIndex,
      })
    }
    if (planNode) {
      rules.push({
        id: 'r-plan',
        status: 'pass',
        name: '计划接驳窗仅作时限边界，不视作实际装船',
        ref: planNode.refId,
        nodes: [planNode.nodeId],
        evidenceReceiptIdx: planNode.receiptIndex,
      })
    }
  }

  // Rule 3: Missed / Overdue Connection & Reassessment
  if (missedNode || hasReassessedMiss) {
    rules.push({
      id: 'r-missed',
      status: 'fail',
      name: `${c.transfer ? c.transfer : '中转'}二程未按时接驳（${missedNode ? time(missedNode.receipt!.receivedAt) : ''} 确认失约）`,
      ref: missedNode?.refId ?? p.tracking.exception?.eventId ?? 'MISSED',
      nodes: [
        ...(missedNode ? [missedNode.nodeId] : []),
        ...(pendingNode ? [pendingNode.nodeId] : []),
        ...(hasMissedBreak ? ['anomaly-missed'] : []),
      ],
      evidenceReceiptIdx: missedNode?.receiptIndex,
    })
    rules.push({
      id: 'r-reassess',
      status: p.tracking.reassessmentRequired ? 'missing' : 'pass',
      name: p.tracking.reassessmentRequired ? '缺人工失约重评结论（结案关口锁闭）' : '人工失约重评已落盘',
      ref: p.tracking.reassessmentRequired ? '须重评' : '已落盘',
      nodes: ['human-gate', ...(missedNode ? [missedNode.nodeId] : [])],
      evidenceReceiptIdx: missedNode?.receiptIndex,
    })
  } else if (isOverdueUnverified) {
    rules.push({
      id: 'r-overdue',
      status: 'missing',
      name: '已过计划接驳截止时间，暂未收到实际接驳反馈',
      ref: pendingNode?.refId ?? '待查证',
      nodes: [
        ...(pendingNode ? [pendingNode.nodeId] : []),
        ...(planNode ? [planNode.nodeId] : []),
        'human-gate',
      ],
      evidenceReceiptIdx: pendingNode?.receiptIndex ?? planNode?.receiptIndex,
    })
  }

  // Rule 4: Per-bill Authorization & Permits / Execution Gate
  const authOk = flow.fullBills >= flow.affected && flow.affected > 0
  const verifiedPermits = flow.permitChips.filter((ch) => ch.tone === 'ok').length
  if (p.stage === '04' || hasConflictFreeze || flow.affected > 1 || (!lateNode && !planNode)) {
    rules.push({
      id: 'r-auth',
      status: authOk ? 'pass' : 'missing',
      name: `${flow.affected > 1 ? '同箱两票' : '受影响提单'}客户完整授权（${flow.fullBills}/${flow.affected}）`,
      ref: flow.affected > 1 ? `${flow.affected} 票共箱` : '前置门槛',
      nodes: ['human-gate', ...(gatedNode ? [gatedNode.nodeId] : [])],
      evidenceReceiptIdx: gatedNode?.receiptIndex,
    })
  }
  if (rules.length < 4) {
    rules.push({
      id: 'r-permits',
      status: verifiedPermits === flow.permitChips.length ? 'pass' : 'missing',
      name: `四项许可与单证核实（${verifiedPermits}/${flow.permitChips.length}）`,
      ref: `QUOTE-V${flow.proposal.version}`,
      nodes: [gatedNode?.nodeId ?? 'human-gate', 'human-gate'].filter(Boolean),
      evidenceReceiptIdx: gatedNode?.receiptIndex,
    })
  }

  // Back-link rules into each node's `.rules` array
  rules.forEach((rule) => {
    rule.nodes.forEach((nid) => {
      const target = catalog[nid]
      if (target && !target.rules.includes(rule.id)) {
        target.rules.push(rule.id)
      }
    })
  })

  // ── 6. Plain-Language Operational Story (Answers "What happened & what to do") ──
  const detectedTransfer =
    c.transfer ||
    (visible.some((r) => String(r.payload?.text ?? '').includes('釜山')) ? '釜山' : undefined)
  const deliveryTargetFull = typeof flow.proposal?.deliveryDate === 'string' ? flow.proposal.deliveryDate : ''
  const requiredByFull = typeof flow.proposal?.requiredBy === 'string' ? flow.proposal.requiredBy : ''
  const deliveryTargetShort = deliveryTargetFull ? deliveryTargetFull.slice(5).replace('-', '/') : ''
  const requiredByShort = requiredByFull ? requiredByFull.slice(5).replace('-', '/') : ''
  const containerAssigned = x.records.some((r: Receipt) => r.boxId)
  const activeBox = containerAssigned ? (c.box ?? '待分配箱号') : '待分配箱号'
  const billIds = p.bills.map((b) => b.billId)
  const billsText =
    billIds.length > 1
      ? `${billIds.join(' / ')}（同箱 ${billIds.length} 票）`
      : (billIds[0] ?? '—')

  // Split vessel / voyage explicitly while preserving c.ship for legacy logic/tests
  const shipParts = c.ship.trim().split(/\s+/)
  const fallbackVoyage = shipParts.length > 1 ? shipParts[shipParts.length - 1] : '待定'
  const fallbackVessel = shipParts.length > 1 ? shipParts.slice(0, -1).join(' ') : c.ship
  const vessel = c.vessel?.trim() || fallbackVessel
  const voyage = c.voyage?.trim() || fallbackVoyage
  const bookingNo = c.bookingNo?.trim() || `${c.id}-BKG`

  const identityBills: CaseIdentityBill[] = flow.billRows.map((row) => {
    const rawBill = flow.affectedBills.find((b) => b.billId === row.billId)
    const src = rawBill?.authorization?.source
    return {
      billId: row.billId,
      status: row.status,
      tone: row.tone as 'ok' | 'warn' | 'bad',
      sourceText: typeof src?.text === 'string' ? src.text : undefined,
      sourceAt: typeof src?.at === 'string' ? `${day(src.at)} ${time(src.at)}` : undefined,
    }
  })

  const identity: CaseIdentity = {
    caseId: c.id,
    bookingNo,
    vessel,
    voyage,
    ship: c.ship,
    containerNo: activeBox,
    containerAssigned,
    origin: '厦门',
    originCode: 'CNXMN',
    transfer: detectedTransfer,
    destination: c.port,
    destinationCode: c.code,
    bills: identityBills,
    affectedCount: flow.affected,
    fullAuthCount: flow.fullBills,
  }

  const opNames: Record<string, string> = {
    MOVE_BOX: '移箱 / 改配办理',
    REBOOK: '改订班次',
    ROLL: '顺延原船',
  }
  const scopeNames: Record<string, string> = {
    CUSTOMS_CANCEL: '报关撤单',
    MOVE_BOX: '场内移箱',
    REBOOK: '改配订舱',
  }
  const payerNames: Record<string, string> = {
    CONSIGNEE: '收货人承担',
    SHIPPER: '发货人承担',
    CARRIER: '船公司承担',
  }
  const proposal = flow.proposal
  const budgetOk =
    typeof proposal.amount === 'number' &&
    typeof proposal.budget === 'number' &&
    proposal.amount <= proposal.budget
  const spaceState = proposal.space?.state ?? 'unknown'
  const spaceTone: 'ok' | 'warn' | 'bad' =
    spaceState === 'confirmed' ? 'ok' : spaceState === 'expired' ? 'bad' : 'warn'
  const proposalSummary: CaseProposalSummary = {
    version: proposal.version,
    operation: proposal.operation,
    operationLabel: opNames[proposal.operation] ?? proposal.operation,
    scopeLabels: (proposal.scope ?? []).map((s) => scopeNames[s] ?? s),
    amountText: proposal.amount != null ? `${proposal.amount} ${proposal.currency ?? ''}`.trim() : '待定',
    budgetText: proposal.budget != null ? `${proposal.budget} ${proposal.currency ?? ''}`.trim() : '待定',
    budgetOk,
    payerLabel: proposal.payer ? (payerNames[proposal.payer] ?? proposal.payer) : '待定',
    spaceLabel: flow.spaceNames[spaceState] ?? spaceState,
    spaceTone,
    deliveryDate: deliveryTargetFull || '待定',
    requiredBy: requiredByFull || '待定',
    permits: flow.permitChips.map((ch) => {
      const [namePart, statePart] = ch.label.split(':')
      return {
        key: ch.key,
        label: namePart ?? ch.label,
        stateText: statePart ?? '',
        tone: ch.tone as 'ok' | 'warn' | 'bad',
      }
    }),
  }

  const storyReplies: CaseStoryReply[] = replyNodes.map((rn) => ({
    nodeId: rn.nodeId,
    source: rn.source,
    timeText: rn.receipt ? time(rn.receipt.receivedAt) : '',
    summary: rn.receipt?.payload?.text ? String(rn.receipt.payload.text) : rn.shortLabel,
  }))

  let storyEyebrow = '当前判断 · 正常推进'
  let storyHeadline = ''
  let storyBody = ''
  let nextStepTitle = ''
  let nextStepDetail = ''
  let humanGateNote = ''

  if (p.closed) {
    storyEyebrow = '当前判断 · 已完成结案'
    storyHeadline = '本票已完成签收与全票费用授权核对，案件已正式结案'
    storyBody = `起运港至${c.port}的全程凭证、人工签认与客户费用授权均已核验落盘。当前页面处于只读留痕状态，可通过上方时间游标或记录页回溯每一步原始回执。`
    nextStepTitle = '无需继续操作（只读归档）'
    nextStepDetail = '如需复核或归档交付，可点击右上角「导出」下载完整 JSON 留痕包。'
  } else if (p.paused) {
    storyEyebrow = '当前判断 · 在途跟踪已暂停'
    storyHeadline = '当前已由人工暂停在途跟踪，既有原始回执完整保留'
    storyBody = '在客户异议或改港变更尚未确认前，系统暂停推进后续跟踪动作，不修改或删除任何既有回执。待拿到书面确认后再执行恢复。'
    nextStepTitle = '取得书面确认后恢复跟踪'
    nextStepDetail = '点击上方「恢复」按钮并填写书面依据，案件将立即回到暂停前的在途跟踪状态。'
  } else if (hasConflictFreeze) {
    const cA = conflictPairNodes[0]
    const cB = conflictPairNodes[1]
    const tA = cA?.receipt ? time(cA.receipt.receivedAt) : '早先'
    const tB = cB?.receipt ? time(cB.receipt.receivedAt) : '稍后'
    storyEyebrow = '当前判断 · 执行已冻结'
    storyHeadline = '同一箱号收到两份相反回执：一份说已装船，另一份说仍在堆场'
    storyBody =
      storyReplies.length > 0
        ? `回执编号 ${cA?.refId ?? '同号回执'} 在 ${tA} 报告已装船、${tB} 又报告仍在堆场。系统拒绝自动覆盖任一方，已将后续移箱和办理冻结。目前已有 ${storyReplies.length} 条责任方书面回复到齐，等待客服核对并人工签认箱况。`
        : `回执编号 ${cA?.refId ?? '同号回执'} 在 ${tA} 报告已装船、${tB} 又报告仍在堆场。系统拒绝自动覆盖任一方，已将物理确认轨与后续办理冻结，须先向船公司和码头核实真实箱况。`
    nextStepTitle = storyReplies.length > 0 ? '核对书面回复后，人工签认箱况' : '先补查真实箱况，再人工签认'
    nextStepDetail =
      storyReplies.length > 0
        ? '点击上方深蓝色「核对箱况并签认」：确认首程未装船（否）、重箱已进场（是）并写明依据，即可解锁进入 04 办理阶段；原始冲突回执会永久保留。'
        : '点击上方「核对箱况并签认」可先登记待核实事项，拿到船公司与码头明确回复后再确认分流。'
    humanGateNote = '规则引擎只识别矛盾并拦截风险，绝不会替人工选边站队。'
  } else if (isStale) {
    storyEyebrow = '当前判断 · 需重新签认'
    storyHeadline = '收到改变箱况的新实绩回执，此前的人工签认已自动失效'
    storyBody = '新到达的正式实绩改变了货物当前所处的物理阶段。为避免沿用过期判断继续办理或结案，系统已将原签认标为需重审，并拦截后续结案动作。'
    nextStepTitle = '依据最新回执重新核对箱况'
    nextStepDetail = '点击上方「核对箱况」按最新装船或进场实绩重新签认，解除重审阻断后即可恢复办理与结案。'
  } else if (hasMissedBreak) {
    const planDue = p.tracking.connection.plannedAt ? time(p.tracking.connection.plannedAt) : '原计划截止时间'
    const missAt = p.tracking.exception ? time(p.tracking.exception.receivedAt) : ''
    storyEyebrow = '当前判断 · 中转失约，结案已锁闭'
    storyHeadline = `首程已正常装船，但${detectedTransfer ?? '中转港'}二程确认失约，必须先人工重评`
    storyBody = `首程在厦门港进场并装上 ${c.ship} 的实绩完全有效，不会被推翻。异常发生在 ${planDue} 计划接驳窗到期后，船公司于 ${missAt} 正式确认未赶上原定二程船；在完成人工失约重评前，结案关口保持锁闭。`
    nextStepTitle = '完成失约后重评并明确替代方案'
    nextStepDetail = '点击上方深蓝色「失约后重评」登记替代班次、交期影响与客户沟通结论；完成后解除结案锁闭，且原始失约记录永久保留。'
    humanGateNote = '即使后续补录延迟接驳或替代计划，也必须先留存本次人工重评记录。'
  } else if (isOverdueUnverified) {
    const planDue = p.tracking.connection.plannedAt ? time(p.tracking.connection.plannedAt) : '计划截止时间'
    storyEyebrow = '当前判断 · 超期未回，核查中'
    storyHeadline = `已过${detectedTransfer ?? '中转港'}计划接驳截止时间（${planDue}），暂未收到实际接驳结果`
    storyBody = '计划接驳窗仅代表预期时限，系统不会仅因超期未回就自动判定失约。请先向中转站或船公司查证实际装船结果，收到正式回执后再登记补证。'
    nextStepTitle = '查证实际接驳结果并补录回执'
    nextStepDetail = '收到中转站确认已按时接驳或确认失约的回复后，点击「补证 / 登记回执」落盘。'
  } else if (p.stage === '04') {
    if (flow.receiptAction) {
      storyEyebrow = '当前判断 · 04 办理回执已登记'
      storyHeadline = `重箱在场办理已完成（操作号 ${flow.receiptAction.event?.operationId ?? '已落盘'}），等待正式装船回执`
      storyBody = `本案已完成人工签认、全票授权（${flow.fullBills}/${flow.affected}）与办理条件复核，实际操作回执已留档。收到船公司正式装船凭证后，案件将自然推进至 05 在途阶段。`
      nextStepTitle = '收到装船凭证后登记补证'
      nextStepDetail = '点击上方「补证 / 登记回执」录入正式装船回执，推进至在途跟踪。'
    } else if (flow.latestReview?.decision?.allowed) {
      storyEyebrow = '当前判断 · 04 办理复核已放行'
      storyHeadline = '授权、许可、报价与舱位全部通过复核，可登记实际办理回执'
      storyBody = `同箱受影响的 ${flow.affected} 票提单均已取得完整授权，四项许可与预算内报价核验通过。现在可按复核范围执行实际操作并回填操作回执号。`
      nextStepTitle = '登记实际办理回执号'
      nextStepDetail = '点击上方「登记办理回执」，记录报关行与码头返回的同一实际操作号，形成幂等留痕。'
    } else if (flow.fullBills >= flow.affected && flow.affected > 0) {
      storyEyebrow = '当前判断 · 04 办理前提已齐备'
      storyHeadline = `已确认重箱仍在堆场（04），${flow.affected} 票客户授权已收齐，等待办理条件复核`
      storyBody = `两票客户授权（${flow.fullBills}/${flow.affected}）、四项许可与预算内报价均已就位，现在由人工触发正式办理条件复核，通过后才能登记实际操作回执。`
      nextStepTitle = '提交办理条件复核'
      nextStepDetail = '点击上方「复核办理条件」由规则内核逐项核验授权版本、报价预算、舱位和四项许可。'
      humanGateNote = 'READY 仅代表前提齐备，仍须人工提交复核与登记回执。'
    } else {
      storyEyebrow = '当前判断 · 04 重箱在场，待齐授权'
      storyHeadline = `已人工确认重箱仍在堆场（04），目前还缺同箱客户完整授权（${flow.fullBills}/${flow.affected}）`
      storyBody = `原同号冲突已留档，箱况已明确为 04 已进场未装船。因为同箱涉及 ${flow.affected} 票提单（${billsText}），在所有受影响客户都完整同意船期、费用和范围前，系统会拦截共同移箱或改配办理。`
      nextStepTitle = '逐票补齐客户完整授权'
      nextStepDetail = '点击上方「录入客户授权」，依次为缺少完整授权的分提单登记客户确认原话；授权齐备后即可执行办理复核。'
    }
  } else if (p.stage === '05') {
    if (flow.canCloseReady) {
      storyEyebrow = '当前判断 · 结案前提已齐备'
      storyHeadline = '货物已完成签收，且全票费用授权有效，可提交结案核对'
      storyBody = '签收凭证、受影响提单的完整费用授权以及最新人工签认时效均已核验通过，提交后案件将转为只读归档态。'
      nextStepTitle = '提交签收结案核对'
      nextStepDetail = '点击上方「签收结案核对」完成最终确认并归档本案。'
      humanGateNote = '系统不会自动结案，须由人工核对签收单与费用单后落盘。'
    } else if (hasReassessedMiss) {
      storyEyebrow = '当前判断 · 失约重评已落盘'
      storyHeadline = `${detectedTransfer ?? '中转港'}失约已完成人工重评，继续跟进替代接驳与目的港交付`
      storyBody = '原始失约回执与人工重评结论均完整留存，结案前置阻断已解除。后续继续跟踪替代二程接驳、到港可提货及最终签收凭证。'
      nextStepTitle = flow.fullBills < flow.affected ? '补录客户授权并持续跟进' : '跟进替代接驳与交付回执'
      nextStepDetail =
        flow.fullBills < flow.affected
          ? '点击上方「录入客户授权」补齐费用授权，并在收到替代接驳或到港回执后及时补证。'
          : '收到替代接驳、到港、可提货或签收凭证后，通过「补证 / 登记回执」记录在案。'
    } else {
      const hasLateOrDup = Boolean(lateNode || dupNode)
      storyEyebrow = '当前判断 · 首程正常在途'
      storyHeadline = `首程已正常装上 ${c.ship}，${detectedTransfer ? `经${detectedTransfer}发往` : '发往'}${c.port}，当前无冲突或失约`
      storyBody = hasLateOrDup
        ? `从订舱、提空箱、重箱进场到首程装船均已获实绩确认。迟到补传的提箱单已自动按业务发生时间归位，重复推送的装船回执已幂等去重，当前物理状态清晰无异常。`
        : `从起运港操作到首程装船均已获有效实绩确认，未发现同号冲突或接驳异常，可按正常在途节奏继续跟进后续航程。`
      nextStepTitle = flow.fullBills < flow.affected ? '录入客户授权并跟进后续航程' : '持续跟进中转与目的港回执'
      nextStepDetail =
        flow.fullBills < flow.affected
          ? `当前还缺 ${flow.affected - flow.fullBills} 票客户完整授权（${flow.fullBills}/${flow.affected}）。点击上方「录入客户授权」先行登记，或点击「核对箱况」完成人工确认；收到到港/签收凭证后随时补证。`
          : '全票授权已备齐。收到接驳、到港、可提货或签收凭证后，点击「补证 / 登记回执」持续留痕。'
      humanGateNote = 'READY 仅表示事实无冲突，不代表系统会自动执行任何业务动作。'
    }
  } else {
    const stageName = labels[x.stage] ?? x.stage
    storyEyebrow = `当前判断 · ${stageName}`
    storyHeadline = `截至当前回放时点，货物处于「${stageName}」阶段`
    storyBody = `系统已按截至 ${fmtDateTime(ctl.cursorTime())} 收到的 ${visible.length} 条回执推演当前箱况，未显示任何未来时点的记录。可先核对现有回执，必要时继续回放或补充责任方凭证。`
    nextStepTitle = '核对当前箱况或推进时间游标'
    nextStepDetail = '点击「核对箱况」可检查人工分流所需责任方证据，或拖动泳道下方时间游标查看后续回执演变。'
  }

  // ── 7. Human-Readable Voyage Itinerary & Current Position ──────────────
  const bookedRec = x.records.findLast((r: Receipt) => r.kind === 'BOOKED' && r.payload?.actual)
  const pickedRec = x.records.findLast((r: Receipt) => r.kind === 'PICKED' && r.payload?.actual)
  const gatedRec = x.records.findLast((r: Receipt) => r.kind === 'GATED' && r.payload?.actual && !x.conflicts.includes(r))
  const loadedRec = x.records.findLast((r: Receipt) => r.kind === 'LOADED' && r.payload?.actual && !x.conflicts.includes(r))
  const conn = p.tracking.connection
  const arrMilestone = p.tracking.milestones[1]
  const availMilestone = p.tracking.milestones[2]
  const delMilestone = p.tracking.milestones[3]

  const findNodeForReceipt = (rec?: Receipt) =>
    rec ? nodes.find((n) => n.receipt === rec)?.nodeId : undefined

  const stops: ItineraryStop[] = []

  // Stop 1: Origin prep (Booked / Picked)
  if (pickedRec) {
    stops.push({
      id: 'it-pickup',
      label: '提空箱',
      location: '厦门堆场',
      state: 'done',
      detail: `${day(pickedRec.occurredAt)} ${time(pickedRec.occurredAt)} 已提箱`,
      nodeId: findNodeForReceipt(pickedRec),
    })
  } else if (bookedRec) {
    stops.push({
      id: 'it-booked',
      label: '订舱待提箱',
      location: '厦门起运港',
      state: 'current',
      detail: `${day(bookedRec.occurredAt)} ${time(bookedRec.occurredAt)} 已订舱，待提空箱`,
      nodeId: findNodeForReceipt(bookedRec),
    })
  } else {
    stops.push({
      id: 'it-pickup',
      label: '起运备箱',
      location: '厦门起运港',
      state: gatedRec ? 'done' : 'pending',
      detail: gatedRec ? '已完成前置提箱' : '待车队提箱',
    })
  }

  // Stop 2: Gate-in
  stops.push({
    id: 'it-gated',
    label: '重箱进场',
    location: '厦门港区',
    state: gatedRec ? (p.stage === '04' && !loadedRec ? 'current' : 'done') : 'pending',
    detail: gatedRec
      ? p.stage === '04' && !loadedRec
        ? `${day(gatedRec.occurredAt)} ${time(gatedRec.occurredAt)} 已在场（当前停留）`
        : `${day(gatedRec.occurredAt)} ${time(gatedRec.occurredAt)} 已进场`
      : '等待重箱进场',
    nodeId: findNodeForReceipt(gatedRec),
  })

  // Stop 3: First-leg loading
  if (hasConflictFreeze) {
    stops.push({
      id: 'it-loaded',
      label: '首程装船',
      location: c.ship,
      state: 'conflict',
      detail: '回执冲突 · 核实冻结中',
      nodeId: 'anomaly-conflict',
    })
  } else if (loadedRec) {
    const loadedCurrent = !conn.actualAt && !hasMissedBreak && !isOverdueUnverified && !p.closed && !arrMilestone?.actualAt
    stops.push({
      id: 'it-loaded',
      label: '首程装船',
      location: c.ship,
      state: loadedCurrent ? 'current' : 'done',
      detail: `${day(loadedRec.occurredAt)} ${time(loadedRec.occurredAt)} 已装船`,
      nodeId: findNodeForReceipt(loadedRec),
    })
  } else {
    stops.push({
      id: 'it-loaded',
      label: '首程装船',
      location: c.ship,
      state: 'pending',
      detail: p.stage === '04' ? '待完成 04 办理或改配装船' : '待重箱进场后装船',
    })
  }

  // Stop 4: Transfer connection (when transfer port exists or in stage 05)
  if (detectedTransfer || flow.inFive) {
    let transferState: ItineraryStop['state'] = 'pending'
    let transferDetail = '待登记接驳计划'
    let transferNodeId: string | undefined
    if (hasMissedBreak) {
      transferState = 'missed'
      transferDetail = '确认失约 · 须人工重评'
      transferNodeId = 'anomaly-missed'
    } else if (hasReassessedMiss) {
      transferState = 'current'
      transferDetail = '已重评 · 跟进替代班次'
      transferNodeId = 'human-gate'
    } else if (conn.state === 'on-time' || conn.state === 'late') {
      transferState = 'done'
      transferDetail = conn.actualAt
        ? `${day(conn.actualAt)} ${time(conn.actualAt)} ${conn.state === 'on-time' ? '按时接驳' : '晚到接驳'}`
        : '已完成接驳'
    } else if (isOverdueUnverified) {
      transferState = 'missed'
      transferDetail = `已过 ${conn.plannedAt ? time(conn.plannedAt) : '截止'} 未回执`
      transferNodeId = pendingNode?.nodeId
    } else if (conn.plannedAt) {
      transferState = 'pending'
      transferDetail = `计划 ${day(conn.plannedAt)} ${time(conn.plannedAt)} 接驳`
      transferNodeId = planNode?.nodeId
    }
    stops.push({
      id: 'it-transfer',
      label: detectedTransfer ? `${detectedTransfer}中转接驳` : '中转接驳',
      location: detectedTransfer ? `${detectedTransfer}港` : '中转港',
      state: transferState,
      detail: transferDetail,
      nodeId: transferNodeId,
    })
  }

  // Stop 5: Destination arrival & pickup
  const arrivedDone = Boolean(arrMilestone?.actualAt && availMilestone?.actualAt)
  const arrivedPartial = Boolean(arrMilestone?.actualAt)
  stops.push({
    id: 'it-dest',
    label: `${c.port}到港提货`,
    location: `${c.port} (${c.code})`,
    state: arrivedDone ? 'done' : arrivedPartial ? 'current' : 'pending',
    detail: arrivedDone
      ? `${day(availMilestone!.actualAt!)} ${time(availMilestone!.actualAt!)} 已可提货`
      : arrivedPartial
        ? `${day(arrMilestone!.actualAt!)} ${time(arrMilestone!.actualAt!)} 已到港，待可提货`
        : '海运到达后跟进',
  })

  // Stop 6: Final delivery & signoff
  stops.push({
    id: 'it-delivery',
    label: '送达与签收',
    location: '收货人仓库',
    state: p.closed || delMilestone?.actualAt ? 'done' : 'pending',
    detail: p.closed
      ? '已签收结案'
      : delMilestone?.actualAt
        ? `${day(delMilestone.actualAt)} ${time(delMilestone.actualAt)} 已送达`
        : deliveryTargetShort
          ? `预计 ${deliveryTargetShort} 交付`
          : '待交付签收',
  })

  let currentStageLabel = labels[x.stage] ?? x.stage
  let itineraryNarrative = ''
  const routePhrase = detectedTransfer
    ? `厦门出发，经${detectedTransfer}中转，发往${c.port}（${c.code}）`
    : `厦门出发，发往${c.port}（${c.code}）`
  const targetPhrase = deliveryTargetFull
    ? `目标交付日期为 ${deliveryTargetFull}${requiredByShort ? `（最晚 ${requiredByShort}）` : ''}。`
    : ''

  if (p.closed) {
    currentStageLabel = '已送达并签收结案'
    itineraryNarrative = `本票${routePhrase}，全程运输、交付签收与费用核对均已闭环。`
  } else if (hasConflictFreeze) {
    currentStageLabel = '停在「重箱进场 → 首程装船」核查关口'
    itineraryNarrative = `本票${routePhrase}。目前货物停在厦门港装船核实关口（进场已确认，装船回执矛盾冻结）；人工签认并完成改配或装船后，尚余首程海运、${c.port}到港提货及最终送达。${targetPhrase}`
  } else if (p.stage === '04') {
    currentStageLabel = '已确认重箱仍在厦门堆场（04）'
    itineraryNarrative = `本票${routePhrase}。目前已人工确认重箱仍在厦门港区未装船，正在补齐授权与改配办理；后续尚余正式装船发运、${c.port}到港提货及最终送达。${targetPhrase}`
  } else if (hasMissedBreak) {
    currentStageLabel = `首程已装船，${detectedTransfer ?? '中转港'}二程失约`
    itineraryNarrative = `本票${routePhrase}。首程已于 ${loadedRec ? `${day(loadedRec.occurredAt)} ${time(loadedRec.occurredAt)}` : '厦门港'}装上 ${c.ship}，但在${detectedTransfer ?? '中转港'}确认错过原定二程船；重评并衔接替代班次后，尚余二程海运、${c.port}到港提货及最终送达。${targetPhrase}`
  } else if (loadedRec) {
    currentStageLabel = `首程已装船（${c.ship}），正常在途`
    itineraryNarrative = `本票${routePhrase}。起运港订舱、提箱、进场与首程装船均已完成，后续尚余${detectedTransfer ? `${detectedTransfer}二程接驳、` : ''}${c.port}到港可提货及最终送达签收。${targetPhrase}`
  } else {
    currentStageLabel = `起运港阶段 · ${labels[x.stage] ?? x.stage}`
    itineraryNarrative = `本票${routePhrase}。当前处于起运港「${labels[x.stage] ?? x.stage}」阶段，后续尚余进场装船、海运在途、${c.port}到港提货及最终送达。${targetPhrase}`
  }

  const story: CaseStory = {
    eyebrow: storyEyebrow,
    headline: storyHeadline,
    body: storyBody,
    nextStepTitle,
    nextStepDetail,
    humanGateNote,
    replies: storyReplies,
  }

  const itinerary: CaseItinerary = {
    origin: '厦门',
    transfer: detectedTransfer,
    destination: c.port,
    portCode: c.code,
    ship: c.ship,
    box: activeBox,
    billsText,
    deliveryTarget: deliveryTargetFull || '待定',
    requiredBy: requiredByFull,
    currentStageLabel,
    narrative: itineraryNarrative,
    stops,
  }

  return {
    caseId: c.id,
    verdictCode,
    verdictGlyph,
    verdictTone,
    verdictSummary,
    identity,
    proposalSummary,
    story,
    itinerary,
    columns,
    nodes,
    catalog,
    order,
    rules,
    physicalNodes,
    hasConflictFreeze,
    hasArchivedConflict,
    conflictNodes: conflictPairNodes.length >= 2 ? [conflictPairNodes[0], conflictPairNodes[1]] : null,
    hasMissedBreak,
    hasReassessedMiss,
    missedColIdx,
    planNode,
    replyNodes,
    humanGateNode,
    breakColIdx,
    gateColIdx,
    conflictReceipts: x.conflicts,
    planReceipt,
    missOrPendingReceipt,
  }
}
