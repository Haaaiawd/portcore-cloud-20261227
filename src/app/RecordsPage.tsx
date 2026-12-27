import {useState} from 'react'
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronRight,
  Clock,
  List,
  UserCheck,
  XCircle,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, names, questions, routeLabels, time, words} from './controller.ts'
import {iconFor} from './shared.tsx'
import {Button} from '@/components/ui/button'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {cn} from '@/lib/utils'

type LedgerScope = 'all' | 'receipt' | 'manual'

/* UX-22: Single unified chronological ledger (eliminates side-by-side duplication of the same events) */
export function RecordsPage({controller: ctl, onExport}: {controller: CaseController; onExport: () => void}) {
  const [ledgerScope, setLedgerScope] = useState<LedgerScope>('all')
  const flow = ctl.flowView()
  const evidence = ctl.evidenceRows()
  const visRows = ctl.rows()
  const refDay = visRows.length ? day(visRows.at(-1)!.receivedAt) : day(ctl.demoNow)
  const fmt = (s: string) => (day(s) === refDay ? time(s) : `${day(s)} ${time(s)}`)
  const history = ctl.visibleNotes()

  // When a receipt search or filter is active from EvidencePage, show those filtered receipt rows directly.
  const isEvidenceFiltered = Boolean(evidence.activeTag)

  const receiptLookup = new Map<string, {r: any; i: number}>()
  for (let i = 0; i < visRows.length; i++) {
    const r = visRows[i]
    receiptLookup.set(`${r.eventId}|${r.receivedAt}|${r.kind}`, {r, i})
  }

  const unifiedRows = flow.timeline.filter((row: any) => {
    if (ledgerScope === 'receipt') return row.type === 'receipt'
    if (ledgerScope === 'manual') return row.type !== 'receipt'
    return true
  })

  // Apply sort toggle when viewing receipt-only or filtered receipts
  const sortedReceiptRows = evidence.result

  return (
    <div className="space-y-4" id="ledgerArea">
      {/* Collapsible Manual Route Decision Notes (#history) */}
      <details id="history" hidden={!history.length} className="rounded-xl border border-border/80 bg-card">
        <summary className="cursor-pointer px-4 py-3 text-[14px] font-medium text-foreground hover:bg-secondary/40">
          人工分流记录（{history.length}）
        </summary>
        <div className="border-t border-border px-4 py-3 space-y-2.5">
          <Button type="button" variant="outline" size="sm" className="text-[14px]" onClick={onExport}>
            导出本案记录
          </Button>
          <div id="notes" className="space-y-2 text-[14px] leading-6 text-foreground">
            {history.slice().reverse().map((v: any, index: number) => (
              <p key={index}>
                {v.actor} · {day(v.savedAt)} {time(v.savedAt)} · {routeLabels[v.result]}
                {'　'}
                {v.path.map((a: boolean | null, i: number) => questions[i] + words(a)).join('  ')}
                {v.reason ? '　' + v.reason : ''}
              </p>
            ))}
          </div>
        </div>
      </details>

      {/* Unified Chronological Operations & Receipts Ledger */}
      <section className="rounded-xl border border-border/80 bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <List className="size-4 text-muted-foreground"/>
              <span>操作与回执台账</span>
            </h2>
            <span id="flowTimelineCount" className="type-mono text-[14px] text-muted-foreground">
              {isEvidenceFiltered ? `${sortedReceiptRows.length} 条` : `${unifiedRows.length} 条`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEvidenceFiltered && (
              <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5 text-[14px]">
                {(
                  [
                    ['all', '全部'],
                    ['receipt', '回执'],
                    ['manual', '人工'],
                  ] as [LedgerScope, string][]
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={ledgerScope === val}
                    onClick={() => setLedgerScope(val)}
                    className={cn(
                      'rounded-md px-2.5 py-1 transition-colors',
                      ledgerScope === val
                        ? 'bg-secondary font-semibold text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            <span id="activeFilter" hidden={!evidence.activeTag} className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
              {evidence.activeTag ? `${evidence.activeTag} · ${evidence.result.length} 条` : ''}
            </span>

            <Button type="button" variant="outline" size="sm" id="order" className="h-9 text-[14px] bg-card" onClick={() => ctl.toggleSort()}>
              <ArrowDownUp className="size-4"/>
              <span>{ctl.byActual ? '发生时间' : '接收时间'}</span>
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table id="flowTimeline" className="receipt-table">
            <TableHeader>
              <TableRow>
                <TableHead>事件</TableHead>
                <TableHead>编号 / 摘要</TableHead>
                <TableHead>发生 → 接收</TableHead>
                <TableHead>来源 / 处理人</TableHead>
                <TableHead>异常</TableHead>
                <TableHead className="w-8"></TableHead>
              </TableRow>
            </TableHeader>

            <TableBody id="rows">
              {isEvidenceFiltered ? (
                sortedReceiptRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="empty-row">
                      没有匹配的回执{' '}
                      <button type="button" onClick={() => ctl.filterRows(0)}>查看全部</button>
                    </TableCell>
                  </TableRow>
                ) : (
                  sortedReceiptRows.map(({r, i}) => {
                    const Icon = iconFor(r.kind)
                    const noteStr = ctl.note(r)
                    return (
                      <TableRow
                        key={r.eventId + r.receivedAt + r.kind}
                        className={cn(i === ctl.selected && 'sel')}
                        onClick={() => ctl.inspectReceipt(r)}
                      >
                        <TableCell className="whitespace-nowrap">
                          <button
                            type="button"
                            data-id={`R-${r.eventId}-${r.receivedAt}`}
                            aria-pressed={ctl.selected === i}
                            className="receipt row-kind text-left"
                          >
                            <Icon/>
                            <span>{names[r.kind] ?? r.kind}</span>
                            <span className="sr-only"> {r.eventId} {r.payload.text} {r.source}</span>
                          </button>
                        </TableCell>
                        <TableCell>
                          <span className="type-mono text-foreground mr-2">{r.eventId}</span>
                          <span className="text-muted-foreground">{r.payload.text}</span>
                        </TableCell>
                        <TableCell className="type-mono whitespace-nowrap">
                          {fmt(r.occurredAt)} → {fmt(r.receivedAt)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{r.source}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <AnomalyCell noteStr={noteStr}/>
                        </TableCell>
                        <TableCell>
                          <ChevronRight className="size-4 text-muted-foreground"/>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )
              ) : unifiedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="empty-row">
                    当前时点暂无可见记录
                  </TableCell>
                </TableRow>
              ) : (
                unifiedRows.map((row: any) => {
                  if (row.type === 'receipt') {
                    const found = receiptLookup.get(`${row.eventId}|${row.at}|${row.kind}`)
                    const r = found?.r
                    const idx = found?.i ?? -1
                    const Icon = iconFor(row.kind)
                    const noteStr = r ? ctl.note(r) : '已接收'
                    return (
                      <TableRow
                        key={row.id}
                        className={cn(idx === ctl.selected && 'sel')}
                        onClick={() => (r ? ctl.inspectReceipt(r) : ctl.inspectFlowItem(row.id))}
                      >
                        <TableCell className="whitespace-nowrap">
                          <button
                            type="button"
                            data-id={row.id}
                            aria-pressed={idx === ctl.selected}
                            className={cn(row.type, 'row-kind text-left')}
                          >
                            <Icon/>
                            <span>{row.kindLabel}</span>
                            <span className="sr-only"> {row.eventId ?? ''} {row.textLabel} {row.actorLabel}</span>
                          </button>
                        </TableCell>
                        <TableCell>
                          <span className="type-mono text-foreground mr-2">{row.eventId}</span>
                          <span className="text-muted-foreground">{row.textLabel}</span>
                        </TableCell>
                        <TableCell className="type-mono whitespace-nowrap">
                          {r ? `${fmt(r.occurredAt)} → ${fmt(r.receivedAt)}` : row.timeLabel}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{row.actorLabel}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <AnomalyCell noteStr={noteStr}/>
                        </TableCell>
                        <TableCell>
                          <ChevronRight className="size-4 text-muted-foreground"/>
                        </TableCell>
                      </TableRow>
                    )
                  }

                  // Manual / Execution / Control row integrated cleanly into the same table
                  const denied = row.allowed === false
                  return (
                    <TableRow
                      key={row.id}
                      className={cn(ctl.manualDetail?.id === row.id && 'sel', 'bg-secondary/25')}
                      onClick={() => ctl.inspectFlowItem(row.id)}
                    >
                      <TableCell className="whitespace-nowrap pl-5">
                        <button
                          type="button"
                          data-id={row.id}
                          className={cn(row.type, 'row-kind text-left')}
                        >
                          <UserCheck className="size-4 text-primary shrink-0"/>
                          <span>{row.kindLabel}</span>
                          <span className="sr-only"> {row.textLabel} {row.actorLabel}</span>
                        </button>
                      </TableCell>
                      <TableCell className="text-foreground">
                        {row.textLabel}
                      </TableCell>
                      <TableCell className="type-mono whitespace-nowrap text-muted-foreground">
                        {row.timeLabel}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{row.actorLabel}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {denied ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--bad)]">
                            <XCircle className="size-4"/>
                            <span>阻断</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="size-4 text-muted-foreground"/>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {ctl.manualDetail && (
        <ManualDetail row={ctl.manualDetail} inspectionText={ctl.inspectionText(ctl.manualDetail)}/>
      )}
    </div>
  )
}

function AnomalyCell({noteStr}: {noteStr: string}) {
  if (noteStr === '同号冲突') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--bad)]">
        <XCircle className="size-4"/>
        <span>同号冲突</span>
      </span>
    )
  }
  if (noteStr === '迟到回执') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--warn)]">
        <Clock className="size-4"/>
        <span>迟到回执</span>
      </span>
    )
  }
  if (noteStr === '重复回执') {
    return <span className="text-muted-foreground">重复回执</span>
  }
  return <span className="text-muted-foreground">—</span>
}

function ManualDetail({row, inspectionText}: {row: any; inspectionText: string}) {
  const typeTitle = ({
    'manual-route': '客服箱况确认',
    'manual-authorization': '客户授权录入',
    'execution-review': '办理条件复核',
    'execution-receipt': '实际办理回执',
    'manual-control': '人工处理',
    'manual-close': '签收结案核对',
  } as Record<string, string>)[row.type as string] ?? row.type
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-2" id="manualDetail">
      <div className="detail-head mb-0">
        <h2>{typeTitle}</h2>
        <span className={cn('inline-flex items-center gap-1 text-[14px] font-semibold', row.allowed === false ? 'text-[var(--bad)]' : 'text-muted-foreground')}>
          {row.allowed === false && <AlertTriangle className="size-4"/>}
          <span>{row.allowed === false ? '阻断留痕' : '人工记录'} · {row.at.slice(11, 16)}</span>
        </span>
      </div>
      <p className="evidence">{inspectionText}</p>
      <div className="fields">
        <span>处理时间</span>
        <span className="type-mono">{row.at}</span>
      </div>
    </div>
  )
}
