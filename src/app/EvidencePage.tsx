import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Copy,
  FileText,
  History,
  List,
  Search,
  X,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {delay, names, time} from './controller.ts'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {cn} from '@/lib/utils'

const filterIcons = [List, History, Copy, CircleAlert]

export function EvidencePage({controller: ctl}: {controller: CaseController}) {
  const c = ctl.c
  const evidence = ctl.evidenceRows()
  const detail = ctl.detailView()
  const rows = ctl.rows()
  const currentReceipt = c.events[ctl.pos]
  const fmt = (s: string) =>
    (s.slice(5, 10).replace('-', '/') === currentReceipt.receivedAt.slice(5, 10).replace('-', '/')
      ? ''
      : s.slice(5, 10).replace('-', '/') + ' ') + time(s)
  const ceiling = Math.max(60, Math.ceil(Math.max(0, ...rows.map(delay)) / 60) * 60)
  const groupCounts = evidence.groups.map(([, , fn]) => rows.filter(fn).length)
  const noteTone = detail.note === '已接收' ? 'ok' : detail.note === '同号冲突' ? 'bad' : detail.note === '迟到回执' ? 'warn' : 'draft'

  return (
    <div className="space-y-4" id="evidenceArea">
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-border bg-card p-3 shadow-xs">
        <label className="relative min-w-[200px] flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
          <Input
            id="find"
            type="search"
            value={ctl.find}
            onChange={(e) => ctl.updateFind(e.target.value)}
            placeholder="查找编号、来源、原文…"
            aria-label="查找当前回执"
            className="h-9 pl-9 pr-8 text-[14px]"
          />
          <button
            type="button"
            id="clearFind"
            hidden={!evidence.q}
            aria-label="清空搜索"
            onClick={() => ctl.clearFind()}
            className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4"/>
          </button>
        </label>
        <div id="filters" className="flex flex-wrap gap-1.5">
          {evidence.groups.map(([key, label], index) => {
            const Icon = filterIcons[index]
            return (
              <Button
                key={key}
                type="button"
                variant={ctl.mode === index ? 'secondary' : 'outline'}
                size="sm"
                aria-pressed={ctl.mode === index}
                className="text-[14px]"
                onClick={() => ctl.filterRows(index)}
              >
                <Icon className="size-4"/>
                <span>{label}</span>
                <em className="type-mono not-italic text-muted-foreground">{groupCounts[index]}</em>
              </Button>
            )
          })}
        </div>
        <Button type="button" id="sort" variant="outline" size="sm" className="text-[14px]" onClick={() => ctl.toggleSort()}>
          <ArrowDownUp className="size-4"/>
          <span>{ctl.byActual ? '按接收时间排序' : '按发生时间排序'}</span>
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,.85fr)]">
        <Card className="gap-0 overflow-hidden p-0 shadow-xs">
          <div className="flex min-h-11 items-center justify-between border-b border-border bg-background px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Clock3 className="size-4 text-primary"/>
              回执接收与延迟分布
            </h2>
            <span id="total" className="type-mono text-muted-foreground">
              收到 {ctl.pos + 1} 条 · 去重后 {ctl.x.revision} 条
            </span>
          </div>
          <div className="graph px-4 pb-3 pt-3.5">
            <div className="mb-2.5 flex items-center gap-4 text-[14px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><i className="legend-block"/>非重复</span>
              <span className="flex items-center gap-1.5"><i className="legend-block ghost"/>重复</span>
              <b id="unit" className="type-mono ml-auto font-normal">每行 {ceiling / 12} 分钟</b>
            </div>
            <div id="plot" className="plot">
              <div className="axis" aria-hidden="true">
                <div>{[1, 0.75, 0.5, 0.25, 0].map((n) => <span key={n}>{n * ceiling}</span>)}</div>
                <span>接收</span>
              </div>
              {rows.map((receipt, i) => {
                const blocks = Math.round((delay(receipt) * 12) / ceiling)
                return (
                  <button
                    key={receipt.eventId + receipt.receivedAt + receipt.kind}
                    type="button"
                    className="series"
                    aria-pressed={ctl.selected === i}
                    onClick={() => ctl.choose(i)}
                    aria-label={fmt(receipt.receivedAt) + ' 延迟 ' + delay(receipt) + ' 分钟'}
                    title={fmt(receipt.receivedAt) + ' ' + (names[receipt.kind] ?? receipt.kind) + ' · ' + delay(receipt) + ' 分钟'}
                  >
                    <span className="blocks">
                      {Array.from({length: 12}, (_, k) => (
                        <i key={k} className={cn(12 - k <= blocks && (ctl.x.records.includes(receipt) ? 'on' : 'ghost'))}/>
                      ))}
                    </span>
                    {delay(receipt) === 0 && <b className="zero">0</b>}
                    <span>{fmt(receipt.receivedAt)}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex items-center gap-2.5 border-t border-border bg-background px-4 py-2.5">
            <Button type="button" id="prev" variant="outline" size="icon-sm" aria-label="上一条" disabled={ctl.pos === 0} onClick={() => ctl.seekAndStop(ctl.pos - 1)}>
              <ChevronLeft/>
            </Button>
            <span className="text-[14px] text-muted-foreground">接收游标</span>
            <input
              type="range"
              min="0"
              max={c.events.length - 1}
              step="1"
              aria-label="接收时间"
              id="range"
              value={ctl.pos}
              onChange={(e) => ctl.seekAndStop(Number(e.target.value))}
              className="scrubber-range min-w-0 flex-1"
            />
            <span id="count" className="type-mono font-medium">{ctl.pos + 1} / {c.events.length}</span>
            <Button type="button" id="next" variant="outline" size="icon-sm" aria-label="下一条" disabled={ctl.pos === c.events.length - 1} onClick={() => ctl.seekAndStop(ctl.pos + 1)}>
              <ChevronRight/>
            </Button>
          </div>
        </Card>

        <Card className="gap-0 overflow-hidden p-0 shadow-xs">
          <div className="flex min-h-11 items-center justify-between border-b border-border bg-background px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <FileText className="size-4 text-primary"/>
              回执原文核验
            </h2>
            <span id="ref" className="type-mono max-w-[50%] truncate text-muted-foreground">{detail.selected.eventId}</span>
          </div>
          <div className="detail px-4 py-3.5" id="detail">
            <div className="detail-head">
              <h2>{detail.selected.source} · {detail.rows.length > 1 ? '同号冲突对比' : (names[detail.selected.kind] ?? detail.selected.kind)}</h2>
              <Badge variant="outline" className={cn('status-badge', `tone-${noteTone}`)}>{detail.note}</Badge>
            </div>
            {detail.rows.length > 1 ? (
              <div className="my-2.5 grid gap-2.5 sm:grid-cols-2">
                {detail.rows.map((receipt: any) => (
                  <div key={receipt.eventId + receipt.receivedAt + receipt.kind} className="rounded-md border border-[var(--bad-bd)] bg-[var(--bad-bg)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[14px] text-[var(--bad)] font-semibold">
                      <span>{receipt.source} · {names[receipt.kind] ?? receipt.kind}</span>
                      <span className="type-mono">{time(receipt.receivedAt)}</span>
                    </div>
                    <p className="evidence mt-2 mb-0 border-l-[var(--bad)]">{receipt.payload.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              detail.rows.map((receipt: any) => (
                <p className="evidence" key={receipt.eventId + receipt.receivedAt + receipt.kind}>{receipt.payload.text}</p>
              ))
            )}
            {detail.note !== '已接收' && (
              <p className="warn mt-2.5">
                {detail.note === '同号冲突'
                  ? '两份内容矛盾，等待核实。'
                  : detail.note === '重复回执'
                    ? '已合并到首次回执。'
                    : ctl.x.current && new Date(detail.selected.occurredAt).getTime() < new Date(ctl.x.current.occurredAt).getTime()
                      ? '补入历史，当前箱况仍为' + ({
                          '02': '待提箱',
                          '03': '已提箱',
                          '04': '已进场',
                          '05': '已装船',
                          '01': '已交付',
                        } as Record<string, string>)[ctl.x.stage] + '。'
                      : '已补入历史。'}
              </p>
            )}
            <div className="fields">
              <span>发生 → 接收</span>
              <span className="type-mono">{fmt(detail.selected.occurredAt)} → {fmt(detail.selected.receivedAt)}</span>
            </div>
            <details className="raw-details">
              <summary>原始数据</summary>
              <pre className="type-mono">{JSON.stringify(detail.rows, null, 2)}</pre>
            </details>
          </div>
        </Card>
      </div>
    </div>
  )
}
