import {useEffect, useRef, useState, type KeyboardEvent} from 'react'
import {ChevronLeft, ChevronRight} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, time} from './controller.ts'
import type {SwimlaneModel, SwimlaneNode} from './swimlane-model.ts'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {cn} from '@/lib/utils'

interface SwimlaneChartProps {
  controller: CaseController
  model: SwimlaneModel
  selectedNodeId: string | null
  activeRuleId: string | null
  dockOpen: boolean
  onSelectNode: (nodeId: string | null, toggle?: boolean) => void
  onSelectRule: (ruleId: string, keepDock?: boolean) => void
  onToggleDock: (forceOpen?: boolean) => void
  onTriggerNodeAction: (node: SwimlaneNode) => void
}

/* Adaptive SVG Tokens (Salt-Mist Day & Deep-Harbor Dark via CSS Variables) */
const PALETTE = {
  rulerBg: 'var(--secondary)',
  lane0Bg: 'var(--background)',
  laneOddBg: 'var(--card)',
  laneEvenBg: 'var(--lane-even)',
  line: 'var(--border)',
  lineSoft: 'var(--lane-soft)',
  lineStrong: 'var(--line-strong)',
  ink: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  primary: 'var(--primary)',
  ai: 'var(--ai)',
  aiBg: 'var(--ai-bg)',
  aiBd: 'var(--ai-bd)',
  ok: 'var(--ok)',
  okBg: 'var(--ok-bg)',
  okBd: 'var(--ok-bd)',
  warn: 'var(--warn)',
  warnBg: 'var(--warn-bg)',
  warnBd: 'var(--warn-bd)',
  bad: 'var(--bad)',
  badBg: 'var(--bad-bg)',
  badBd: 'var(--bad-bd)',
  dot: 'var(--lane-dot)',
  white: 'var(--card)',
  onPrimary: 'var(--primary-foreground)',
  onSolid: '#FFFFFF',
}

function CircleReticle({cx, cy, r, accent}: {cx: number; cy: number; r: number; accent: string}) {
  const d = r + 6
  const k = 6
  return (
    <g aria-hidden="true">
      <circle cx={cx} cy={cy} r={r + 3.5} fill="none" stroke={accent} strokeWidth={1.6} opacity={0.35}/>
      <path
        d={`M ${cx - d} ${cy - d + k} L ${cx - d} ${cy - d} L ${cx - d + k} ${cy - d}
            M ${cx + d - k} ${cy - d} L ${cx + d} ${cy - d} L ${cx + d} ${cy - d + k}
            M ${cx - d} ${cy + d - k} L ${cx - d} ${cy + d} L ${cx - d + k} ${cy + d}
            M ${cx + d - k} ${cy + d} L ${cx + d} ${cy + d} L ${cx + d} ${cy + d - k}`}
        fill="none"
        stroke={PALETTE.primary}
        strokeWidth={2.1}
        strokeLinecap="square"
      />
    </g>
  )
}

