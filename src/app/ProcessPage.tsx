import type {FormEvent, ReactNode} from 'react'
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Files,
  GitBranch,
  Ship,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {day, delay, routeLabels, time} from './controller.ts'
import {iconFor} from './shared.tsx'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Textarea} from '@/components/ui/textarea'
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select'
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {cn} from '@/lib/utils'

const actionDefs=[
  ['authBtn','auth','录入客户授权'],
  ['executeBtn','execute','复核办理条件'],
  ['receiptBtn','receipt','登记办理回执'],
  ['evidenceBtn','evidence','补证 / 登记回执'],
  ['pauseBtn','pause','暂停'],
  ['resumeBtn','resume','恢复'],
  ['reassessBtn','reassess','失约后重评'],
  ['closeBtn','close','签收结案核对'],
] as const

export function ProcessPage({controller:ctl}:{controller:CaseController}){
  const c=ctl.c,x=ctl.x,decision=ctl.decisionView(),flow=ctl.flowView()
  const r=c.events[ctl.pos]
  const late=x.records.filter((a:any)=>ctl.note(a)==='迟到回执')
  const max=Math.max(0,...late.map(delay))
  const stateTone=x.stage==='VERIFY'||x.incidents.length?'bad':'ok'
  const stats=[
    {name:'当前箱况',icon:Ship,value:ctl.status(x),unit:'',foot:x.current?(x.current.boxId||'待分配箱号'):'待船公司核实',tone:stateTone,id:'state'},
    {name:'去重回执',icon:Files,value:x.revision,unit:'条',foot:'合并重复 '+(ctl.pos+1-x.revision)+' 条',tone:'',id:''},
    {name:'最长补传延迟',icon:Clock3,value:max,unit:'分钟',foot:'迟到 '+late.length+' 条',tone:late.length?'warn':'',id:''},
    {name:'信息来源',icon:Building2,value:new Set(x.records.map((a:any)=>a.source)).size,unit:'处',foot:'最近 · '+r.source,tone:'',id:''},
  ]

  const legContexts=[
    '厦门起运 · '+c.events[0].billId,
    '海沧堆场 · '+(c.box||'待分配箱号'),
    '海沧港区 · 集港进场',
    c.ship,
    decision.missed?(c.transfer?c.transfer+'中转 → '+c.port:'中转港 → '+c.port+' '+c.code):(c.port+' '+c.code),
  ]

  const hasFlowPrimary=Boolean(flow.primaryAction)&&!flow.p.closed
  const routeIsSolePrimary=!hasFlowPrimary&&!flow.p.closed

  return (
    <div className="space-y-3">
      <Card id="stats" aria-label="案件关键指标" className="grid grid-cols-2 gap-0 divide-x divide-y overflow-hidden rounded-xl p-0 shadow-xs lg:grid-cols-4 lg:divide-y-0">
        {stats.map((item,index)=>{
          const Icon=item.icon
          return (
            <div key={item.name} data-tone={item.tone||undefined} className="stat-cell">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate font-medium">{item.name}</span>
                <Icon className="size-3.5 shrink-0"/>
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
                <div className="flex items-baseline gap-1 text-[15px] font-semibold tracking-tight md:text-base">
                  <b id={item.id||undefined} aria-live={index===0?'polite':undefined}>{item.value}</b>
                  {item.unit&&<small className="text-xs font-normal text-muted-foreground">{item.unit}</small>}
                </div>
                <span className="truncate text-xs text-muted-foreground">{item.foot}</span>
              </div>
            </div>
          )
        })}
      </Card>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.18fr)_minmax(330px,0.88fr)] xl:grid-cols-[minmax(0,1.32fr)_minmax(390px,0.9fr)]">
        <div className="order-2 space-y-3 lg:order-1">
          <Card id="voyage" className="overflow-hidden p-0 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">运输时间线</h2>
                <span className="text-xs text-muted-foreground">厦门 → {c.transfer?c.transfer+' → ':''}{c.port}</span>
              </div>
              <span id="voyageBox" className="rounded-md border bg-card px-2 py-0.5 font-mono text-xs text-foreground/85">{c.id+' · '+(x.records.some((row:any)=>row.boxId)?c.box:'待分配箱号')}</span>
            </div>

            <div className="px-3.5 py-2.5">
              <div id="legs" className="flex flex-col">
                {decision.legs.map((leg:any,index:number)=>{
                  const Icon=leg.ev?iconFor(leg.ev.kind):null
                  const ev=leg.ev
                  const nodeSymbol=leg.kind==='danger'?'!':leg.kind==='past'?'✓':leg.kind==='here'?'●':String(index+1)
                  const excerpt=leg.kind==='danger'
                    ?(decision.conflict?'同号装船与在场回执矛盾，等待核对原文后人工分流':ev?.payload?.text??'已确认异常')
                    :ev?.payload?.text??'尚未收到该节点回执'
                  return (
                    <div key={leg.name} className={cn('timeline-leg',leg.kind,leg.linked&&'linked')}>
                      <div className="timeline-spine" aria-hidden="true">
                        <span className="timeline-node">{nodeSymbol}</span>
                      </div>
                      <div className="leg-body">
                        <button
                          type="button"
                          disabled={leg.disabled}
                          onClick={()=>ev&&ctl.inspectReceipt(ev)}
                          className={cn('leg-button',leg.kind,leg.linked&&'linked')}
                          title={ev?'点击查看对应回执原文':undefined}
                        >
                          <span className="leg-main">
                            <span className="leg-head">
                              <span className="leg-name">{leg.name}</span>
                              <span className="leg-context">{legContexts[index]}</span>
                            </span>
                            <span className="leg-excerpt block">{excerpt}</span>
                          </span>
                          <span className="leg-right">
                            <span className="leg-time">{leg.text}</span>
                            {ev&&<span className="leg-link-hint">{ev.source} · 原文</span>}
                          </span>
                          {Icon&&<Icon className="sr-only"/>}
                        </button>

                        {ev&&(
                          <details className="leg-details">
                            <summary><ChevronRight className="size-3.5"/>航段与回执详情</summary>
                            <div className="leg-details-panel">
                              <div><span>来源</span>{ev.source}</div>
                              <div><span>回执号</span><code className="font-mono text-xs">{ev.eventId}</code></div>
                              <div><span>发生时间</span>{day(ev.occurredAt)+' '+time(ev.occurredAt)}</div>
                              <div><span>接收时间</span>{day(ev.receivedAt)+' '+time(ev.receivedAt)}</div>
                              <div><span>船名航次</span>{c.ship}</div>
                              <div><span>补传延迟</span>{delay(ev)} 分钟</div>
                            </div>
                          </details>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {flow.inFive&&(
                <div className="mt-3 border-t pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground"><GitBranch className="size-3.5 text-muted-foreground"/>中转与目的港交付节点</h3>
                    <span className="text-xs text-muted-foreground">计划与实际对照</span>
                  </div>
                  <div className="miles grid gap-2 sm:grid-cols-2" id="miles">
                    {flow.milestones.map((m:any)=>(
                      <div key={m.key} className={cn('mile',m.state)}>
                        <b>{m.label}<span>{m.stateText}</span></b>
                        <small>计划 {m.planned} · 实际 {m.actual}</small>
                        <small>责任：{m.owner}</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card className="confirmCard shadow-xs" data-alert={decision.alert}>
            <div className="flex flex-wrap items-start justify-between gap-2.5 border-b px-4 py-2.5 sm:flex-nowrap">
              <div className="min-w-0">
                <h2 id="decisionTitle" className="text-sm font-semibold">{decision.title}</h2>
                <p id="decisionHint" className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{decision.hint}</p>
              </div>
              <Button
                type="button"
                id="editRoute"
                size="sm"
                variant="outline"
                data-tone={decision.alert==='block'&&routeIsSolePrimary?'danger':undefined}
                data-primary-desktop={routeIsSolePrimary?'true':undefined}
                className={cn(
                  'shrink-0',
                  routeIsSolePrimary&&decision.alert==='block'&&'lg:border-destructive lg:bg-destructive lg:text-white lg:hover:bg-destructive/90',
                  routeIsSolePrimary&&decision.alert!=='block'&&'lg:border-primary lg:bg-primary lg:text-primary-foreground lg:hover:bg-primary/90'
                )}
                onClick={()=>ctl.openRoute()}
              >
                <ClipboardCheck/>核对箱况
              </Button>
            </div>
            <div className="space-y-2.5 px-4 py-3">
              {decision.compare.length>0&&(
                <div id="compare" className="grid gap-2 md:grid-cols-2">
                  {decision.compare.map((ev:any)=>(
                    <button key={ev.source+ev.eventId+ev.receivedAt} type="button" onClick={()=>ctl.inspectReceipt(ev)} className="conflict-card">
                      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{ev.source} · {time(ev.receivedAt)} 收到</span><span>查看原文 →</span></span>
                      <b className="mt-1 block text-left text-[13px] leading-5">{ev.payload.text}</b>
                    </button>
                  ))}
                </div>
              )}
              {decision.compare.length===0&&<div id="compare" hidden/>}
              <div id="nextWork" className="next-work"><strong>下一步</strong><p id="action">{decision.action}</p></div>
              {ctl.routeOpen&&<RouteForm controller={ctl}/>}
            </div>
          </Card>
        </div>

        <FlowCard controller={ctl}/>
      </div>
    </div>
  )
}

function routeSelectIndices(ctl:CaseController){
  const indices=[]
  for(let i=0;i<3;i++){
    indices.push(i)
    if(ctl.answers[i]!==false)break
  }
  return indices
}

function RouteForm({controller:ctl}:{controller:CaseController}){
  const preview=ctl.previewRoute()
  const previewText=[preview.error||routeLabels[preview.result],preview.hint].filter(Boolean).join(' · ')
  const message=ctl.routeError||previewText
  const tone=ctl.routeError||preview.error?'bad':preview.result==='VERIFY'?'warn':'ok'
  function submit(e:FormEvent){
    e.preventDefault()
    ctl.submitRoute()
  }
  return (
    <form id="routeForm" onSubmit={submit} className="space-y-3 rounded-lg border bg-card p-3">
      <div id="choices" className="grid gap-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {routeSelectIndices(ctl).map(i=>{
          const value=String(ctl.answers[i]??'null')
          return (
            <label key={i} className="field-label" aria-label={'H0'+(i+1)+' '+controllerQuestion(i)}>
              <span>{controllerQuestion(i)}</span>
              <Select value={value} onValueChange={v=>ctl.updateAnswer(i,v)}>
                <SelectTrigger id={'check'+i} data-value={value} className="h-9 bg-card"><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="null" data-value="null">待核实</SelectItem>
                  <SelectItem value="true" data-value="true">是</SelectItem>
                  <SelectItem value="false" data-value="false">否</SelectItem>
                </SelectContent>
              </Select>
            </label>
          )
        })}
      </div>
      {ctl.policyKeys().length>0&&(
        <div className="grid gap-2 rounded-md border bg-muted/35 p-2.5 md:grid-cols-2" aria-label="A5 追加证据条件">
          {ctl.policyKeys().map(key=>{
            const raw=ctl.policyFacts[key]===true?'Y':ctl.policyFacts[key]===false?'N':''
            return (
              <label key={key} className="field-label">
                <span>{key}</span>
                <Select value={raw||'NULL'} onValueChange={v=>ctl.updatePolicyFact(key,v==='NULL'?'':v)}>
                  <SelectTrigger data-fact={key} data-value={raw} className="h-9 bg-card"><SelectValue placeholder="待核实"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NULL" data-value="">待核实</SelectItem>
                    <SelectItem value="Y" data-value="Y">是</SelectItem>
                    <SelectItem value="N" data-value="N">否</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            )
          })}
        </div>
      )}
      <div>
        <label htmlFor="reason" className="mb-1 block text-[13px] font-medium">人工补充与核实依据</label>
        <Textarea id="reason" rows={2} maxLength={400} value={ctl.reason} onChange={e=>ctl.updateReason(e.target.value)} placeholder="例如：船公司更正为未装船，码头确认重箱已进场。"/>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong id="routeResult" aria-live="polite" data-tone={tone} className={cn('route-result',`tone-${tone}`)}>{message}</strong>
        <div className="flex gap-2">
          <Button type="button" variant="outline" id="cancelRoute" onClick={()=>ctl.cancelRoute()}>取消</Button>
          <Button type="submit" id="submitRoute" disabled={!!preview.error}>{preview.result==='VERIFY'?'保存待核实':'确认分流'}</Button>
        </div>
      </div>
    </form>
  )
}
function controllerQuestion(i:number){
  return ['首程已装船？','已还重箱进场？','已提空箱？'][i]
}

function FlowCard({controller:ctl}:{controller:CaseController}){
  const flow=ctl.flowView()
  const p=flow.p
  const visible=actionDefs.filter(([id])=>(flow.visibility as Record<string,boolean>)[id])
  const primary=visible.find(([id])=>id===flow.primaryAction)
  const secondary=visible.filter(([id])=>id!==flow.primaryAction)
  const needsRoutePrimary=!primary&&!p.closed
  const routeDanger=flow.flowTone==='bad'
  const verifiedPermits=flow.permitChips.filter((c:any)=>c.tone==='ok').length
  const summaryTag=flow.inFive
    ?`授权 ${flow.fullBills}/${flow.affected} · ${flow.p.tracking.exception?'失约已留档':'在途跟踪'}`
    :`授权 ${flow.fullBills}/${flow.affected} · 许可 ${verifiedPermits}/${flow.permitChips.length}`

  function openRouteFromFlow(){
    ctl.openRoute()
    requestAnimationFrame(()=>{
      document.getElementById('routeForm')?.scrollIntoView({behavior:'smooth',block:'nearest'})
    })
  }

  return (
    <Card id="flowCard" className="order-1 flex flex-col gap-0 overflow-hidden p-0 shadow-xs lg:sticky lg:top-[132px] lg:order-2">
      <div className="flex min-h-10 items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2">
        <h2 id="flowTitle" className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-primary"/>当前办理与待办</h2>
        <Badge id="flowState" data-tone={flow.flowTone} variant="outline" className={cn('status-badge',`tone-${flow.flowTone}`)}>{flow.flowStateText}</Badge>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 py-3">
        <div className="space-y-2">
          <div className={cn('ownerBox',flow.flowTone==='ok'&&'tone-ok')} id="ownerBox" data-tone={p.closed?'ok':(p.manualStatus?.reviewRequired||p.tracking.reassessmentRequired)?'bad':''}>
            <strong className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><UserCheck className="size-3.5"/>下一责任人</strong>
            <p id="ownerText" className="mt-0.5 text-[15px] font-semibold leading-5">{p.nextOwner}</p>
          </div>

          <Alert
            id="blockerBox"
            variant={flow.blocks.length?'destructive':'default'}
            data-blocked={flow.blocks.length?'true':'false'}
            className="blockerBox"
          >
            <AlertTriangle className="size-4"/>
            <AlertTitle className="text-xs font-medium">可继续与阻断</AlertTitle>
            <AlertDescription id="blockerText" className="text-[13px] leading-5">
              <span>{flow.can}{flow.blocks.length?<> <span className="blk-alert">阻断：{flow.blocks.slice(0,3).join('；')}</span></>:' 当前无新增阻断。'}</span>
            </AlertDescription>
          </Alert>
        </div>

        <div className="rounded-lg border bg-muted/35 p-3">
          <div className="flowActionHint text-[13px] leading-5 text-foreground/90" id="flowActionHint">{flow.hint}</div>
          <div className="flowActions mt-2.5 flex flex-wrap items-center gap-2">
            {primary&&(
              <Button
                key={primary[0]}
                type="button"
                id={primary[0]}
                data-tone={flow.primaryTone==='danger'?'danger':flow.primaryTone==='ok'?'ok':undefined}
                variant={flow.primaryTone==='danger'?'destructive':'default'}
                className={cn(flow.primaryTone==='ok'&&'bg-[#0f6a4b] text-white hover:bg-[#0c563d]')}
                onClick={()=>ctl.openFlow(primary[1])}
              >
                {primary[2]}
              </Button>
            )}
            {needsRoutePrimary&&(
              <Button type="button" id="flowRouteBtn" variant={routeDanger?'destructive':'default'} className="lg:hidden" onClick={openRouteFromFlow}>
                <ClipboardCheck/>核对箱况
              </Button>
            )}
            {secondary.length>0&&(
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" id="moreActions" variant="outline">更多操作<ChevronDown/></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {secondary.map(([id,mode,label])=>(
                    <DropdownMenuItem key={id} id={id} onSelect={()=>ctl.openFlow(mode)}>{label}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">办理进度关口</div>
          <div className="phase-strip grid grid-cols-3 divide-x divide-y overflow-hidden rounded-lg border bg-card" id="phaseLine">
            {flow.phases.map((phase:any)=>(
              <div key={phase.name} className={cn('phase-cell',phase.tone&&'tone-'+phase.tone)}>
                <span>{phase.name}</span>
                <b>{phase.value}</b>
              </div>
            ))}
          </div>
        </div>

        <details id="execDetails" className="rounded-lg border bg-muted/25">
          <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-[13px] font-medium text-foreground/90">
            <span className="shrink-0 whitespace-nowrap">费用、授权与办理依据</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{summaryTag}</span>
          </summary>
          <div className="execGrid grid gap-2 border-t px-3 py-3" id="execGrid">
            {flow.inFive?<FiveSections flow={flow}/>:<FourSections flow={flow}/>}
          </div>
        </details>
      </div>
    </Card>
  )
}

function Chip({tone,children}:{tone:string;children:ReactNode}){
  return <Badge variant="outline" className={cn('chip',`tone-${tone}`)}>{children}</Badge>
}
function BillList({flow}:{flow:any}){
  return <div className="bill-list">{flow.billRows.map((row:any)=><div className="bill-row" key={row.billId}><span className="bill-id">{row.billId}</span><Chip tone={row.tone}>{row.status}</Chip></div>)}</div>
}
function FourSections({flow}:{flow:any}){
  const proposal=flow.proposal
  const budgetOk=proposal.amount!=null&&proposal.budget!=null&&proposal.amount<=proposal.budget
  const spaceLabel=flow.spaceNames[proposal.space.state]??proposal.space.state
  const spaceCls=proposal.space.state==='confirmed'?'ok':proposal.space.state==='expired'?'bad':'warn'
  return (
    <>
      <section>
        <h3>H13–H14 手续、许可、报价与舱位</h3>
        <div className="kv-chips">{flow.permitChips.map((chip:any)=><Chip key={chip.key} tone={chip.tone}>{chip.label}</Chip>)}</div>
        <div className="exec-row"><span>报价 / 预算</span><strong>{proposal.amount??'待定'} {proposal.currency} / {proposal.budget??'待定'}</strong><Chip tone={budgetOk?'ok':'warn'}>{budgetOk?'预算内':'待核预算'}</Chip></div>
        <div className="exec-row"><span>舱位状态</span><Chip tone={spaceCls}>{spaceLabel}</Chip></div>
      </section>
      <section>
        <h3>H15–H16 授权与办理</h3>
        <BillList flow={flow}/>
        <div className="kv-chips"><Chip tone={flow.reviewCls}>复核：{flow.reviewText}</Chip><Chip tone={flow.receiptAction?'ok':'warn'}>回执：{flow.receiptAction?flow.receiptAction.event?.operationId:'未登记'}</Chip></div>
      </section>
    </>
  )
}
function FiveSections({flow}:{flow:any}){
  const p=flow.p
  const conn=p.tracking.connection
  const connState=flow.milestoneStateText[conn.state]??conn.state
  const connCls=conn.state==='on-time'?'ok':(conn.state==='missed'||conn.state==='missing-plan')?'bad':'warn'
  const arrAt=p.tracking.milestones[1].actualAt?p.tracking.milestones[1].actualAt.slice(5,10).replace('-','/')+' '+p.tracking.milestones[1].actualAt.slice(11,16):'无凭证'
  const delAt=p.tracking.milestones[3].actualAt?p.tracking.milestones[3].actualAt.slice(5,10).replace('-','/')+' '+p.tracking.milestones[3].actualAt.slice(11,16):'无凭证'
  const excText=p.tracking.exception?'确认失约已留档'+(p.tracking.reassessmentRequired?'，重评未完成':'，重评已登记'):'未确认失约'
  const excCls=p.tracking.reassessmentRequired?'bad':p.tracking.exception?'warn':'ok'
  const planned=conn.plannedAt?conn.plannedAt.slice(5,10).replace('-','/')+' '+conn.plannedAt.slice(11,16):'—'
  const actual=conn.actualAt?conn.actualAt.slice(5,10).replace('-','/')+' '+conn.actualAt.slice(11,16):'—'
  return (
    <>
      <section>
        <h3>H17–H18 转运、ETA 与客户核对</h3>
        <div className="exec-row"><span>接驳状态</span><Chip tone={connCls}>{connState}</Chip></div>
        <p>计划 {planned} / 实际 {actual}</p>
        <div className="kv-chips"><Chip tone={p.tracking.milestones[1].actualAt?'ok':'warn'}>到港：{arrAt}</Chip><Chip tone={p.tracking.milestones[3].actualAt?'ok':'warn'}>送达：{delAt}</Chip></div>
        <p>未收到改运或增费授权时只继续跟踪，不替客户承诺。</p>
      </section>
      <section>
        <h3>H19–H20 接驳复核、单证与办理</h3>
        <div className="kv-chips"><Chip tone={excCls}>{excText}</Chip><Chip tone={flow.reviewCls}>复核：{flow.reviewText}</Chip><Chip tone={flow.receiptAction?'ok':'warn'}>回执：{flow.receiptAction?flow.receiptAction.event?.operationId:'未登记'}</Chip></div>
        <BillList flow={flow}/>
        <p>缺件或变更先暂停相关操作。</p>
      </section>
    </>
  )
}

export function timeText(s:string){return time(s)}
