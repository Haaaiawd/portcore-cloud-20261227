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

export interface SwimlaneModel {
  caseId: string
  verdictCode: 'STOP' | 'CHECK' | 'READY'
  verdictGlyph: string
  verdictTone: 'bad' | 'warn' | 'ok'
  verdictSummary: string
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

  return {
    caseId: c.id,
    verdictCode,
    verdictGlyph,
    verdictTone,
    verdictSummary,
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
