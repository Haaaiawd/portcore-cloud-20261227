import {useEffect, useMemo, useState, useSyncExternalStore} from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Moon,
  RotateCcw,
  Search,
  Ship,
  Sun,
  X,
  XCircle,
} from 'lucide-react'
import {
  DEFAULT_DEMO_NOW,
  isoLocal,
  type CaseController,
  type CaseRowSummary,
} from './controller.ts'
import {ExpandedCasePanel} from './ExpandedCasePanel.tsx'
import {FlowDialog} from './FlowDialog.tsx'
import {Button} from '@/components/ui/button'
import {cn} from '@/lib/utils'

type ScopeFilter = 'all' | 'attention' | 'closed'
type SortKey = 'default' | 'port' | 'vessel' | 'eta' | 'status'
type SortDir = 'asc' | 'desc'

const sortLabels: Record<SortKey, string> = {
  default: '默认排期',
  port: '目的港',
  vessel: '船名航次',
  eta: '最新动态',
  status: '状态',
}

function Highlight({text, query}: {text: string; query: string}) {
  const q = query.trim()
  if (!q) return <>{text}</>
  const lower = text.toLowerCase()
  const qLower = q.toLowerCase()
  const idx = lower.indexOf(qLower)
  if (idx < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-mark">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  )
}

function StatusGlyph({tone, closed}: {tone: 'ok' | 'warn' | 'bad'; closed: boolean}) {
  if (closed) return <CheckCircle2 className="size-4 text-[var(--ok)] shrink-0" aria-hidden="true"/>
  if (tone === 'bad') return <XCircle className="size-4 text-[var(--bad)] shrink-0" aria-hidden="true"/>
  if (tone === 'warn') return <AlertTriangle className="size-4 text-[var(--warn)] shrink-0" aria-hidden="true"/>
  return <CheckCircle2 className="size-4 text-muted-foreground shrink-0" aria-hidden="true"/>
}

export function App({controller: ctl}: {controller: CaseController}) {
  useSyncExternalStore(ctl.subscribe, ctl.getVersion)

  const [scope, setScope] = useState<ScopeFilter>('all')
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('default')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', ctl.theme === 'dark')
  }, [ctl.theme])

  const allRows: CaseRowSummary[] = useMemo(
    () => ctl.cases.map((_, idx) => ctl.caseSummary(idx)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctl, ctl.getVersion()]
  )

  const counts = useMemo(() => {
    const attention = allRows.filter((r) => !r.closed && (r.tone === 'bad' || r.tone === 'warn')).length
    const closed = allRows.filter((r) => r.closed).length
    return {all: allRows.length, attention, closed}
  }, [allRows])

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = allRows.filter((row) => {
      if (scope === 'attention' && (row.closed || row.tone === 'ok')) return false
      if (scope === 'closed' && !row.closed) return false
      if (!q) return true
      const haystack = [
        row.caseId,
        row.bookingNo,
        row.port,
        row.code,
        row.transfer ?? '',
        row.ship,
        row.box ?? '',
        row.statusText,
        row.flowStateText,
        row.latestSummary,
        ...row.bills.map((b) => b.billId),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })

    if (sortKey === 'default') return filtered
    const mult = sortDir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      if (sortKey === 'port') return a.port.localeCompare(b.port, 'zh-CN') * mult
      if (sortKey === 'vessel') return a.ship.localeCompare(b.ship) * mult
      if (sortKey === 'eta') {
        const at = a.latestReceipt?.receivedAt ?? ''
        const bt = b.latestReceipt?.receivedAt ?? ''
        return at.localeCompare(bt) * mult
      }
      const rank = (r: CaseRowSummary) => (r.closed ? 4 : r.tone === 'bad' ? 1 : r.tone === 'warn' ? 2 : 3)
      return (rank(a) - rank(b)) * mult || a.index - b.index
    })
  }, [allRows, scope, query, sortKey, sortDir])

  const isCustomClock = ctl.demoNow !== DEFAULT_DEMO_NOW

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      if (key === 'default') return
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  function cycleSortKey() {
    const order: SortKey[] = ['default', 'port', 'vessel', 'eta', 'status']
    const next = order[(order.indexOf(sortKey) + 1) % order.length]
    setSortKey(next)
    setSortDir('asc')
  }

  function handleResetDemo() {
    ctl.resetDemo()
    setScope('all')
    setQuery('')
    setSortKey('default')
    setSortDir('asc')
  }

  function handleClockChange(value: string) {
    if (!value) return
    try {
      ctl.setDemoNow(value)
    } catch {
      // Ignore incomplete intermediate typing in datetime-local input
    }
  }

  function downloadExport() {
    const data = ctl.exportPayload()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}))
    a.download = ctl.c.id + '-receipts.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* ── Quiet Top Header + Demo System Clock ──────────────────────── */}
      <header className="border-b border-border/80 bg-card">
        <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 md:px-8">
          {/* Left: Quiet Brand Identity + Plain Demo Label (No Pill) */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <rect x="2" y="2.5" width="16" height="3" rx="1" fill="var(--primary)"/>
                <rect x="2" y="8.5" width="11" height="3" rx="1" fill="var(--accent-gold)"/>
                <rect x="2" y="14.5" width="14" height="3" rx="1" fill="var(--foreground)"/>
              </svg>
              <span className="text-[17px] font-bold tracking-tight text-foreground whitespace-nowrap">
                PortCore
              </span>
            </div>
            <span className="text-border select-none" aria-hidden="true">|</span>
            <span id="demoDataBadge" className="text-[14px] text-muted-foreground whitespace-nowrap">
              模拟数据 / Demo
            </span>
          </div>

          {/* Right: Demo System Clock + Theme Toggle + Reset */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="demo-clock-control flex flex-wrap items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1">
              <label htmlFor="demoClockInput" className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground whitespace-nowrap">
                <Clock className="size-4 shrink-0" aria-hidden="true"/>
                <span>系统时间</span>
              </label>
              <input
                id="demoClockInput"
                type="datetime-local"
                value={isoLocal(ctl.demoNow)}
                onChange={(e) => handleClockChange(e.target.value)}
                aria-label="系统时间设置"
                className="type-mono bg-transparent text-[14px] text-foreground focus:outline-none min-w-0"
              />
              <span className="type-mono text-[14px] text-muted-foreground whitespace-nowrap">+08:00</span>
              {isCustomClock && (
                <button
                  type="button"
                  id="demoClockReset"
                  onClick={() => ctl.resetDemoNow()}
                  className="text-[14px] font-medium text-primary hover:underline whitespace-nowrap"
                >
                  恢复默认
                </button>
              )}
            </div>

            <Button
              type="button"
              id="themeToggle"
              variant="ghost"
              size="sm"
              aria-label={ctl.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              onClick={() => ctl.toggleTheme()}
              className="h-9 px-2.5 text-[14px] text-muted-foreground hover:text-foreground"
            >
              {ctl.theme === 'dark' ? <Sun className="size-4"/> : <Moon className="size-4"/>}
              <span className="hidden sm:inline">{ctl.theme === 'dark' ? '浅色' : '深色'}</span>
            </Button>

            <Button
              type="button"
              id="resetDemoBtn"
              variant="outline"
              size="sm"
              onClick={handleResetDemo}
              className="h-9 px-3 text-[14px] bg-card"
            >
              <RotateCcw className="size-4"/>
              <span>重置演示数据</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ── MSC-Style Centered Scope Tabs + Quiet Search Strip ────────── */}
      <section className="mx-auto w-full max-w-[1280px] px-4 pt-6 md:px-8" aria-label="案件筛选与查询">
        <div className="msc-search-card mx-auto max-w-[760px]">
          <div className="flex flex-wrap items-center justify-center gap-7 border-b border-border/70 px-4 pt-3.5">
            {(
              [
                ['all', '全部案件', counts.all],
                ['attention', '异常待办', counts.attention],
                ['closed', '已结案', counts.closed],
              ] as [ScopeFilter, string, number][]
            ).map(([val, label, count]) => {
              const active = scope === val
              return (
                <button
                  key={val}
                  type="button"
                  data-scope={val}
                  aria-pressed={active}
                  onClick={() => setScope(val)}
                  className={cn(
                    'msc-scope-tab inline-flex items-baseline gap-1.5 pb-3 text-[14px] font-semibold tracking-wide transition-colors',
                    active && 'active'
                  )}
                >
                  <span>{label}</span>
                  <span className="type-mono font-normal text-muted-foreground">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="px-4 py-3.5 md:px-7">
            <div className="msc-search-input-wrap">
              <Search className="size-4 text-muted-foreground shrink-0" aria-hidden="true"/>
              <input
                id="caseSearch"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜案件号、分提单（如 HBL-2436B）、港口、船名或箱号"
                aria-label="筛选案件列表"
                className="w-full min-w-0 bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="清空案件搜索"
                  onClick={() => setQuery('')}
                  className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground shrink-0"
                >
                  <X className="size-4"/>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Main MSC-Style Case Schedule Table ────────────────────────── */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-7 pb-12 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
          <h1 className="text-[22px] md:text-[24px] font-bold tracking-tight text-foreground">
            海运异常案件排期
          </h1>
          <div className="flex items-center gap-4 text-[14px] text-muted-foreground">
            <button
              type="button"
              id="scheduleSortBtn"
              onClick={cycleSortKey}
              className="inline-flex items-center gap-1.5 text-foreground hover:text-primary transition-colors"
            >
              <ArrowUpDown className="size-4 text-muted-foreground"/>
              <span className="font-medium">{sortLabels[sortKey]}</span>
            </button>
            <span className="type-mono">{visibleRows.length} 票</span>
          </div>
        </div>

        {/* Desktop Column Header Strip (MSC Schedule Rhythm — No Vertical Gridlines) */}
        <div
          className="hidden md:grid md:grid-cols-[minmax(195px,1.15fr)_minmax(210px,1.15fr)_minmax(180px,1fr)_minmax(200px,1.2fr)_minmax(150px,0.95fr)_74px] items-center gap-4 rounded-lg bg-[var(--header-strip)] px-5 py-3 text-[14px] font-semibold text-foreground"
          role="row"
        >
          <span>案件 / 提单</span>
          <button
            type="button"
            onClick={() => handleSort('port')}
            className="inline-flex items-center gap-1 text-left hover:text-primary"
          >
            <span>航线</span>
            <ChevronUp className={cn('size-4 text-muted-foreground transition-transform', sortKey === 'port' && sortDir === 'desc' && 'rotate-180')}/>
          </button>
          <button
            type="button"
            onClick={() => handleSort('vessel')}
            className="inline-flex items-center gap-1 text-left hover:text-primary"
          >
            <span>船名航次 / 箱号</span>
            <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', sortKey === 'vessel' && sortDir === 'asc' && 'rotate-180')}/>
          </button>
          <button
            type="button"
            onClick={() => handleSort('eta')}
            className="inline-flex items-center gap-1 text-left hover:text-primary"
          >
            <span>交付 / 最新动态</span>
            <ChevronUp className={cn('size-4 text-muted-foreground transition-transform', sortKey === 'eta' && sortDir === 'desc' && 'rotate-180')}/>
          </button>
          <button
            type="button"
            onClick={() => handleSort('status')}
            className="inline-flex items-center gap-1 text-left hover:text-primary"
          >
            <span>状态</span>
            <ChevronUp className={cn('size-4 text-muted-foreground transition-transform', sortKey === 'status' && sortDir === 'desc' && 'rotate-180')}/>
          </button>
          <span className="sr-only">展开</span>
        </div>

        {/* Case Rows Container (#list) */}
        <div id="list" className="divide-y divide-border border-b border-border" aria-label="案件列表">
          {visibleRows.length === 0 && (
            <div className="py-12 text-center space-y-2">
              <p className="text-[15px] text-muted-foreground">没有符合条件的案件。</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-[14px]"
                onClick={() => {
                  setScope('all')
                  setQuery('')
                }}
              >
                查看全部案件
              </Button>
            </div>
          )}

          {visibleRows.map((row) => {
            const isExpanded = ctl.expandedCaseId === row.caseId
            const statusTextClass = row.closed
              ? 'text-[var(--ok)]'
              : row.tone === 'bad'
                ? 'text-[var(--bad)]'
                : row.tone === 'warn'
                  ? 'text-[var(--warn)]'
                  : 'text-foreground'

            return (
              <div
                key={row.caseId}
                data-case-row={row.caseId}
                data-expanded={isExpanded ? 'true' : 'false'}
                className={cn('msc-case-row-wrap', isExpanded && 'is-expanded')}
              >
                <button
                  type="button"
                  data-case-toggle={row.caseId}
                  data-tone={row.tone}
                  aria-expanded={isExpanded}
                  aria-pressed={isExpanded}
                  onClick={() => ctl.toggleExpand(row.index)}
                  className={cn(
                    'msc-case-row w-full text-left px-4 py-4 md:px-5 md:py-5 transition-colors',
                    isExpanded && 'active'
                  )}
                >
                  {/* Desktop MSC Row Grid */}
                  <div className="hidden md:grid md:grid-cols-[minmax(195px,1.15fr)_minmax(210px,1.15fr)_minmax(180px,1fr)_minmax(200px,1.2fr)_minmax(150px,0.95fr)_74px] items-center gap-4">
                    {/* Col 1: Case / B/Ls / Booking */}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="type-mono text-[15px] font-bold text-foreground">
                          <Highlight text={row.caseId} query={query}/>
                        </span>
                        <span className="type-mono text-[14px] text-muted-foreground">
                          <Highlight text={row.bookingNo} query={query}/>
                        </span>
                      </div>
                      <div className="type-mono text-[14px] text-foreground/85 break-words">
                        <Highlight text={row.bills.map((b) => b.billId).join(' / ')} query={query}/>
                      </div>
                    </div>

                    {/* Col 2: OOCL-Style Route Line Diagram */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[15px] font-semibold text-foreground whitespace-nowrap">厦门</span>
                        <div className="route-line flex-1 min-w-[44px]" aria-hidden="true">
                          <span className="route-line-track"/>
                          {row.transfer && (
                            <span className="route-via-label">
                              <Highlight text={row.transfer} query={query}/>
                            </span>
                          )}
                          <ArrowRight className="size-3.5 text-muted-foreground shrink-0"/>
                        </div>
                        <span className="text-[15px] font-semibold text-foreground whitespace-nowrap">
                          <Highlight text={row.port} query={query}/>
                        </span>
                      </div>
                      <div className="flex items-center justify-between type-mono text-[14px] text-muted-foreground">
                        <span>CNXMN</span>
                        <span><Highlight text={row.code} query={query}/></span>
                      </div>
                    </div>

                    {/* Col 3: Vessel / Voyage & Container (No Colored Dot) */}
                    <div className="flex items-start gap-2 min-w-0">
                      <Ship className="size-4 text-muted-foreground mt-1 shrink-0" aria-hidden="true"/>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[15px] font-semibold text-foreground truncate">
                          <Highlight text={row.ship} query={query}/>
                        </div>
                        <div className="type-mono text-[14px] text-muted-foreground truncate">
                          <Highlight text={row.box ?? '待配箱'} query={query}/>
                        </div>
                      </div>
                    </div>

                    {/* Col 4: Delivery & Latest Update (Excel Field Logic) */}
                    <div className="space-y-0.5 min-w-0">
                      <div className="type-mono text-[15px] font-medium text-foreground">
                        {row.deliveryDate}
                      </div>
                      <div className="text-[14px] text-muted-foreground leading-snug line-clamp-2">
                        <span className="type-mono mr-1.5">{row.latestTimeLabel}</span>
                        <span>{row.latestSummary}</span>
                      </div>
                    </div>

                    {/* Col 5: Status Icon + Text (No Colored Dot) */}
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StatusGlyph tone={row.tone} closed={row.closed}/>
                        <span className={cn('text-[15px] font-semibold truncate', statusTextClass)}>
                          {row.statusText}
                        </span>
                      </div>
                      <div className="text-[14px] text-muted-foreground truncate">
                        {row.closed
                          ? '只读归档'
                          : `授权 ${row.fullAuthCount}/${row.affectedCount}`}
                      </div>
                    </div>

                    {/* Col 6: Expand / Collapse */}
                    <div className="flex justify-end">
                      <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary whitespace-nowrap">
                        <span>{isExpanded ? '收起' : '展开'}</span>
                        {isExpanded ? <ChevronUp className="size-4"/> : <ChevronDown className="size-4"/>}
                      </span>
                    </div>
                  </div>

                  {/* Mobile Compact 3-Block Card (UX-25) */}
                  <div className="md:hidden space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="type-mono text-[15px] font-bold text-foreground shrink-0">
                          <Highlight text={row.caseId} query={query}/>
                        </span>
                        <span className="text-[15px] font-semibold text-foreground truncate">
                          厦门 → {row.transfer ? `${row.transfer} → ` : ''}<Highlight text={row.port} query={query}/>
                        </span>
                      </div>
                      <span className={cn('inline-flex items-center gap-1 text-[14px] font-semibold shrink-0 whitespace-nowrap', statusTextClass)}>
                        <StatusGlyph tone={row.tone} closed={row.closed}/>
                        <span>{row.statusText}</span>
                      </span>
                    </div>

                    <div className="type-mono text-[14px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                      <span><Highlight text={row.ship} query={query}/></span>
                      <span><Highlight text={row.box ?? '待配箱'} query={query}/></span>
                      <span><Highlight text={row.bills.map((b) => b.billId).join(' / ')} query={query}/></span>
                      <span className="sr-only">{row.bookingNo}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[14px]">
                      <div className="text-muted-foreground truncate min-w-0">
                        <span className="type-mono mr-1.5">{row.latestTimeLabel}</span>
                        <span>{row.latestSummary}</span>
                        {!row.closed && <span className="ml-2 type-mono">授权 {row.fullAuthCount}/{row.affectedCount}</span>}
                      </div>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-primary shrink-0 whitespace-nowrap">
                        <span>{isExpanded ? '收起' : '展开'}</span>
                        {isExpanded ? <ChevronUp className="size-4"/> : <ChevronDown className="size-4"/>}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Unified Inline OOCL Expanded Panel */}
                {isExpanded && (
                  <ExpandedCasePanel controller={ctl} onExport={downloadExport}/>
                )}
              </div>
            )
          })}
        </div>

        {/* Quiet Single-Line Collapsible Footer (UX-36) */}
        <footer className="mt-8 text-[14px] text-muted-foreground">
          <details className="group">
            <summary className="inline-flex list-none items-center gap-2 cursor-pointer hover:text-foreground">
              <span>模拟演示数据，状态保存在浏览器本地。</span>
              <span className="font-medium text-primary group-open:hidden">说明 ▸</span>
              <span className="font-medium text-primary hidden group-open:inline">收起说明 ▾</span>
            </summary>
            <p className="mt-2 leading-6 text-muted-foreground">
              数据写入本地键 <code className="type-mono text-foreground/80">portcore.demo.state.v1</code>，点击右上角「重置演示数据」只清除该键并恢复初始状态与默认时间（2026-12-23 12:10 +08:00）。本页不连真实船司或生产账号，条件齐备也不会自动办理。
            </p>
          </details>
        </footer>
      </main>

      <FlowDialog controller={ctl}/>
    </div>
  )
}
