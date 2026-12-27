import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  CircleAlert,
  Clock3,
  Copy,
  FileText,
  History,
  List,
  Search,
  X,
  XCircle,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, delay, names, time} from './controller.ts'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {cn} from '@/lib/utils'

const filterIcons = [List, History, Copy, CircleAlert]

export function EvidencePage({controller: ctl}: {controller: CaseController}) {
  const evidence = ctl.evidenceRows()
  const detail = ctl.detailView()
  const rows = ctl.rows()
  const currentReceipt = rows.at(-1)
  const refDay = currentReceipt ? day(currentReceipt.receivedAt) : day(ctl.demoNow)
  const fmt = (s: string) => (day(s) === refDay ? time(s) : `${day(s)} ${time(s)}`)

  const maxDelay = Math.max(30, ...rows.map(delay))
  const groupCounts = evidence.groups.map(([, , fn]) => rows.filter(fn).length)

  return (
    <div className="space-y-4" id="evidenceArea">
      {/* Toolbar: Search + Segmented Filters (Zero-Count Muted) + Sort */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/80 bg-card p-3">
        <label className="relative min-w-[200px] flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
          <Input
            id="find"
            type="search"
            value={ctl.find}
            onChange={(e) => ctl.updateFind(e.target.value)}
            placeholder="搜编号、来源、原文"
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

        <div id="filters" className="inline-flex flex-wrap items-center rounded-lg border border-border bg-background p-0.5">
          {evidence.groups.map(([key, label], index) => {
            const Icon = filterIcons[index]
            const count = groupCounts[index]
            const active = ctl.mode === index
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => ctl.filterRows(index)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[14px] transition-colors whitespace-nowrap',
                  active
                    ? 'bg-secondary font-semibold text-foreground'
                    : count === 0
                      ? 'text-muted-foreground/55 hover:text-muted-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="size-4 shrink-0"/>
                <span>{label}</span>
                <em className="type-mono not-italic">{count}</em>
              </button>
            )
          })}
        </div>

        <Button type="button" id="sort" variant="outline" size="sm" className="h-9 text-[14px] bg-card" onClick={() => ctl.toggleSort()}>
          <ArrowDownUp className="size-4"/>
          <span>{ctl.byActual ? '按发生时间' : '按接收时间'}</span>
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.12fr)_minmax(360px,0.88fr)] items-start">
        {/* UX-20: Readable Delay Swimlane (发生 ●────→ 接收) */}
        <section className="rounded-xl border border-border/80 bg-card overflow-hidden">
          <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <Clock3 className="size-4 text-muted-foreground"/>
              <span>回执接收与延迟</span>
            </h2>
            <span id="total" className="type-mono text-[14px] text-muted-foreground whitespace-nowrap">
              {rows.length} 条 · 去重后 {ctl.x.revision} 条
            </span>
          </div>

          <div id="plot" className="divide-y divide-border/70 px-2 py-2">
            {rows.length === 0 && (
              <p className="py-8 text-center text-[14px] text-muted-foreground">当前系统时间下暂无可见回执。</p>
            )}
            {rows.map((receipt, i) => {
              const d = delay(receipt)
              const noteStr = ctl.note(receipt)
              const isDup = !ctl.x.records.includes(receipt)
              const isConflict = noteStr === '同号冲突'
              const pct = d > 0 ? Math.max(18, Math.min(100, Math.round((d / maxDelay) * 100))) : 0

              return (
                <button
                  key={receipt.eventId + receipt.receivedAt + receipt.kind}
                  type="button"
                  className="series swimlane-row"
                  aria-pressed={ctl.selected === i}
                  onClick={() => ctl.choose(i)}
                  aria-label={`${fmt(receipt.receivedAt)} ${names[receipt.kind] ?? receipt.kind} 延迟 ${d} 分钟`}
                >
                  {/* Col 1: Event + Source */}
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-foreground truncate">
                      {names[receipt.kind] ?? receipt.kind}
                    </div>
                    <div className="text-[14px] text-muted-foreground truncate">
                      {receipt.source}
                    </div>
                  </div>

                  {/* Col 2: Visual Occurred → Received Arrow Swimlane */}
                  <div className="hidden sm:flex items-center gap-2 min-w-0">
                    <span className="type-mono text-[14px] text-muted-foreground shrink-0">
                      {fmt(receipt.occurredAt)}
                    </span>
                    {d > 0 ? (
                      <div className="flex flex-1 items-center gap-1 min-w-[60px]">
                        <span
                          className={cn(
                            'h-[2px] rounded-full',
                            isConflict
                              ? 'bg-[var(--bad)]'
                              : isDup
                                ? 'border-t-2 border-dashed border-muted-foreground bg-transparent'
                                : 'bg-[var(--warn)]'
                          )}
                          style={{width: `${pct}%`, minWidth: '18px'}}
                        />
                        <ArrowRight
                          className={cn(
                            'size-3.5 shrink-0',
                            isConflict ? 'text-[var(--bad)]' : isDup ? 'text-muted-foreground' : 'text-[var(--warn)]'
                          )}
                        />
                        <span className="type-mono text-[14px] text-foreground shrink-0">
                          {fmt(receipt.receivedAt)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[14px] text-muted-foreground">实时到达</span>
                    )}
                  </div>

                  {/* Col 3: Right-Aligned Anomaly/Delay Indicator (No Green Pill for Normal) */}
                  <div className="text-right shrink-0 whitespace-nowrap text-[14px]">
                    {isConflict ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--bad)]">
                        <XCircle className="size-4"/>
                        <span>同号冲突</span>
                      </span>
                    ) : isDup ? (
                      <span className="text-muted-foreground">重复已合并</span>
                    ) : d > 0 ? (
                      <span className="type-mono font-semibold text-[var(--warn)]">+{d} 分钟</span>
                    ) : (
                      <span className="text-muted-foreground">实时</span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* Verbatim Receipt Verification Detail */}
        <section className="rounded-xl border border-border/80 bg-card overflow-hidden">
          <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <FileText className="size-4 text-muted-foreground"/>
              <span>回执原文</span>
            </h2>
            {detail.selected && (
              <span id="ref" className="type-mono text-[14px] max-w-[55%] truncate text-muted-foreground">
                {detail.selected.eventId}
              </span>
            )}
          </div>

          <div className="detail px-4 py-3.5" id="detail">
            {!detail.selected ? (
              <p className="py-6 text-[14px] text-muted-foreground">当前系统时间下暂无可查看的回执。</p>
            ) : (
              <>
                <div className="detail-head">
                  <h2>
                    {detail.selected.source} · {detail.rows.length > 1 ? '同号冲突对比' : (names[detail.selected.kind] ?? detail.selected.kind)}
                  </h2>
                  {detail.note !== '已接收' && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[14px] font-semibold',
                        detail.note === '同号冲突'
                          ? 'text-[var(--bad)]'
                          : detail.note === '迟到回执'
                            ? 'text-[var(--warn)]'
                            : 'text-muted-foreground'
                      )}
                    >
                      {detail.note === '同号冲突' ? (
                        <XCircle className="size-4"/>
                      ) : detail.note === '迟到回执' ? (
                        <AlertTriangle className="size-4"/>
                      ) : null}
                      <span>{detail.note}</span>
                    </span>
                  )}
                </div>

                {detail.rows.length > 1 ? (
                  <div className="my-2.5 grid gap-2.5 sm:grid-cols-2">
                    {detail.rows.map((receipt: any, idx: number) => (
                      <div key={receipt.eventId + receipt.receivedAt + receipt.kind} className="border-l-2 border-l-[var(--bad)] bg-[var(--bad-bg)]/50 pl-3 pr-2.5 py-2 rounded-r-md">
                        <div className="flex items-center justify-between gap-2 text-[14px] text-[var(--bad)] font-semibold">
                          <span>{idx === 0 ? '支线 A' : '支线 B'} · {names[receipt.kind] ?? receipt.kind}</span>
                          <span className="type-mono shrink-0">{time(receipt.receivedAt)}</span>
                        </div>
                        <p className="evidence mt-1.5 mb-0 border-l-0 bg-transparent p-0">{receipt.payload.text}</p>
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
                  <span className="type-mono text-foreground">
                    {fmt(detail.selected.occurredAt)} → {fmt(detail.selected.receivedAt)}
                    {delay(detail.selected) > 0 ? `（+${delay(detail.selected)} 分钟）` : ''}
                  </span>
                </div>

                <details className="raw-details">
                  <summary className="text-muted-foreground hover:text-foreground">原始数据</summary>
                  <pre className="type-mono">{JSON.stringify(detail.rows, null, 2)}</pre>
                </details>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
