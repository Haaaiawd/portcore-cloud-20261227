import {ArrowDownUp, ChevronRight, List} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {names, questions, routeLabels, time, words} from './controller.ts'
import {iconFor} from './shared.tsx'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {cn} from '@/lib/utils'

export function RecordsPage({controller: ctl, onExport}: {controller: CaseController; onExport: () => void}) {
  const c = ctl.c
  const flow = ctl.flowView()
  const evidence = ctl.evidenceRows()
  const currentReceipt = c.events[ctl.pos]
  const fmt = (s: string) =>
    (s.slice(5, 10).replace('-', '/') === currentReceipt.receivedAt.slice(5, 10).replace('-', '/')
      ? ''
      : s.slice(5, 10).replace('-', '/') + ' ') + time(s)
  const history = ctl.visibleNotes()

  return (
    <div className="space-y-4" id="ledgerArea">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,.92fr)_minmax(420px,1.08fr)]">
        <Card className="gap-0 overflow-hidden p-0 shadow-xs">
          <div className="flex min-h-11 items-center justify-between border-b border-border bg-background px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <List className="size-4 text-primary"/>
              人工处理与合并时间线
            </h2>
            <span id="flowTimelineCount" className="type-mono text-muted-foreground">共 {flow.timeline.length} 条</span>
          </div>
          <div className="space-y-3 px-4 py-3.5">
            <details id="history" hidden={!history.length} className="rounded-md border border-border bg-background">
              <summary className="cursor-pointer px-3.5 py-2.5 text-[14px] font-medium">
                人工处理记录（{history.length}）
              </summary>
              <div className="border-t border-border px-3.5 py-3">
                <Button type="button" variant="outline" size="sm" className="text-[14px]" onClick={onExport}>
                  导出本案记录
                </Button>
                <div id="notes" className="mt-2.5 space-y-2 text-[14px] leading-6">
                  {history.slice().reverse().map((v: any, index: number) => (
                    <p key={index}>
                      {v.actor} · {new Date(v.savedAt).toLocaleString('zh-CN', {hour12: false})} · {routeLabels[v.result]}
                      　{v.path.map((a: boolean | null, i: number) => questions[i] + words(a)).join('  ')}
                      {v.reason ? '　' + v.reason : ''}
                    </p>
                  ))}
                </div>
              </div>
            </details>
            <div className="flowTimeline flex flex-col gap-1" id="flowTimeline">
              {flow.timeline.length === 0 && <p className="text-[14px] text-muted-foreground">当前时点暂无可见事件</p>}
              {flow.timeline.map((row: any) => (
                <button
                  type="button"
                  key={row.id}
                  className={cn(row.type, 'timeline-row')}
                  data-id={row.id}
                  onClick={() => ctl.inspectFlowItem(row.id)}
                >
                  <span className="tt">{row.timeLabel}</span>
                  <span className="tk">{row.kindLabel}</span>
                  <span className="tx">{row.textLabel}</span>
                  <span className="ta">{row.actorLabel}</span>
                </button>
              ))}
            </div>
            {ctl.manualDetail && <ManualDetail row={ctl.manualDetail} inspectionText={ctl.inspectionText(ctl.manualDetail)}/>}
          </div>
        </Card>

        <Card className="gap-0 overflow-hidden p-0 shadow-xs">
          <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border bg-background px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <List className="size-4 text-primary"/>
              回执明细表
            </h2>
            <div className="flex items-center gap-2">
              <span className="filter-tag" id="activeFilter" hidden={!evidence.activeTag}>
                {evidence.activeTag ? evidence.activeTag + ' · ' + evidence.result.length + ' 条' : ''}
              </span>
              <Button type="button" variant="outline" size="sm" id="order" className="text-[14px]" onClick={() => ctl.toggleSort()}>
                <ArrowDownUp className="size-4"/>
                <span>{ctl.byActual ? '发生时间' : '接收时间'}</span>
              </Button>
            </div>
          </div>
          <Table className="receipt-table">
            <TableHeader>
              <TableRow>
                <TableHead>业务事件</TableHead>
                <TableHead>回执编号</TableHead>
                <TableHead>发生</TableHead>
                <TableHead>接收</TableHead>
                <TableHead>来源</TableHead>
                <TableHead>状态</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody id="rows">
              {evidence.result.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="empty-row">
                    没有匹配的回执{' '}
                    <button type="button" onClick={() => ctl.filterRows(0)}>查看全部</button>
                  </TableCell>
                </TableRow>
              )}
              {evidence.result.map(({r, i}) => {
                const Icon = iconFor(r.kind)
                const note = ctl.note(r)
                const tone = note === '已接收' ? 'tone-ok' : note === '同号冲突' ? 'tone-bad' : note === '迟到回执' ? 'tone-warn' : 'tone-draft'
                return (
                  <TableRow key={r.eventId + r.receivedAt + r.kind} className={cn(i === ctl.selected && 'sel')} onClick={() => ctl.inspectReceipt(r)}>
                    <TableCell>
                      <button type="button" aria-pressed={ctl.selected === i} className="row-kind">
                        <Icon/>
                        {names[r.kind] ?? r.kind}
                      </button>
                    </TableCell>
                    <TableCell className="type-mono">{r.eventId}</TableCell>
                    <TableCell className="type-mono">{fmt(r.occurredAt)}</TableCell>
                    <TableCell className="type-mono">{fmt(r.receivedAt)}</TableCell>
                    <TableCell>{r.source}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('status-badge', tone)}>{note}</Badge>
                    </TableCell>
                    <TableCell><ChevronRight className="size-4 text-muted-foreground"/></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  )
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
    <div className="rounded-md border border-border bg-card p-3.5" id="manualDetail">
      <div className="detail-head">
        <h2>{typeTitle}</h2>
        <Badge variant="outline" className={cn('status-badge', row.allowed === false ? 'tone-bad' : 'tone-ok')}>
          {row.allowed === false ? '阻断留痕' : '人工记录'} · {row.at.slice(11, 16)}
        </Badge>
      </div>
      <p className="evidence">{inspectionText}</p>
      <div className="fields">
        <span>处理时间</span>
        <span className="type-mono">{row.at}</span>
      </div>
    </div>
  )
}
