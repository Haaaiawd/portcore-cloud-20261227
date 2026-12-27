import type {CaseController, Receipt} from './controller.ts'
import {day, delay, names, routeLabels, time} from './controller.ts'

export type AxisTone = 'ok' | 'warn' | 'bad' | 'info' | 'muted' | 'gate'

export type AxisNodeKind =
  | 'milestone'
  | 'conflict'
  | 'late'
  | 'dup'
  | 'plan'
  | 'pending'
  | 'missed'
  | 'reply'
  | 'action'
  | 'gate'
  | 'planned-stop'

export interface AxisEntry {
  id: string
  dataNode?: string
  kind: AxisNodeKind
  tone: AxisTone
  timeText: string
  subTag: string
  locationOrParty: string
  title: string
  summary: string
  detailBullets?: string[]
  eventId?: string
  occurredAt?: string
  receivedAt?: string
  lagMinutes?: number
  source?: string
  consequence?: string
  verbatimReceipts?: Receipt[]
  receiptIndex?: number
  actionTrigger?: 'route' | 'flow' | null
  actionLabel?: string
  dashedNext?: boolean
  vesselLegAfter?: string
  isArchived?: boolean
  allowed?: boolean
}

export interface ExpandedCaseModel {
  caseId: string
  bookingNo: string
  vessel: string
  voyage: string
  ship: string
  containerNo: string
  origin: string
  originCode: string
  transfer?: string
  destination: string
  destinationCode: string
  verdictCode: 'STOP' | 'CHECK' | 'READY'
  verdictTone: 'bad' | 'warn' | 'ok'
  verdictLabel: string
  headline: string
  consequenceText: string
  humanGateNote: string
  hasConflictFreeze: boolean
  isStale: boolean
  entries: AxisEntry[]
  byId: Record<string, AxisEntry>
  proposal: {
    version: number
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
}

const operationLabels: Record<string, string> = {
  MOVE_BOX: '移箱 / 退关重配',
}
const scopeLabelsMap: Record<string, string> = {
  CUSTOMS_CANCEL: '撤单退关',
  MOVE_BOX: '场内移箱',
}
const payerLabels: Record<string, string> = {
  CONSIGNEE: '收货人承担',
  SHIPPER: '发货人承担',
}
const actionTitleMap: Record<string, string> = {
  'manual-route': '客服箱况确认',
  'manual-authorization': '客户授权录入',
  'execution-review': '办理条件复核',
  'execution-receipt': '登记办理回执',
  'manual-control': '人工处理',
  'manual-close': '签收结案核对',
}

function fmtDT(iso: string): string {
  return `${day(iso)} ${time(iso)}`
}

function locationForReceipt(r: Receipt, transfer: string | undefined, destination: string): string {
  if (r.kind === 'BOOKED') return '厦门 · 订舱部'
  if (r.kind === 'PICKED') return `厦门海沧堆场 · ${r.source}`
  if (r.kind === 'GATED') return `厦门海沧港区 · ${r.source}`
  if (r.kind === 'LOADED') return `厦门港 · ${r.source}`
  if (r.kind === 'CONNECT_PLAN' || r.kind === 'CONNECT' || r.kind === 'MISSED') {
    return `${transfer ? transfer + '港' : '中转港'} · ${r.source}`
  }
  if (r.kind === 'ARRIVED' || r.kind === 'AVAILABLE') return `${destination}港 · ${r.source}`
  if (r.kind === 'DELIVERED' || r.kind === 'SIGN') return `${destination} · ${r.source}`
  return r.source
}

// UX-07: Avoid repeating the title verbatim in summary (e.g. 提箱 -> "已完成提箱。")
function trimRedundantSummary(title: string, rawText: string): string {
  const clean = rawText.trim()
  if (!clean) return ''
  const stripped = clean.replace(/[。！!]+$/, '')
  if (stripped === title || stripped === `已完成${title}` || stripped === `重箱已${title}`) {
    return ''
  }
  return clean
}

export function buildExpandedCaseModel(ctl: CaseController): ExpandedCaseModel {
  const c = ctl.c
  const x = ctl.x
  const visible = ctl.rows()
  const decision = ctl.decisionView()
  const flow = ctl.flowView()
  const p = flow.p

  const hasConflictFreeze = x.conflicts.length >= 2 && !decision.verified
  const hasMissedBreak = Boolean(p.tracking.exception && p.tracking.reassessmentRequired)
  const isStale = Boolean(p.manualStatus?.reviewRequired)
  const isOverdueUnverified = p.tracking.connection.state === 'overdue-unverified'

  let verdictCode: 'STOP' | 'CHECK' | 'READY' = 'READY'
  let verdictTone: 'bad' | 'warn' | 'ok' = 'ok'
  if (p.closed) {
    verdictCode = 'READY'
    verdictTone = 'ok'
  } else if (hasConflictFreeze || isStale) {
    verdictCode = 'STOP'
    verdictTone = 'bad'
  } else if (
    hasMissedBreak ||
    p.paused ||
    isOverdueUnverified ||
    (p.stage === '04' && (flow.fullBills < flow.affected || !flow.latestReview?.decision?.allowed)) ||
    (!decision.verified && x.stage === 'VERIFY')
  ) {
    verdictCode = 'CHECK'
    verdictTone = 'warn'
  }

  let verdictLabel = '正常在途'
  let headline = decision.title
  let consequenceText = decision.hint
  let humanGateNote = '条件齐了也不会自动办理，正式操作须人工确认。'

  if (p.closed) {
    verdictLabel = '已结案'
    headline = '签收单和各票费用授权已核对，案件已结案'
    consequenceText = '所有回执、签认、授权和办理记录已归档，当前只读。'
    humanGateNote = '案件已结案归档。'
  } else if (hasConflictFreeze) {
    verdictLabel = '冲突冻结'
    headline = '同号回执冲突，后续办理已冻结'
    consequenceText = '核对船司和码头回复后，由客服人工签认分流。'
    humanGateNote = '冲突未签认前，不按单边回执推进办理。'
  } else if (isStale) {
    verdictLabel = '签认需重审'
    headline = '新回执改变了箱况，原签认失效'
    consequenceText = '重新核对箱况并签认后，才能继续结案。'
    humanGateNote = '旧签认失效期间不能结案，需人工重签。'
  } else if (hasMissedBreak) {
    verdictLabel = '失约待重评'
    headline = `${c.transfer ?? '中转港'}确认接驳失约，需人工重评`
    consequenceText = '先记录替代班次和交期评估，再继续后续或结案。'
  } else if (p.paused) {
    verdictLabel = '已暂停'
    headline = '在途跟进已暂停'
    consequenceText = '已有记录不变，拿到书面确认后点「恢复」。'
  } else if (isOverdueUnverified) {
    verdictLabel = '到期无回执'
    headline = '已过计划接驳时间，暂未收到实际回执'
    consequenceText = '计划时间只做查证提醒，不算实际接驳，也不自动记失约。'
  } else if (p.stage === '04') {
    verdictLabel = flow.latestReview?.decision?.allowed ? '复核允许，待办理' : '04 场内待办'
    headline = flow.receiptAction
      ? `已登记办理回执 ${flow.receiptAction.event?.operationId ?? ''}`
      : flow.latestReview?.decision?.allowed
        ? '复核已允许，办理完成后登记操作回执'
        : `重箱在场待办，逐票授权 ${flow.fullBills}/${flow.affected}`
    consequenceText = flow.hint
  } else if (p.stage === '05') {
    verdictLabel = '首程已装船'
    headline = '首程已装船，持续跟进中转与交付'
    consequenceText = flow.hint
  }

  const entries: AxisEntry[] = []
  const byId: Record<string, AxisEntry> = {}
  const conflictReceipts: Receipt[] = x.conflicts
  let conflictEmitted = false
  let vesselLegMarked = false

  const findReceiptIndex = (eventId: string, receivedAt: string, kind: string) =>
    visible.findIndex((r) => r.eventId === eventId && r.receivedAt === receivedAt && r.kind === kind)

  for (const item of flow.timeline) {
    if (item.type === 'receipt') {
      const rIdx = findReceiptIndex(item.eventId ?? '', item.at, item.kind ?? '')
      const r = rIdx >= 0 ? visible[rIdx] : null
      if (!r) continue

      const noteStr = ctl.note(r)

      if (conflictReceipts.includes(r)) {
        if (conflictEmitted) continue
        conflictEmitted = true
        const first = conflictReceipts[0]
        const second = conflictReceipts[1] ?? first
        const lagMin = Math.max(0, ...conflictReceipts.map((cr) => delay(cr)))
        const entry: AxisEntry = {
          id: 'anomaly-conflict',
          dataNode: 'anomaly-conflict',
          kind: 'conflict',
          tone: decision.verified ? 'muted' : 'bad',
          timeText: `${fmtDT(first.receivedAt)}`,
          subTag: decision.verified ? '冲突已留档' : '同号冲突',
          locationOrParty: `${first.source} · ${first.eventId}`,
          title: '装船与在场回执矛盾',
          summary: '',
          eventId: first.eventId,
          occurredAt: first.occurredAt,
          receivedAt: `${fmtDT(first.receivedAt)} / ${time(second.receivedAt)}`,
          lagMinutes: lagMin,
          source: first.source === second.source ? first.source : `${first.source} / ${second.source}`,
          consequence: decision.verified
            ? '原始冲突已留档，业务员已按书面核实完成分流。'
            : '同一箱号收到相反结论，已冻结后续办理，待核实后签认。',
          verbatimReceipts: [...conflictReceipts],
          receiptIndex: rIdx,
          isArchived: decision.verified,
        }
        entries.push(entry)
        byId[entry.id] = entry
        continue
      }

      const dMin = delay(r)
      const title = names[r.kind] ?? r.kind
      let kind: AxisNodeKind = 'milestone'
      let tone: AxisTone = 'muted'
      let subTag = ''
      let consequence = ''
      let dashedNext = false
      let dataNode: string | undefined

      if (noteStr === '重复回执') {
        kind = 'dup'
        tone = 'muted'
        subTag = '重复已合并'
        consequence = `与同号回执 ${r.eventId} 内容一致，已去重。`
        dataNode = `dup-${rIdx}`
      } else if (noteStr === '迟到回执') {
        kind = 'late'
        tone = 'warn'
        subTag = `延迟 +${dMin} 分钟`
        consequence = `发生于 ${fmtDT(r.occurredAt)}，晚 ${dMin} 分钟收到；只补入历史，不回退箱况。`
        dataNode = `late-${rIdx}`
      } else if (r.kind === 'CONNECT_PLAN') {
        kind = 'plan'
        tone = 'info'
        const dueLabel = typeof r.payload?.dueAt === 'string' ? `截止 ${time(r.payload.dueAt)}` : '计划中'
        subTag = dueLabel
        consequence = '船司计划窗口，不算实际接驳。'
        dashedNext = true
        dataNode = 'plan-connect'
      } else if (r.kind === 'MISSED') {
        kind = 'missed'
        tone = 'bad'
        subTag = '接驳失约'
        consequence = '中转站确认未赶上二程船，需人工重评。'
        dataNode = 'anomaly-missed'
      } else if (r.kind === 'REPLY' && r.payload?.answer === null) {
        kind = 'pending'
        tone = 'warn'
        subTag = '到期无回执'
        consequence = '已过计划接驳时间但暂未收到回执，继续查证。'
        dataNode = 'pending-reply'
      } else if (r.kind === 'REPLY') {
        kind = 'reply'
        tone = 'muted'
        const q = r.payload?.question
        subTag = q === 'H01' ? '未装船' : q === 'H02' ? '重箱在场' : '书面核实'
        consequence = '责任方书面核实，可作为人工分流依据。'
        dataNode = `reply-${rIdx}`
      } else if (r.kind === 'LOADED') {
        consequence = `已装上 ${c.ship}。`
      } else if (r.kind === 'SIGN') {
        consequence = '已收回签收单。'
      }

      let vesselLegAfter: string | undefined
      if (r.kind === 'LOADED' && !vesselLegMarked) {
        vesselLegMarked = true
        vesselLegAfter = `${c.ship}${c.transfer ? ` · 经${c.transfer}中转` : ' · 直达'}`
      }

      const rawSummary = String(r.payload?.text ?? '')
      const entry: AxisEntry = {
        id: `rc-${rIdx}-${r.eventId}`,
        dataNode,
        kind,
        tone,
        timeText: fmtDT(r.receivedAt),
        subTag: subTag === title ? '' : subTag,
        locationOrParty: locationForReceipt(r, c.transfer, c.port),
        title,
        summary: trimRedundantSummary(title, rawSummary),
        eventId: r.eventId,
        occurredAt: r.occurredAt,
        receivedAt: r.receivedAt,
        lagMinutes: dMin,
        source: r.source,
        consequence,
        verbatimReceipts: [r],
        receiptIndex: rIdx,
        dashedNext,
        vesselLegAfter,
      }
      entries.push(entry)
      byId[entry.id] = entry
    } else {
      const rawAction = p.actions.find((a) => a.id === item.id)
      const isDenied = item.allowed === false || rawAction?.decision?.allowed === false
      let tone: AxisTone = isDenied ? 'bad' : 'ok'
      let subTag = ''
      let title = actionTitleMap[item.type] ?? item.kindLabel
      let summary = String(item.text || '')
      let detailBullets: string[] | undefined
      let consequence = ''

      if (item.type === 'manual-route') {
        const res = rawAction?.result ?? ''
        title = `人工签认 · ${routeLabels[res] ?? res}`
        tone = res === 'VERIFY' ? 'warn' : 'ok'
        consequence = isStale ? '后续新回执已改变箱况，原签认需重审。' : '已绑定核实依据并确认分流。'
      } else if (item.type === 'manual-authorization') {
        const billId = rawAction?.billId ?? ''
        title = `${billId} 客户授权`
        summary = rawAction?.authorization?.source?.text ?? summary
        consequence = `已记录 ${billId} 的船期、费用与范围确认。`
      } else if (item.type === 'execution-review') {
        const allowed = rawAction?.decision?.allowed === true
        title = allowed ? '办理条件复核 · 允许办理' : '办理条件复核 · 阻断'
        tone = allowed ? 'ok' : 'bad'
        const reasons = [...(rawAction?.decision?.reasons ?? []), ...(rawAction?.decision?.missingEvidence ?? [])]
        if (allowed) {
          summary = '授权、报价、舱位和四项许可均已通过（仍需人工登记办理回执）。'
          consequence = '复核放行，等待登记实际办理回执。'
        } else {
          summary = `${reasons.length} 项未满足，见右侧逐票授权`
          detailBullets = reasons
          consequence = '前置条件未齐，已拦下并留记录。'
        }
      } else if (item.type === 'execution-receipt') {
        const opId = rawAction?.event?.operationId ?? ''
        title = `办理回执 ${opId}`
        tone = 'ok'
        summary = rawAction?.note || `操作号 ${opId} 已留档`
        consequence = `操作号 ${opId} 已登记。`
      } else if (item.type === 'manual-control') {
        const act = rawAction?.action
        if (act === 'pause') {
          title = '暂停跟进'
          tone = 'warn'
        } else if (act === 'resume') {
          title = '恢复跟进'
          tone = 'ok'
        } else if (act === 'reassess') {
          title = '失约后重评完成'
          tone = 'ok'
        }
      } else if (item.type === 'manual-close') {
        const allowed = rawAction?.allowed === true
        title = allowed ? '签收结案核对 · 已结案' : '签收结案核对 · 阻断'
        tone = allowed ? 'ok' : 'bad'
        if (!allowed && rawAction?.reasons?.length) {
          summary = `${rawAction.reasons.length} 项结案条件未满足`
          detailBullets = rawAction.reasons
        }
        consequence = allowed ? '签收单、费用授权和签认已核验，案件归档。' : '条件未齐，保持未结案。'
      }

      const entry: AxisEntry = {
        id: `act-${item.id}`,
        dataNode: `action-${item.type}`,
        kind: 'action',
        tone,
        timeText: fmtDT(item.at),
        subTag,
        locationOrParty: item.actor || '客服',
        title,
        summary,
        detailBullets,
        eventId: item.id,
        occurredAt: item.at,
        receivedAt: item.at,
        source: item.actor || '客服',
        consequence,
        allowed: !isDenied,
      }
      entries.push(entry)
      byId[entry.id] = entry
    }
  }

  // Human gate node on the vertical axis
  let gateTitle = '人工跟进'
  let gateSubTag = ''
  let gateSummary = flow.hint
  let gateTone: AxisTone = verdictTone === 'bad' ? 'bad' : verdictTone === 'warn' ? 'warn' : 'gate'
  let gateTrigger: 'route' | 'flow' | null = null
  let gateActionLabel = ''

  if (p.closed) {
    gateTitle = '已结案，记录只读'
    gateSummary = '可拖动回放游标查看历史时点。'
    gateTone = 'ok'
  } else if (hasConflictFreeze) {
    gateTitle = '待人工签认分流'
    gateSummary = '核对上方冲突原文与书面回复后，确认 04 在场或 05 已装船。'
    gateTone = 'bad'
    gateTrigger = 'route'
    gateActionLabel = '核对箱况并签认'
  } else if (isStale) {
    gateTitle = '待重审箱况签认'
    gateSummary = '新回执改变了箱况，重签后才能结案。'
    gateTone = 'bad'
    gateTrigger = 'route'
    gateActionLabel = '重新核对箱况'
  } else if (hasMissedBreak) {
    gateTitle = '待失约后重评'
    gateSummary = '记录替代班次与交期影响。'
    gateTone = 'warn'
    gateTrigger = 'flow'
    gateActionLabel = '失约后重评'
  } else if (p.stage === '04') {
    if (flow.fullBills < flow.affected) {
      gateTitle = `待补齐客户授权（${flow.fullBills}/${flow.affected}）`
      gateSummary = '同箱两票均需完整确认船期、费用和范围。'
      gateTone = 'warn'
      gateTrigger = 'flow'
      gateActionLabel = '录入客户授权'
    } else if (!flow.latestReview?.decision?.allowed) {
      gateTitle = '待复核办理条件'
      gateSummary = '授权和许可已齐，提交复核（不自动办理）。'
      gateTone = 'gate'
      gateTrigger = 'flow'
      gateActionLabel = '复核办理条件'
    } else if (!flow.receiptAction) {
      gateTitle = '待登记办理回执'
      gateSummary = '复核已允许，办理完成后填写实际操作号。'
      gateTone = 'ok'
      gateTrigger = 'flow'
      gateActionLabel = '登记办理回执'
    } else {
      gateTitle = '跟进后续装船凭证'
      gateSummary = '收到船司装船回执后补录，进入在途跟踪。'
      gateTone = 'ok'
      gateTrigger = 'flow'
      gateActionLabel = '补证 / 登记回执'
    }
  } else if (flow.canCloseReady) {
    gateTitle = '待签收结案核对'
    gateSummary = '签收单和费用授权已齐，由客服提交结案。'
    gateTone = 'ok'
    gateTrigger = 'flow'
    gateActionLabel = '签收结案核对'
  } else {
    gateTitle = `待处理 · ${p.nextOwner}`
    gateSummary = flow.hint
    gateTone = 'gate'
    gateTrigger = flow.primaryAction ? 'flow' : 'route'
    gateActionLabel = flow.primaryAction ? '执行下一步' : '核对箱况'
  }

  const gateEntry: AxisEntry = {
    id: 'human-gate',
    dataNode: 'human-gate',
    kind: 'gate',
    tone: gateTone,
    timeText: p.closed ? '已完成' : '当前关口',
    subTag: gateSubTag,
    locationOrParty: p.nextOwner,
    title: gateTitle,
    summary: gateSummary,
    consequence: humanGateNote,
    actionTrigger: gateTrigger,
    actionLabel: gateActionLabel,
    dashedNext: !p.closed,
  }
  entries.push(gateEntry)
  byId[gateEntry.id] = gateEntry

  if (!p.closed) {
    const destEntry: AxisEntry = {
      id: 'planned-destination',
      kind: 'planned-stop',
      tone: 'muted',
      timeText: flow.proposal.deliveryDate ? String(flow.proposal.deliveryDate) : '交期待定',
      subTag: '预计交付',
      locationOrParty: `${c.port} (${c.code})`,
      title: `目的港交付签收${c.transfer ? `（经${c.transfer}）` : ''}`,
      summary: `最晚交期 ${flow.proposal.requiredBy ?? '待定'}，收齐签收单和费用授权后结案。`,
      consequence: '目标交付日期，不代表已送达。',
    }
    entries.push(destEntry)
    byId[destEntry.id] = destEntry
  }

  const prop = flow.proposal
  const budgetOk = prop.amount != null && prop.budget != null && prop.amount <= prop.budget
  const spaceLabel = flow.spaceNames[prop.space.state] ?? prop.space.state
  const spaceTone: 'ok' | 'warn' | 'bad' =
    prop.space.state === 'confirmed' ? 'ok' : prop.space.state === 'expired' ? 'bad' : 'warn'
  const shipParts = (c.ship || '').split(' ')

  return {
    caseId: c.id,
    bookingNo: c.bookingNo ?? `${c.id}-BKG`,
    vessel: c.vessel ?? shipParts.slice(0, -1).join(' '),
    voyage: c.voyage ?? shipParts.at(-1) ?? '',
    ship: c.ship,
    containerNo: c.box ?? '待配箱',
    origin: '厦门',
    originCode: 'CNXMN',
    transfer: c.transfer,
    destination: c.port,
    destinationCode: c.code,
    verdictCode,
    verdictTone,
    verdictLabel,
    headline,
    consequenceText,
    humanGateNote,
    hasConflictFreeze,
    isStale,
    entries,
    byId,
    proposal: {
      version: prop.version,
      operationLabel: operationLabels[prop.operation] ?? prop.operation,
      scopeLabels: (prop.scope ?? []).map((s: string) => scopeLabelsMap[s] ?? s),
      amountText: prop.amount != null ? `${prop.amount} ${prop.currency}` : '待定',
      budgetText: prop.budget != null ? `${prop.budget} ${prop.currency}` : '待定',
      budgetOk,
      payerLabel: payerLabels[prop.payer] ?? prop.payer,
      spaceLabel,
      spaceTone,
      deliveryDate: String(prop.deliveryDate ?? '待定'),
      requiredBy: String(prop.requiredBy ?? '待定'),
      permits: Object.entries(prop.permits).map(([key, val]: [string, any]) => ({
        key,
        label: flow.permitNames[key] ?? key,
        stateText: val.state === 'verified' ? '已核实' : val.state === 'failed' ? '未通过' : '待核实',
        tone: val.state === 'verified' ? 'ok' : val.state === 'failed' ? 'bad' : 'warn',
      })),
    },
  }
}