function RectReticle({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
  const p = 5
  const k = 7.5
  const x1 = x - p
  const y1 = y - p
  const x2 = x + w + p
  const y2 = y + h + p
  return (
    <g aria-hidden="true">
      <rect
        x={x - 2}
        y={y - 2}
        width={w + 4}
        height={h + 4}
        rx={5}
        fill="none"
        stroke={PALETTE.primary}
        strokeWidth={1.4}
        strokeDasharray="3 2"
        opacity={0.55}
      />
      <path
        d={`M ${x1} ${y1 + k} L ${x1} ${y1} L ${x1 + k} ${y1}
            M ${x2 - k} ${y1} L ${x2} ${y1} L ${x2} ${y1 + k}
            M ${x1} ${y2 - k} L ${x1} ${y2} L ${x1 + k} ${y2}
            M ${x2 - k} ${y2} L ${x2} ${y2} L ${x2} ${y2 - k}`}
        fill="none"
        stroke={PALETTE.primary}
        strokeWidth={2.2}
        strokeLinecap="square"
      />
    </g>
  )
}

function LaneIcon({kind, x, y}: {kind: 'track' | 'ship' | 'port' | 'human'; x: number; y: number}) {
  if (kind === 'track') {
    return (
      <g transform={`translate(${x},${y})`} stroke={PALETTE.primary} strokeWidth={1.6} fill="none">
        <line x1={0} y1={7} x2={14} y2={7}/>
        <circle cx={3.5} cy={7} r={2.3} fill={PALETTE.primary}/>
        <circle cx={11} cy={7} r={2.3} fill={PALETTE.white}/>
      </g>
    )
  }
  if (kind === 'ship') {
    return (
      <g transform={`translate(${x},${y})`} stroke={PALETTE.muted} strokeWidth={1.5} fill="none">
        <path d="M1 10 L3.2 5 L10.8 5 L13 10 Z"/>
        <path d="M5 5 L5 2 L9 2 L9 5"/>
      </g>
    )
  }
  if (kind === 'port') {
    return (
      <g transform={`translate(${x},${y})`} stroke={PALETTE.muted} strokeWidth={1.5} fill="none">
        <rect x={1.5} y={4.5} width={11} height={7.5} rx={1}/>
        <line x1={5.2} y1={4.5} x2={5.2} y2={12}/>
        <line x1={8.8} y1={4.5} x2={8.8} y2={12}/>
      </g>
    )
  }
  return (
    <g transform={`translate(${x},${y})`} stroke={PALETTE.muted} strokeWidth={1.5} fill="none">
      <circle cx={7} cy={4.2} r={2.5}/>
      <path d="M2 12 C2.6 9, 11.4 9, 12 12"/>
    </g>
  )
}

export function SwimlaneChart({
  controller: ctl,
  model,
  selectedNodeId,
  activeRuleId,
  dockOpen,
  onSelectNode,
  onSelectRule,
  onToggleDock,
  onTriggerNodeAction,
}: SwimlaneChartProps) {
  const shellRef = useRef<HTMLDivElement | null>(null)
  const timelineRef = useRef<HTMLDivElement | null>(null)
  const lastAutoScrolledRef = useRef<string | null>(null)
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 900 : window.innerHeight,
  }))
  const [shellWidth, setShellWidth] = useState(1120)

  useEffect(() => {
    function measure() {
      setViewport({width: window.innerWidth, height: window.innerHeight})
      if (shellRef.current) {
        setShellWidth(shellRef.current.clientWidth)
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    if (shellRef.current) {
      setShellWidth(shellRef.current.clientWidth)
    }
  }, [model.caseId, model.columns.length])

  const isMobile = viewport.width <= 900
  const isCompactDesktop = !isMobile && (viewport.height <= 800 || viewport.width <= 1120)

  const labelW = isMobile ? 88 : isCompactDesktop ? 136 : 162
  const topM = isMobile ? 44 : isCompactDesktop ? 48 : 52
  const laneHeights = isMobile
    ? [88, 92, 82, 88]
    : isCompactDesktop
      ? [104, 104, 96, 100]
      : [118, 118, 108, 114]
  const laneTops = [topM]
  for (let i = 1; i < 4; i++) laneTops.push(laneTops[i - 1] + laneHeights[i - 1])
  const totalH = laneTops[3] + laneHeights[3]
  const laneY = (l: number) => laneTops[l] + laneHeights[l] / 2
  const yPhys = laneY(0)

  const colCount = Math.max(model.columns.length, 2)
  const availW = Math.max(shellWidth - labelW - 2, 0)
  const minSvgW = isMobile
    ? Math.max(colCount * 126, 760)
    : isCompactDesktop
      ? Math.max(colCount * 126, 860)
      : Math.max(colCount * 146, 1020)
  const svgW = isMobile ? minSvgW : Math.max(availW, minSvgW)
  const padL = isMobile ? 28 : isCompactDesktop ? 28 : 42
  const padR = isMobile ? 36 : isCompactDesktop ? 32 : 48
  const colStep = (svgW - padL - padR) / colCount
  const colX = (i: number) => padL + (i + 0.5) * colStep

  // Auto-frame mobile scroll on case switch so the key anomaly/gate is immediately visible
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    if (!isMobile) {
      shell.scrollLeft = 0
      return
    }
    if (lastAutoScrolledRef.current === model.caseId) return
    lastAutoScrolledRef.current = model.caseId
    const maxScroll = Math.max(shell.scrollWidth - shell.clientWidth, 0)
    if (model.hasMissedBreak) {
      shell.scrollLeft = maxScroll
    } else if (model.hasConflictFreeze && model.conflictNodes) {
      const targetX = colX(model.conflictNodes[0].colIdx) - colStep * 0.6
      shell.scrollLeft = Math.max(0, Math.min(Math.round(targetX), maxScroll))
    } else {
      shell.scrollLeft = Math.min(Math.round(colX(1) - colStep * 0.55), maxScroll)
    }
  }, [isMobile, model.caseId, model.hasConflictFreeze, model.hasMissedBreak, colCount, svgW])

  const activeRule = model.rules.find((r) => r.id === activeRuleId) ?? null
  const spotlightSet = new Set(activeRule ? activeRule.nodes : [])
  const selectedNode = selectedNodeId ? model.catalog[selectedNodeId] ?? null : null

  function nodeOpacity(nodeId: string, keepBright = false): number {
    if (selectedNodeId && selectedNodeId !== nodeId) {
      const selRules = model.catalog[selectedNodeId]?.rules ?? []
      const myRules = model.catalog[nodeId]?.rules ?? []
      if (selRules.some((r) => myRules.includes(r))) return 0.92
      return keepBright ? 0.72 : 0.54
    }
    if (spotlightSet.size > 0 && !spotlightSet.has(nodeId)) {
      return keepBright ? 0.84 : 0.44
    }
    return 1
  }

  function handleNodeKeyDown(e: KeyboardEvent<SVGGElement>, nodeId: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelectNode(nodeId, true)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onSelectNode(null)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const idx = model.order.indexOf(nodeId)
      if (idx < 0 || model.order.length === 0) return
      const dir = e.key === 'ArrowRight' ? 1 : -1
      const nextId = model.order[(idx + dir + model.order.length) % model.order.length]
      onSelectNode(nextId, false)
      requestAnimationFrame(() => {
        const el = timelineRef.current?.querySelector<SVGGElement>(`.sw-node[data-node="${nextId}"]`)
        el?.focus({preventScroll: true})
      })
    }
  }

  const lanes: {name: string; icon: 'track' | 'ship' | 'port' | 'human'}[] = isMobile
    ? [
        {name: '物理轨', icon: 'track'},
        {name: '船公司', icon: 'ship'},
        {name: '码头堆场', icon: 'port'},
        {name: '车队人工', icon: 'human'},
      ]
    : [
        {name: '物理确认轨', icon: 'track'},
        {name: '船公司', icon: 'ship'},
        {name: '码头 / 堆场', icon: 'port'},
        {name: '车队 / 人工', icon: 'human'},
      ]

  const xGate = colX(model.gateColIdx)
  const yGate = laneY(3)
  const gateNode = model.humanGateNode
  const gateW = isMobile ? 118 : isCompactDesktop ? 114 : 128
  const gateH = 46
  const gateCx = Math.min(Math.max(xGate, gateW / 2 + 8), svgW - gateW / 2 - 8)

  // Compute selected tether X coordinate
  let selectedTetherX: number | null = null
  if (selectedNode) {
    if (selectedNode.nodeId === 'human-gate') {
      selectedTetherX = gateCx
    } else if (selectedNode.category === 'plan' && selectedNode.winEndColIdx !== undefined) {
      selectedTetherX = (colX(selectedNode.colIdx) + colX(selectedNode.winEndColIdx)) / 2
    } else {
      selectedTetherX = colX(selectedNode.colIdx)
    }
  }

  const hasLate = model.nodes.some((n) => n.eventType === 'late')
  const hasDup = model.nodes.some((n) => n.eventType === 'dup')
  const currentReceipt = ctl.c.events[ctl.pos]

  // Physical track continuous line span
  const firstPhysX = model.physicalNodes.length > 0 ? colX(model.physicalNodes[0].colIdx) : null
  const lastPhys = model.physicalNodes[model.physicalNodes.length - 1] ?? null
  const lastPhysX = lastPhys ? colX(lastPhys.colIdx) : null

  const conflictPair = model.conflictNodes
  const freezeGateLineX =
    model.hasConflictFreeze && model.gateColIdx > 0
      ? Math.min((colX(model.gateColIdx - 1) + xGate) / 2 - 4, gateCx - gateW / 2 - 8)
      : null

  return (
    <section id="swimlane" className="swimlane-frame" aria-label="多方时序泳道主图">
      {/* Compact Header + Visual Legend (Embedded seamlessly in floating hero sheet) */}
      <div className="swimlane-head">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[15px] font-semibold tracking-tight text-foreground whitespace-nowrap">多方时序泳道</span>
          <span className="text-[14px] text-muted-foreground hidden sm:inline">
            点击任意节点核对事实与原文
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <circle cx="7" cy="7" r="6" fill={PALETTE.okBg}/>
              <circle cx="7" cy="7" r="3.6" fill={PALETTE.ok}/>
            </svg>
            证实实绩
          </span>
          {(model.hasConflictFreeze || model.hasArchivedConflict) && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <polygon points="7,1 13,7 7,13 1,7" fill={PALETTE.bad}/>
              </svg>
              同号对撞
            </span>
          )}
          {model.replyNodes.length > 0 && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="2" y="2" width="10" height="10" rx="2" fill={PALETTE.okBg} stroke={PALETTE.ok} strokeWidth="1.6"/>
              </svg>
              书面核实
            </span>
          )}
          {hasLate && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
                <path d="M16 7 L4 7 M7.5 3.5 L3.8 7 L7.5 10.5" fill="none" stroke={PALETTE.ai} strokeWidth="1.6" strokeDasharray="2.2 1.5"/>
              </svg>
              迟到归位
            </span>
          )}
          {hasDup && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5" fill="none" stroke={PALETTE.ai} strokeWidth="1.5"/>
                <circle cx="7" cy="7" r="2" fill="none" stroke={PALETTE.ai} strokeWidth="1.2"/>
              </svg>
              重复合并
            </span>
          )}
          {model.planNode && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
                <rect x="1.5" y="2" width="15" height="10" rx="2" fill={PALETTE.warnBg} stroke={PALETTE.warn} strokeDasharray="2.5 1.5"/>
              </svg>
              计划窗
            </span>
          )}
          {(model.hasMissedBreak || model.hasReassessedMiss) && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="2" y="2" width="10" height="10" rx="2" fill={PALETTE.warn}/>
              </svg>
              失约断点
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <rect
                x="1.5"
                y="2"
                width="11"
                height="10"
                rx="2"
                fill={model.hasConflictFreeze ? PALETTE.badBg : PALETTE.white}
                stroke={model.hasConflictFreeze ? PALETTE.bad : PALETTE.primary}
                strokeDasharray="2.5 1.5"
              />
            </svg>
            人工关口
          </span>
        </div>
      </div>

      {/* Main Interactive Swimlane Canvas (Sticky Lane Axis + Scrollable Timeline SVG) */}
      <div ref={shellRef} className="swimlane-shell">
        <div className="lane-axis-sticky" aria-hidden="true">
          <svg width={labelW} height={totalH} viewBox={`0 0 ${labelW} ${totalH}`}>
            <rect x={0} y={0} width={labelW} height={topM} fill={PALETTE.rulerBg}/>
            <line x1={0} y1={topM} x2={labelW} y2={topM} stroke={PALETTE.line} strokeWidth={1}/>
            <text
              x={isMobile ? 10 : 18}
              y={28}
              fontSize={14}
              fontWeight={600}
              fill={PALETTE.muted}
            >
              泳道
            </text>
            {lanes.map((ln, idx) => {
              const y0 = laneTops[idx]
              const h = laneHeights[idx]
              const bg = idx === 0 ? PALETTE.lane0Bg : idx % 2 === 1 ? PALETTE.laneOddBg : PALETTE.laneEvenBg
              const cy = y0 + h / 2
              return (
                <g key={ln.name}>
                  <rect x={0} y={y0} width={labelW} height={h} fill={bg}/>
                  {idx === 0 ? (
                    <>
                      <rect x={0} y={y0} width={3.5} height={h} fill={PALETTE.primary}/>
                      <line x1={0} y1={y0 + h} x2={labelW} y2={y0 + h} stroke={PALETTE.lineStrong} strokeWidth={1.3}/>
                    </>
                  ) : (
                    <line x1={0} y1={y0} x2={labelW} y2={y0} stroke={PALETTE.line} strokeWidth={1}/>
                  )}
                  {!isMobile && <LaneIcon kind={ln.icon} x={isCompactDesktop ? 12 : 16} y={cy - 7}/>}
                  <text
                    x={isMobile ? 10 : isCompactDesktop ? 32 : 38}
                    y={cy + 5}
                    fontSize={14}
                    fontWeight={idx === 0 ? 700 : 600}
                    fill={idx === 0 ? PALETTE.ink : PALETTE.muted}
                  >
                    {ln.name}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <div ref={timelineRef} id="swimlaneCanvas" className="lane-timeline-area">
          <svg
            width={svgW}
            height={totalH}
            viewBox={`0 0 ${svgW} ${totalH}`}
            role="group"
            aria-label="多方时序泳道交互画布"
          >
            <defs>
              <pattern id="r6ChartDots" width="18" height="18" patternUnits="userSpaceOnUse">
                <circle cx="9" cy="9" r="0.75" fill={PALETTE.dot}/>
              </pattern>
              <pattern id="r6FreezeHatch" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="10" stroke={PALETTE.bad} strokeWidth="1.35" opacity="0.14"/>
              </pattern>
              <pattern id="r6PlanHatch" width="9" height="9" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="9" stroke={PALETTE.warn} strokeWidth="1.25" opacity="0.22"/>
              </pattern>
              <filter id="r6SoftLift" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="1.5" stdDeviation="1.8" floodColor="#141A21" floodOpacity="0.1"/>
              </filter>
              <marker id="r6ArrowLeft" viewBox="0 0 10 10" refX="2.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M 9 1.5 L 2 5 L 9 8.5 z" fill={PALETTE.ai}/>
              </marker>
            </defs>

            {/* Ruler Header + Lane Bands + Precision Dot Grid */}
            <rect x={0} y={0} width={svgW} height={topM} fill={PALETTE.rulerBg}/>
            {lanes.map((_, idx) => {
              const y0 = laneTops[idx]
              const h = laneHeights[idx]
              const bg = idx === 0 ? PALETTE.lane0Bg : idx % 2 === 1 ? PALETTE.laneOddBg : PALETTE.laneEvenBg
              return (
                <g key={idx}>
                  <rect x={0} y={y0} width={svgW} height={h} fill={bg}/>
                  {idx > 0 ? (
                    <>
                      <rect x={0} y={y0} width={svgW} height={h} fill="url(#r6ChartDots)" opacity={0.6}/>
                      <line x1={0} y1={laneY(idx)} x2={svgW} y2={laneY(idx)} stroke={PALETTE.lineSoft} strokeWidth={1}/>
                      <line x1={0} y1={y0} x2={svgW} y2={y0} stroke={PALETTE.line} strokeWidth={1}/>
                    </>
                  ) : (
                    <>
                      <line x1={0} y1={yPhys} x2={svgW} y2={yPhys} stroke={PALETTE.line} strokeWidth={2.2}/>
                      <line x1={0} y1={y0 + h} x2={svgW} y2={y0 + h} stroke={PALETTE.lineStrong} strokeWidth={1.3}/>
                    </>
                  )}
                </g>
              )
            })}
            <line x1={0} y1={topM} x2={svgW} y2={topM} stroke={PALETTE.line} strokeWidth={1}/>

            {/* Calm verified first-leg green wash when a time break separates first leg from transfer */}
            {model.breakColIdx !== null && (
              <rect
                x={0}
                y={topM + 1}
                width={Math.max(colX(model.breakColIdx) - 10, 0)}
                height={totalH - topM - 2}
                fill={PALETTE.okBg}
                opacity={0.45}
              />
            )}

            {/* Ruler Ticks & Vertical Column Guides */}
            {model.columns.map((col, i) => {
              const x = colX(i)
              const nextCol = model.columns[i + 1]
              if (col.kind === 'break') {
                const zig = (offset: number) => {
                  let d = `M ${x + offset} ${topM}`
                  for (let y = topM; y < totalH; y += 26) {
                    d += ` L ${x + offset - 4} ${y + 6.5} L ${x + offset + 4} ${y + 19.5} L ${x + offset} ${Math.min(y + 26, totalH)}`
                  }
                  return d
                }
                return (
                  <g key={col.key}>
                    <rect x={x - 8} y={topM} width={16} height={totalH - topM} fill={PALETTE.white}/>
                    <path d={zig(-3.2)} fill="none" stroke={PALETTE.lineStrong} strokeWidth={1.4}/>
                    <path d={zig(3.2)} fill="none" stroke={PALETTE.lineStrong} strokeWidth={1.4}/>
                    <rect x={x - 38} y={10} width={76} height={24} rx={4} fill={PALETTE.white} stroke={PALETTE.line}/>
                    <text x={x} y={26.5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={600} fill={PALETTE.muted}>
                      {col.label}
                    </text>
                  </g>
                )
              }

              const hdrColor =
                col.tone === 'warn'
                  ? PALETTE.warn
                  : col.tone === 'gate'
                    ? PALETTE.primary
                    : PALETTE.muted

              return (
                <g key={col.key}>
                  {i < colCount - 1 && nextCol && nextCol.kind !== 'break' && (
                    <>
                      {[1, 2, 3].map((sub) => {
                        const tx = x + (colStep * sub) / 4
                        return (
                          <line
                            key={sub}
                            x1={tx}
                            y1={topM - (sub === 2 ? 6.5 : 3.5)}
                            x2={tx}
                            y2={topM}
                            stroke={PALETTE.lineStrong}
                            strokeWidth={1}
                          />
                        )
                      })}
                    </>
                  )}
                  <line x1={x} y1={topM - 8} x2={x} y2={topM} stroke={PALETTE.muted} strokeWidth={1.2} opacity={0.65}/>
                  <line x1={x} y1={topM} x2={x} y2={totalH} stroke={PALETTE.lineSoft} strokeWidth={1}/>
                  <text
                    x={x}
                    y={27}
                    textAnchor="middle"
                    fontFamily={col.kind === 'gate' ? undefined : 'monospace'}
                    fontSize={14}
                    fontWeight={col.tone ? 700 : 500}
                    fill={hdrColor}
                  >
                    {col.label}
                  </text>
                </g>
              )
            })}

            {/* Projection Stems from Confirmed Receipts to Physical Track */}
            {model.nodes
              .filter((n) => n.category === 'event' && n.eventType === 'normal')
              .map((n) => {
                const cx = colX(n.colIdx)
                const cy = laneY(n.lane)
                return (
                  <line
                    key={`stem-${n.nodeId}`}
                    x1={cx}
                    y1={yPhys + 9}
                    x2={cx}
                    y2={cy - 12}
                    stroke={PALETTE.lineStrong}
                    strokeWidth={1.2}
                    strokeDasharray="2.5 2.5"
                  />
                )
              })}

            {/* Physical Confirmed Rail (Lane 0) */}
            {firstPhysX !== null && lastPhysX !== null && (
              <>
                <line
                  x1={firstPhysX}
                  y1={yPhys}
                  x2={lastPhysX}
                  y2={yPhys}
                  stroke={PALETTE.okBg}
                  strokeWidth={9}
                  strokeLinecap="round"
                />
                <line
                  x1={firstPhysX}
                  y1={yPhys}
                  x2={lastPhysX}
                  y2={yPhys}
                  stroke={PALETTE.ok}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Continuing dashed line to plan window or destination / human gate */}
            {lastPhysX !== null && !model.hasConflictFreeze && !model.hasArchivedConflict && (
              <line
                x1={lastPhysX + 8}
                y1={yPhys}
                x2={
                  model.hasMissedBreak && model.planNode?.winEndColIdx !== undefined
                    ? colX(model.planNode.winEndColIdx)
                    : model.hasMissedBreak && model.missedColIdx !== null
                      ? colX(model.missedColIdx) - colStep * 0.44
                      : gateCx - 8
                }
                y2={yPhys}
                stroke={PALETTE.lineStrong}
                strokeWidth={1.8}
                strokeDasharray="5 4"
              />
            )}

            {/* Physical Track Confirmed Milestone Anchors */}
            {model.physicalNodes.map((pm) => {
              const cx = colX(pm.colIdx)
              return (
                <g key={`phys-${pm.receiptIndex}`}>
                  {pm.isHead ? (
                    <>
                      <circle cx={cx} cy={yPhys} r={11.5} fill={PALETTE.okBg}/>
                      <circle cx={cx} cy={yPhys} r={7} fill={PALETTE.white} stroke={PALETTE.ok} strokeWidth={2.6}/>
                      <circle cx={cx} cy={yPhys} r={2.8} fill={PALETTE.ok}/>
                    </>
                  ) : (
                    <>
                      <circle cx={cx} cy={yPhys} r={6.5} fill={PALETTE.okBg}/>
                      <circle cx={cx} cy={yPhys} r={4.2} fill={PALETTE.ok}/>
                    </>
                  )}
                  <text
                    x={cx}
                    y={yPhys - 17}
                    textAnchor="middle"
                    fontSize={14}
                    fontWeight={pm.isHead ? 700 : 600}
                    fill={pm.isHead ? PALETTE.ok : PALETTE.ink}
                  >
                    {pm.label}
                  </text>
                </g>
              )
            })}

            {/* Calm destination anchor on Lane 0 when in stage 05 without conflict/miss */}
            {!model.hasConflictFreeze && !model.hasArchivedConflict && !model.hasMissedBreak && !model.hasReassessedMiss && ctl.flowView().inFive && (
              <g>
                <circle
                  cx={gateCx}
                  cy={yPhys}
                  r={5.5}
                  fill={PALETTE.white}
                  stroke={PALETTE.lineStrong}
                  strokeWidth={1.8}
                  strokeDasharray="2.5 1.5"
                />
                <text x={gateCx} y={yPhys - 16} textAnchor="middle" fontSize={14} fill={PALETTE.muted}>
                  {ctl.flowView().proposal?.deliveryDate
                    ? `${ctl.flowView().proposal.deliveryDate!.slice(5).replace('-', '/')} ${ctl.c.port}`
                    : ctl.c.port}
                </text>
              </g>
            )}

            {/* ── CONFLICT GEOMETRY (Active Freeze) ─────────────────────── */}
            {model.hasConflictFreeze && conflictPair && freezeGateLineX !== null && (() => {
              const [cA, cB] = conflictPair
              const xA = colX(cA.colIdx)
              const xB = colX(cB.colIdx)
              const xMid = (xA + xB) / 2
              const yCar = laneY(cA.lane)
              const anNode = model.catalog['anomaly-conflict']
              const anSel = selectedNodeId === 'anomaly-conflict'
              const anSpot = spotlightSet.has('anomaly-conflict')
              const cBandL = xA - colStep * 0.42
              const cBandW = xB - xA + colStep * 0.84
              const freezeW = Math.max(svgW - freezeGateLineX - 4, 80)

              return (
                <g>
                  {/* Crimson tint behind collision window */}
                  <rect x={cBandL} y={topM + 1} width={cBandW} height={totalH - topM - 2} fill={PALETTE.badBg} opacity={0.55}/>

                  {/* Projection rays from A & B up to Anomaly Point */}
                  <line x1={xA} y1={yCar - 14} x2={xMid - 6} y2={yPhys + 12} stroke={PALETTE.bad} strokeWidth={1.4} strokeDasharray="3 2" opacity={0.65}/>
                  <line x1={xB} y1={yCar - 14} x2={xMid + 6} y2={yPhys + 12} stroke={PALETTE.bad} strokeWidth={1.4} strokeDasharray="3 2" opacity={0.65}/>

                  {/* Collision arc */}
                  <path
                    d={`M ${xA} ${yCar - 15} C ${xMid} ${yCar - 42}, ${xMid} ${yCar - 42}, ${xB} ${yCar - 15}`}
                    fill="none"
                    stroke={PALETTE.bad}
                    strokeWidth={1.9}
                    strokeDasharray="4 2"
                  />
                  <rect x={xMid - 55} y={yCar - 44} width={110} height={24} rx={4} fill={PALETTE.white} stroke={PALETTE.bad} strokeWidth={1.2}/>
                  <text x={xMid} y={yCar - 27} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.bad}>
                    ✕ 同号对撞
                  </text>

                  {/* Interrupted dashed physical track to anomaly node */}
                  {lastPhysX !== null && (
                    <line x1={lastPhysX + 6} y1={yPhys} x2={xMid - 14} y2={yPhys} stroke={PALETTE.bad} strokeWidth={2.2} strokeDasharray="4 3"/>
                  )}

                  {/* Selectable Anomaly Node: anomaly-conflict */}
                  {anNode && (
                    <g
                      className="sw-node"
                      data-node="anomaly-conflict"
                      role="button"
                      tabIndex={0}
                      aria-pressed={anSel}
                      aria-label={`异常冲突点：${anNode.title}`}
                      opacity={nodeOpacity('anomaly-conflict', true)}
                      onClick={() => onSelectNode('anomaly-conflict', true)}
                      onKeyDown={(e) => handleNodeKeyDown(e, 'anomaly-conflict')}
                    >
                      <circle cx={xMid} cy={yPhys} r={24} fill="transparent"/>
                      <circle className="hover-halo" cx={xMid} cy={yPhys} r={19} fill={PALETTE.bad} opacity={0.12}/>
                      <circle className="kb-ring" cx={xMid} cy={yPhys} r={20} fill="none" stroke={PALETTE.primary} strokeWidth={2}/>
                      {anSel && <CircleReticle cx={xMid} cy={yPhys} r={13} accent={PALETTE.bad}/>}
                      {!anSel && anSpot && (
                        <circle cx={xMid} cy={yPhys} r={17} fill="none" stroke={PALETTE.bad} strokeWidth={1.5} strokeDasharray="3 2"/>
                      )}
                      <polygon
                        points={`${xMid},${yPhys - 12} ${xMid + 12},${yPhys} ${xMid},${yPhys + 12} ${xMid - 12},${yPhys}`}
                        fill={PALETTE.bad}
                        filter="url(#r6SoftLift)"
                      />
                      <text x={xMid} y={yPhys + 5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={800} fill={PALETTE.white}>
                        ✕
                      </text>
                      {anSel ? (
                        <>
                          <rect x={xMid - 46} y={yPhys - 37} width={92} height={23} rx={4} fill={PALETTE.primary}/>
                          <text x={xMid} y={yPhys - 21} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.white}>
                            箱况冲突
                          </text>
                        </>
                      ) : (
                        <text x={xMid} y={yPhys - 18} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.bad}>
                          箱况冲突
                        </text>
                      )}
                    </g>
                  )}

                  {/* Replies feeding toward freeze barrier */}
                  {model.replyNodes.map((rn) => (
                    <line
                      key={`rf-${rn.nodeId}`}
                      x1={colX(rn.colIdx) + 12}
                      y1={laneY(rn.lane)}
                      x2={freezeGateLineX - 6}
                      y2={laneY(rn.lane)}
                      stroke={PALETTE.ok}
                      strokeWidth={1.4}
                      strokeDasharray="3 2"
                      opacity={0.62}
                    />
                  ))}
                  {model.replyNodes.length >= 2 && (
                    <g>
                      {(() => {
                        const rxMid = (colX(model.replyNodes[0].colIdx) + colX(model.replyNodes[1].colIdx)) / 2
                        return (
                          <>
                            <rect x={rxMid - 64} y={yPhys - 13} width={128} height={26} rx={4} fill={PALETTE.okBg} stroke={PALETTE.okBd}/>
                            <text x={rxMid} y={yPhys + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={PALETTE.ok}>
                              {model.replyNodes.length} 条核实已到 →
                            </text>
                          </>
                        )
                      })()}
                    </g>
                  )}

                  {/* Freeze Barrier Wall on Right Column */}
                  <rect
                    x={freezeGateLineX}
                    y={topM + 1}
                    width={freezeW}
                    height={totalH - topM - 2}
                    fill="url(#r6FreezeHatch)"
                    stroke={PALETTE.bad}
                    strokeWidth={1}
                    strokeDasharray="4 3"
                  />
                  <line x1={freezeGateLineX} y1={topM} x2={freezeGateLineX} y2={totalH} stroke={PALETTE.bad} strokeWidth={2.6}/>
                  <rect x={gateCx - 52} y={yPhys - 14} width={104} height={28} rx={4} fill={PALETTE.bad}/>
                  <text x={gateCx} y={yPhys + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.white}>
                    ■ 执行冻结
                  </text>
                </g>
              )
            })()}

            {/* ── ARCHIVED CONFLICT (After Manual Confirmation 04+) ─────── */}
            {model.hasArchivedConflict && conflictPair && (() => {
              const [cA, cB] = conflictPair
              const xA = colX(cA.colIdx)
              const xB = colX(cB.colIdx)
              const xMid = (xA + xB) / 2
              const yCar = laneY(cA.lane)
              return (
                <g>
                  <path
                    d={`M ${xA} ${yCar - 14} C ${xMid} ${yCar - 34}, ${xMid} ${yCar - 34}, ${xB} ${yCar - 14}`}
                    fill="none"
                    stroke={PALETTE.lineStrong}
                    strokeWidth={1.4}
                    strokeDasharray="3 2"
                  />
                  <text x={xMid} y={yCar - 27} textAnchor="middle" fontSize={14} fill={PALETTE.muted}>
                    冲突已留档
                  </text>
                  {lastPhysX !== null && (
                    <>
                      <line x1={lastPhysX} y1={yPhys} x2={gateCx} y2={yPhys} stroke={PALETTE.okBg} strokeWidth={9} strokeLinecap="round"/>
                      <line x1={lastPhysX} y1={yPhys} x2={gateCx} y2={yPhys} stroke={PALETTE.ok} strokeWidth={3.2} strokeLinecap="round"/>
                    </>
                  )}
                  <circle cx={gateCx} cy={yPhys} r={9} fill={PALETTE.ok}/>
                  <text x={gateCx} y={yPhys + 5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={700} fill={PALETTE.white}>
                    ✓
                  </text>
                  <text x={gateCx} y={yPhys - 17} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.ok}>
                    {ctl.flowView().p.closed ? '已结案' : `已签认 ${ctl.flowView().p.stage}`}
                  </text>
                </g>
              )
            })()}

            {/* ── LATE BACKFILL & DUPLICATE MERGE ARCS (Sonar Teal AI/Rule Assist) ── */}
            {model.nodes
              .filter((n) => n.eventType === 'late' && n.backfillColIdx !== undefined && n.backfillLane !== undefined)
              .map((n) => {
                const xLate = colX(n.colIdx)
                const yLate = laneY(n.lane)
                const xTarget = colX(n.backfillColIdx!)
                const yTarget = laneY(n.backfillLane!)
                const midY = laneTops[3] + 12
                const lblX = (xLate + xTarget) / 2
                const lblY = midY + 6
                return (
                  <g key={`bf-${n.nodeId}`}>
                    <path
                      d={`M ${xLate - 6} ${yLate + 10} C ${xLate - colStep * 0.35} ${midY + 8}, ${xTarget + colStep * 0.85} ${midY + 6}, ${xTarget + 14} ${yTarget - 1}`}
                      fill="none"
                      stroke={PALETTE.ai}
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                      markerEnd="url(#r6ArrowLeft)"
                    />
                    <rect x={lblX - 88} y={lblY - 13} width={176} height={24} rx={4} fill={PALETTE.aiBg} stroke={PALETTE.aiBd}/>
                    <text x={lblX} y={lblY + 4} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={600} fill={PALETTE.ai}>
                      ◄ 按发生时 {n.backfillTime} 归位
                    </text>
                  </g>
                )
              })}

            {model.nodes
              .filter((n) => n.eventType === 'dup' && n.dupOfColIdx !== undefined)
              .map((n) => {
                const xDup = colX(n.colIdx)
                const xOrig = colX(n.dupOfColIdx!)
                const yLane = laneY(n.lane)
                const midX = (xDup + xOrig) / 2
                return (
                  <g key={`dup-${n.nodeId}`}>
                    <path
                      d={`M ${xDup - 10} ${yLane - 8} Q ${midX} ${yLane - 38} ${xOrig + 11} ${yLane - 8}`}
                      fill="none"
                      stroke={PALETTE.ai}
                      strokeWidth={1.4}
                      strokeDasharray="3 2"
                    />
                    <rect x={midX - 66} y={yLane - 41} width={132} height={23} rx={4} fill={PALETTE.aiBg} stroke={PALETTE.aiBd}/>
                    <text x={midX} y={yLane - 25} textAnchor="middle" fontSize={14} fontWeight={600} fill={PALETTE.ai}>
                      ◎ 同内容去重
                    </text>
                  </g>
                )
              })}

            {/* ── PLAN WINDOW NODE (Hatched Selectable Span) ──────────────── */}
            {model.planNode && model.planNode.winEndColIdx !== undefined && (() => {
              const pn = model.planNode
              const xStart = colX(pn.colIdx)
              const xEnd = colX(pn.winEndColIdx!)
              const yLane = laneY(pn.lane)
              const wL = xStart - 26
              const wR = xEnd + 26
              const wW = Math.max(wR - wL, 148)
              const wH = 44
              const wY = yLane - wH / 2
              const pSel = selectedNodeId === pn.nodeId
              const pSpot = spotlightSet.has(pn.nodeId)
              const dueLabel = pn.receipt?.payload?.dueAt
                ? `${time(pn.receipt.receivedAt)} → ${time(pn.receipt.payload.dueAt)}`
                : '计划窗口'

              return (
                <g
                  className="sw-node"
                  data-node={pn.nodeId}
                  role="button"
                  tabIndex={0}
                  aria-pressed={pSel}
                  aria-label={`计划接驳窗：${pn.occurred}，仅计划非实际`}
                  opacity={nodeOpacity(pn.nodeId, true)}
                  onClick={() => onSelectNode(pn.nodeId, true)}
                  onKeyDown={(e) => handleNodeKeyDown(e, pn.nodeId)}
                >
                  <rect x={wL - 6} y={wY - 6} width={wW + 12} height={wH + 12} fill="transparent"/>
                  <rect className="hover-halo" x={wL - 4} y={wY - 4} width={wW + 8} height={wH + 8} rx={6} fill={PALETTE.warn} opacity={0.12}/>
                  <rect className="kb-ring" x={wL - 4} y={wY - 4} width={wW + 8} height={wH + 8} rx={5} fill="none" stroke={PALETTE.primary} strokeWidth={2}/>
                  {pSel && <RectReticle x={wL} y={wY} w={wW} h={wH}/>}
                  {!pSel && pSpot && (
                    <rect x={wL - 3} y={wY - 3} width={wW + 6} height={wH + 6} rx={5} fill="none" stroke={PALETTE.warn} strokeWidth={1.6} strokeDasharray="3 2"/>
                  )}
                  <rect x={wL} y={wY} width={wW} height={wH} rx={4} fill={PALETTE.white}/>
                  <rect
                    x={wL}
                    y={wY}
                    width={wW}
                    height={wH}
                    rx={4}
                    fill="url(#r6PlanHatch)"
                    stroke={pSel ? PALETTE.primary : PALETTE.warn}
                    strokeWidth={1.6}
                    strokeDasharray="5 3"
                  />
                  <circle cx={wL + 10} cy={yLane} r={4.5} fill={PALETTE.white} stroke={PALETTE.warn} strokeWidth={1.8}/>
                  <line x1={wR - 10} y1={wY + 6} x2={wR - 10} y2={wY + wH - 6} stroke={PALETTE.warn} strokeWidth={2}/>
                  <rect
                    x={(wL + wR) / 2 - 59}
                    y={yLane - 12}
                    width={118}
                    height={24}
                    rx={4}
                    fill={pSel ? PALETTE.primary : PALETTE.warnBg}
                    stroke={pSel ? PALETTE.primary : PALETTE.warnBd}
                  />
                  <text
                    x={(wL + wR) / 2}
                    y={yLane + 5}
                    textAnchor="middle"
                    fontSize={14}
                    fontWeight={700}
                    fill={pSel ? PALETTE.white : PALETTE.warn}
                  >
                    计划窗 · 非实绩
                  </text>
                  <text
                    x={(wL + wR) / 2}
                    y={wY - 7}
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize={14}
                    fontWeight={600}
                    fill={PALETTE.warn}
                  >
                    {dueLabel}
                  </text>
                </g>
              )
            })()}

            {/* ── MISSED CONNECTION BREAK-WALL & ANOMALY NODE ────────────── */}
            {model.hasMissedBreak && model.missedColIdx !== null && (() => {
              const xMiss = colX(model.missedColIdx)
              const wallX = xMiss - colStep * 0.44
              const planEndX = model.planNode?.winEndColIdx !== undefined ? colX(model.planNode.winEndColIdx) : (lastPhysX ?? wallX - 40)
              const yCar = laneY(1)
              const anSel = selectedNodeId === 'anomaly-missed'
              const anSpot = spotlightSet.has('anomaly-missed')
              const bW = Math.min(Math.max(colStep * 0.9, 102), 120)
              const bH = 30
              const bX = Math.min(wallX + 6, svgW - bW - 6)
              const bCx = bX + bW / 2

              return (
                <g>
                  <line x1={planEndX} y1={yPhys} x2={wallX} y2={yPhys} stroke={PALETTE.warn} strokeWidth={2.2} strokeDasharray="4 3"/>
                  <line x1={wallX} y1={topM + 6} x2={wallX} y2={laneTops[2] - 4} stroke={PALETTE.warn} strokeWidth={3.2} strokeLinecap="round"/>
                  <line x1={xMiss} y1={yCar - 13} x2={xMiss} y2={yPhys + 15} stroke={PALETTE.warn} strokeWidth={1.3} strokeDasharray="3 2" opacity={0.65}/>

                  <g
                    className="sw-node"
                    data-node="anomaly-missed"
                    role="button"
                    tabIndex={0}
                    aria-pressed={anSel}
                    aria-label="异常失约断点：二程接驳失约，须人工重评"
                    opacity={nodeOpacity('anomaly-missed', true)}
                    onClick={() => onSelectNode('anomaly-missed', true)}
                    onKeyDown={(e) => handleNodeKeyDown(e, 'anomaly-missed')}
                  >
                    <rect x={bX - 6} y={yPhys - bH / 2 - 6} width={bW + 12} height={bH + 12} fill="transparent"/>
                    <rect className="hover-halo" x={bX - 4} y={yPhys - bH / 2 - 4} width={bW + 8} height={bH + 8} rx={5} fill={PALETTE.warn} opacity={0.14}/>
                    <rect className="kb-ring" x={bX - 4} y={yPhys - bH / 2 - 4} width={bW + 8} height={bH + 8} rx={5} fill="none" stroke={PALETTE.primary} strokeWidth={2}/>
                    {anSel && <RectReticle x={bX} y={yPhys - bH / 2} w={bW} h={bH}/>}
                    {!anSel && anSpot && (
                      <rect x={bX - 3} y={yPhys - bH / 2 - 3} width={bW + 6} height={bH + 6} rx={5} fill="none" stroke={PALETTE.warn} strokeWidth={1.5} strokeDasharray="3 2"/>
                    )}
                    <rect
                      x={bX}
                      y={yPhys - bH / 2}
                      width={bW}
                      height={bH}
                      rx={4}
                      fill={anSel ? PALETTE.primary : PALETTE.warnBg}
                      stroke={anSel ? PALETTE.primary : PALETTE.warn}
                      strokeWidth={1.6}
                      filter="url(#r6SoftLift)"
                    />
                    <text
                      x={bCx}
                      y={yPhys + 5}
                      textAnchor="middle"
                      fontSize={14}
                      fontWeight={700}
                      fill={anSel ? PALETTE.white : PALETTE.warn}
                    >
                      ! 接驳失约
                    </text>
                  </g>
                </g>
              )
            })()}

            {model.hasReassessedMiss && model.missedColIdx !== null && (
              <g>
                {lastPhysX !== null && (
                  <line x1={lastPhysX + 8} y1={yPhys} x2={colX(model.missedColIdx)} y2={yPhys} stroke={PALETTE.ok} strokeWidth={2.4} strokeDasharray="6 3"/>
                )}
                <circle cx={colX(model.missedColIdx)} cy={yPhys} r={9} fill={PALETTE.ok}/>
                <text x={colX(model.missedColIdx)} y={yPhys + 5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={700} fill={PALETTE.white}>
                  ✓
                </text>
                <text x={colX(model.missedColIdx) - 12} y={yPhys - 17} textAnchor="end" fontSize={14} fontWeight={700} fill={PALETTE.ok}>
                  已登记失约重评
                </text>
              </g>
            )}

            {/* ── SELECTABLE EVENT NODES ACROSS LANES ────────────────────── */}
            {model.nodes
              .filter((n) => n.category === 'event')
              .map((n) => {
                const cx = colX(n.colIdx)
                const cy = laneY(n.lane)
                const isSel = selectedNodeId === n.nodeId
                const isSpot = spotlightSet.has(n.nodeId)
                const dim = nodeOpacity(n.nodeId, n.eventType === 'reply')
                const accent =
                  n.eventType === 'conflictA' || n.eventType === 'conflictB'
                    ? PALETTE.bad
                    : n.eventType === 'missed' || n.eventType === 'pending'
                      ? PALETTE.warn
                      : n.eventType === 'late' || n.eventType === 'dup'
                        ? PALETTE.ai
                        : PALETTE.ok

                const above = n.eventType === 'late'
                const lblY = above ? (isSel ? cy - 24 : cy - 18) : isSel ? cy + 34 : cy + 29
                const lblFill =
                  n.eventType === 'conflictA' || n.eventType === 'conflictB'
                    ? PALETTE.bad
                    : n.eventType === 'missed' || n.eventType === 'pending'
                      ? PALETTE.warn
                      : n.eventType === 'late' || n.eventType === 'dup'
                        ? PALETTE.ai
                        : PALETTE.ink
                const pillW = Math.max(n.shortLabel.length * 14 + 22, 74)

                return (
                  <g
                    key={n.nodeId}
                    className="sw-node"
                    data-node={n.nodeId}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSel}
                    aria-label={`${n.source} ${n.shortLabel}，发生 ${n.occurred}，接收 ${n.received}`}
                    opacity={dim}
                    onClick={() => onSelectNode(n.nodeId, true)}
                    onKeyDown={(e) => handleNodeKeyDown(e, n.nodeId)}
                  >
                    <circle cx={cx} cy={cy} r={22} fill="transparent"/>
                    <circle className="hover-halo" cx={cx} cy={cy} r={17} fill={accent} opacity={0.12}/>
                    <circle className="kb-ring" cx={cx} cy={cy} r={19} fill="none" stroke={PALETTE.primary} strokeWidth={2}/>
                    {isSel && <CircleReticle cx={cx} cy={cy} r={12.5} accent={accent}/>}
                    {!isSel && isSpot && (
                      <circle cx={cx} cy={cy} r={16} fill="none" stroke={accent} strokeWidth={1.6} strokeDasharray="3 2"/>
                    )}

                    {/* Node Geometric Silhouette */}
                    {n.eventType === 'conflictA' || n.eventType === 'conflictB' ? (
                      <>
                        <polygon
                          points={`${cx},${cy - 13} ${cx + 13},${cy} ${cx},${cy + 13} ${cx - 13},${cy}`}
                          fill={n.eventType === 'conflictA' ? PALETTE.bad : PALETTE.white}
                          stroke={PALETTE.bad}
                          strokeWidth={2}
                          filter="url(#r6SoftLift)"
                        />
                        <text
                          x={cx}
                          y={cy + 5}
                          textAnchor="middle"
                          fontFamily="monospace"
                          fontSize={14}
                          fontWeight={800}
                          fill={n.eventType === 'conflictA' ? PALETTE.white : PALETTE.bad}
                        >
                          {n.eventType === 'conflictA' ? 'A' : 'B'}
                        </text>
                      </>
                    ) : n.eventType === 'missed' ? (
                      <>
                        <rect x={cx - 10} y={cy - 10} width={20} height={20} rx={3.5} fill={PALETTE.warn} filter="url(#r6SoftLift)"/>
                        <text x={cx} y={cy + 5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={800} fill={PALETTE.white}>
                          !
                        </text>
                      </>
                    ) : n.eventType === 'pending' ? (
                      <>
                        <rect
                          x={cx - 10.5}
                          y={cy - 10.5}
                          width={21}
                          height={21}
                          rx={3.5}
                          fill={PALETTE.warnBg}
                          stroke={PALETTE.warn}
                          strokeWidth={1.8}
                          strokeDasharray="3 1.5"
                        />
                        <text x={cx} y={cy + 4.5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={800} fill={PALETTE.warn}>
                          …
                        </text>
                      </>
                    ) : n.eventType === 'late' ? (
                      <>
                        <circle cx={cx} cy={cy} r={9.5} fill={PALETTE.aiBg} stroke={PALETTE.ai} strokeWidth={1.8} strokeDasharray="3 1.5"/>
                        <path
                          d={`M ${cx + 3} ${cy} L ${cx - 3} ${cy} M ${cx - 0.5} ${cy - 3} L ${cx - 3.5} ${cy} L ${cx - 0.5} ${cy + 3}`}
                          fill="none"
                          stroke={PALETTE.ai}
                          strokeWidth={1.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    ) : n.eventType === 'dup' ? (
                      <>
                        <circle cx={cx} cy={cy} r={9} fill={PALETTE.white} stroke={PALETTE.ai} strokeWidth={1.6}/>
                        <circle cx={cx} cy={cy} r={3.8} fill="none" stroke={PALETTE.ai} strokeWidth={1.4}/>
                      </>
                    ) : n.eventType === 'reply' ? (
                      <>
                        <rect x={cx - 11} y={cy - 11} width={22} height={22} rx={4} fill={PALETTE.okBg} stroke={PALETTE.ok} strokeWidth={1.8} filter="url(#r6SoftLift)"/>
                        <text x={cx} y={cy + 5} textAnchor="middle" fontFamily="monospace" fontSize={14} fontWeight={800} fill={PALETTE.ok}>
                          ✓
                        </text>
                      </>
                    ) : (
                      <>
                        <circle cx={cx} cy={cy} r={11} fill={PALETTE.okBg}/>
                        <circle cx={cx} cy={cy} r={7} fill={PALETTE.ok}/>
                        <circle cx={cx} cy={cy} r={2.2} fill={PALETTE.white} opacity={0.9}/>
                      </>
                    )}

                    {/* Node Label (Minimum 14px readable business text) */}
                    {isSel ? (
                      <>
                        <rect x={cx - pillW / 2} y={lblY - 16} width={pillW} height={23} rx={4} fill={PALETTE.primary}/>
                        <text x={cx} y={lblY} textAnchor="middle" fontSize={14} fontWeight={700} fill={PALETTE.white}>
                          {n.shortLabel}
                        </text>
                      </>
                    ) : (
                      <text x={cx} y={lblY} textAnchor="middle" fontSize={14} fontWeight={isSpot ? 700 : 500} fill={lblFill}>
                        {n.shortLabel}
                      </text>
                    )}
                  </g>
                )
              })}

            {/* ── SELECTABLE HUMAN GATE NODE (Lane 3) ────────────────────── */}
            {(() => {
              const gSel = selectedNodeId === 'human-gate'
              const gSpot = spotlightSet.has('human-gate')
              const gAccent =
                gateNode.tone === 'bad'
                  ? PALETTE.bad
                  : gateNode.tone === 'warn'
                    ? PALETTE.warn
                    : PALETTE.ok
              const gFill =
                gateNode.tone === 'bad'
                  ? PALETTE.white
                  : gateNode.tone === 'warn'
                    ? PALETTE.warnBg
                    : ctl.flowView().p.closed || ctl.decisionView().verified
                      ? PALETTE.okBg
                      : PALETTE.white
              const isCalmDashed = gateNode.tone === 'ok' && !ctl.decisionView().verified && !ctl.flowView().p.closed

              return (
                <g>
                  <line
                    x1={gateCx}
                    y1={yPhys + 10}
                    x2={gateCx}
                    y2={yGate - gateH / 2 - 2}
                    stroke={gAccent}
                    strokeWidth={1.3}
                    strokeDasharray="3 2"
                    opacity={0.5}
                  />
                  <g
                    className="sw-node"
                    data-node="human-gate"
                    role="button"
                    tabIndex={0}
                    aria-pressed={gSel}
                    aria-label={`人工关口：${gateNode.title}`}
                    opacity={nodeOpacity('human-gate', true)}
                    onClick={() => onSelectNode('human-gate', true)}
                    onKeyDown={(e) => handleNodeKeyDown(e, 'human-gate')}
                  >
                    <rect x={gateCx - gateW / 2 - 6} y={yGate - gateH / 2 - 6} width={gateW + 12} height={gateH + 12} fill="transparent"/>
                    <rect className="hover-halo" x={gateCx - gateW / 2 - 4} y={yGate - gateH / 2 - 4} width={gateW + 8} height={gateH + 8} rx={6} fill={gAccent} opacity={0.12}/>
                    <rect className="kb-ring" x={gateCx - gateW / 2 - 4} y={yGate - gateH / 2 - 4} width={gateW + 8} height={gateH + 8} rx={5} fill="none" stroke={PALETTE.primary} strokeWidth={2}/>
                    {gSel && <RectReticle x={gateCx - gateW / 2} y={yGate - gateH / 2} w={gateW} h={gateH}/>}
                    {!gSel && gSpot && (
                      <rect x={gateCx - gateW / 2 - 3} y={yGate - gateH / 2 - 3} width={gateW + 6} height={gateH + 6} rx={5} fill="none" stroke={gAccent} strokeWidth={1.5} strokeDasharray="3 2"/>
                    )}
                    <rect
                      x={gateCx - gateW / 2}
                      y={yGate - gateH / 2}
                      width={gateW}
                      height={gateH}
                      rx={5}
                      fill={gFill}
                      stroke={gSel ? PALETTE.primary : gAccent}
                      strokeWidth={1.6}
                      strokeDasharray={isCalmDashed ? '4 2.5' : undefined}
                      filter="url(#r6SoftLift)"
                    />
                    <text x={gateCx} y={yGate - 4} textAnchor="middle" fontSize={14} fontWeight={700} fill={gAccent}>
                      {gateNode.shortLabel}
                    </text>
                    <text x={gateCx} y={yGate + 15} textAnchor="middle" fontFamily="monospace" fontSize={14} fill={PALETTE.muted}>
                      {gateNode.subLabel ?? ''}
                    </text>
                  </g>
                </g>
              )
            })()}

            {/* Vertical Tether Pointer from Selected Node down to In-Place Inspector */}
            {selectedTetherX !== null && (
              <g aria-hidden="true">
                <line
                  x1={selectedTetherX}
                  y1={totalH - 18}
                  x2={selectedTetherX}
                  y2={totalH}
                  stroke={PALETTE.primary}
                  strokeWidth={1.8}
                  strokeDasharray="2.5 2"
                  opacity={0.65}
                />
                <polygon
                  points={`${selectedTetherX - 6},${totalH} ${selectedTetherX + 6},${totalH} ${selectedTetherX},${totalH - 7}`}
                  fill={PALETTE.primary}
                />
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* On-Demand In-Place Node Inspector (Collapsed by default, opens directly under SVG) */}
      {selectedNode && (
        <div id="nodeInspector" className="node-inspector" role="region" aria-label="选中节点详情" aria-live="polite">
          <div className="ni-bar" data-tone={selectedNode.tone}>
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <Badge
                variant="outline"
                className={cn(
                  'status-badge',
                  selectedNode.tone === 'ai' ? 'ai-chip' : `tone-${selectedNode.tone}`
                )}
              >
                {selectedNode.badge}
              </Badge>
              <span className="text-[15px] font-semibold text-foreground">{selectedNode.title}</span>
              <span className="type-mono text-muted-foreground border-l pl-2.5">
                {selectedNode.source} · {selectedNode.refId}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="type-mono text-foreground/85">
                发生 {selectedNode.occurred} · 接收 {selectedNode.received}
              </span>
              {selectedNode.lag && <span className="ai-chip">{selectedNode.lag}</span>}
              <Button type="button" variant="outline" size="sm" onClick={() => onSelectNode(null)}>
                收起
              </Button>
            </div>
          </div>

          <div className="ni-grid">
            {/* Col 1: Fact & Verbatim Quote */}
            <div className="ni-cell">
              <div className="text-[14px] font-semibold text-muted-foreground mb-1.5">事实与回执原文</div>
              <p className="text-[14px] leading-6 text-foreground">{selectedNode.fact}</p>

              {selectedNode.evidenceMode === 'conflictPair' && model.conflictReceipts.length >= 2 ? (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {model.conflictReceipts.slice(0, 2).map((ev, idx) => (
                    <div
                      key={ev.eventId + ev.receivedAt + ev.kind}
                      className="rounded-md border border-[var(--bad-bd)] bg-[var(--bad-bg)] px-3 py-2 text-[14px]"
                    >
                      <div className="type-mono text-[var(--bad)] font-semibold mb-1">
                        {idx === 0 ? '◆ A' : '◇ B'} · {day(ev.receivedAt)} {time(ev.receivedAt)}
                      </div>
                      <div className="text-foreground">“{ev.payload.text}”</div>
                    </div>
                  ))}
                </div>
              ) : selectedNode.evidenceMode === 'planVsMiss' && model.planReceipt ? (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-md border border-[var(--warn-bd)] bg-[var(--warn-bg)] px-3 py-2 text-[14px]">
                    <div className="type-mono text-[var(--warn)] font-semibold mb-1">
                      计划边界 · {time(model.planReceipt.receivedAt)}
                    </div>
                    <div className="text-foreground">“{model.planReceipt.payload.text}”</div>
                  </div>
                  {model.missOrPendingReceipt && (
                    <div className="rounded-md border border-[var(--bad-bd)] bg-[var(--bad-bg)] px-3 py-2 text-[14px]">
                      <div className="type-mono text-[var(--bad)] font-semibold mb-1">
                        {model.missOrPendingReceipt.kind === 'MISSED' ? '确认失约' : '到期未回'} · {time(model.missOrPendingReceipt.receivedAt)}
                      </div>
                      <div className="text-foreground">“{model.missOrPendingReceipt.payload.text}”</div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="ni-quote" data-tone={selectedNode.tone}>
                  “{selectedNode.text}”
                </div>
              )}
            </div>

            {/* Col 2: Linked Rules (Bidirectional Spotlight) */}
            <div className="ni-cell">
              <div className="text-[14px] font-semibold text-muted-foreground mb-1.5">关联规则</div>
              {(() => {
                const linkedRules = model.rules.filter(
                  (r) => selectedNode.rules.includes(r.id) || r.nodes.includes(selectedNode.nodeId)
                )
                if (linkedRules.length === 0) {
                  return <p className="text-[14px] text-muted-foreground">前置实绩节点，无异常规则阻断。</p>
                }
                return (
                  <div className="flex flex-col gap-1.5">
                    {linkedRules.map((rule) => {
                      const sym = rule.status === 'pass' ? '✓' : rule.status === 'fail' ? '✕' : '?'
                      return (
                        <button
                          key={rule.id}
                          type="button"
                          data-s={rule.status}
                          className={cn('ni-rule-chip', activeRuleId === rule.id && 'active')}
                          onClick={() => onSelectRule(rule.id, true)}
                        >
                          <span
                            className={cn(
                              'type-mono font-bold w-4 text-center shrink-0',
                              rule.status === 'pass'
                                ? 'text-[var(--ok)]'
                                : rule.status === 'fail'
                                  ? 'text-[var(--bad)]'
                                  : 'text-[var(--warn)]'
                            )}
                          >
                            {sym}
                          </span>
                          <span className="flex-1 truncate text-foreground">{rule.name}</span>
                          <span className="type-mono text-muted-foreground shrink-0">{rule.ref}</span>
                        </button>
                      )
                    })}
                  </div>
                )
              })()}
            </div>

            {/* Col 3: Next-Step Impact & Quick Action */}
            <div className="ni-cell">
              <div className="text-[14px] font-semibold text-muted-foreground mb-1.5">下一步影响</div>
              <p className="text-[14px] leading-6 text-foreground">{selectedNode.impact}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {selectedNode.actionTrigger && selectedNode.actionLabel && (
                  <Button
                    type="button"
                    size="sm"
                    className="cta-primary"
                    onClick={() => onTriggerNodeAction(selectedNode)}
                  >
                    {selectedNode.actionLabel}
                  </Button>
                )}
                {selectedNode.receipt && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => ctl.inspectReceipt(selectedNode.receipt!)}
                  >
                    查看原文证据
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onToggleDock(true)}
                >
                  {dockOpen ? '已在下方联动规则' : '展开规则与原文'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Integrated Timeline Scrubber (Shares exact #prev / #range / #next / #count contract) */}
      <div className="scrubber-bar">
        <div className="flex items-center gap-2.5 flex-1 min-w-[240px] max-w-[540px]">
          <span className="text-[14px] font-medium text-muted-foreground whitespace-nowrap">时序游标</span>
          <Button
            type="button"
            id="prev"
            variant="outline"
            size="icon-sm"
            aria-label="上一条"
            disabled={ctl.pos === 0}
            onClick={() => ctl.seekAndStop(ctl.pos - 1)}
          >
            <ChevronLeft/>
          </Button>
          <input
            type="range"
            id="range"
            min={0}
            max={ctl.c.events.length - 1}
            step={1}
            value={ctl.pos}
            aria-label="接收时间"
            onChange={(e) => ctl.seekAndStop(Number(e.target.value))}
            className="scrubber-range min-w-[90px] flex-1"
          />
          <Button
            type="button"
            id="next"
            variant="outline"
            size="icon-sm"
            aria-label="下一条"
            disabled={ctl.pos === ctl.c.events.length - 1}
            onClick={() => ctl.seekAndStop(ctl.pos + 1)}
          >
            <ChevronRight/>
          </Button>
          <span id="count" className="type-mono text-foreground whitespace-nowrap">
            <span className="hidden sm:inline">
              {currentReceipt ? `${day(currentReceipt.receivedAt)} ${time(currentReceipt.receivedAt)} ` : ''}
            </span>
            ({ctl.pos + 1}/{ctl.c.events.length})
          </span>
        </div>

        <div className="flex items-center gap-3 text-[14px] text-muted-foreground">
          {selectedNode ? (
            <span className="font-medium text-foreground truncate max-w-[260px]">已选：{selectedNode.title}</span>
          ) : (
            <span className="hidden sm:inline type-mono">Tab / ← → 选点 · Esc 收起</span>
          )}
        </div>
      </div>
    </section>
  )
}
