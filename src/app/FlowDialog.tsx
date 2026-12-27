import type {FormEvent} from 'react'
import {AlertTriangle, ArrowRight, CheckCircle2, Clock, MinusCircle} from 'lucide-react'
import type {CaseController} from './controller.ts'
import {flowDescs, flowSubmitText, flowTitles, formatDemoNowLabel} from './controller.ts'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Textarea} from '@/components/ui/textarea'
import {Checkbox} from '@/components/ui/checkbox'
import {Alert} from '@/components/ui/alert'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

const opLabelMap: Record<string, string> = {
  MOVE_BOX: '移箱 / 退关重配',
}
const scopeLabelMap: Record<string, string> = {
  CUSTOMS_CANCEL: '撤单退关',
  MOVE_BOX: '场内移箱',
}

export function FlowDialog({controller: ctl}: {controller: CaseController}) {
  const flow = ctl.flowView()
  const mode = ctl.flowMode
  const evidenceOptions = ctl.evidenceOptions(flow.p.stage)
  const affected = flow.p.bills.filter((bill: any) => bill.affected)
  const selectedBillRow = flow.billRows.find((b: any) => b.billId === ctl.flowBill)
  const proposal = flow.proposal
  const willIncreaseFull =
    mode === 'auth' && selectedBillRow && selectedBillRow.rawStatus !== 'full'
      ? Math.min(flow.affected, flow.fullBills + 1)
      : flow.fullBills

  function submit(e: FormEvent) {
    e.preventDefault()
    ctl.submitFlow()
  }

  return (
    <Dialog open={ctl.flowOpen} onOpenChange={(open) => {if (!open) ctl.cancelFlow()}}>
      <DialogContent showCloseButton={false} className="max-h-[calc(100vh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        <form id="flowForm" onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle id="flowFormTitle" className="text-left text-[18px] font-semibold">
              {flowTitles[mode] ?? ''}
            </DialogTitle>
            <DialogDescription id="flowFormDesc" className="text-left text-[14px] leading-6 text-muted-foreground">
              {flowDescs[mode] ?? ''}
            </DialogDescription>
          </DialogHeader>

          {/* UX-24: Read-only proposal terms summary in Authorization dialog */}
          {mode === 'auth' && proposal && (
            <div className="rounded-lg border border-border bg-secondary/45 px-3.5 py-2.5 text-[14px] leading-6">
              <div className="font-medium text-foreground">
                授权内容：方案 V{proposal.version}（{opLabelMap[proposal.operation] ?? proposal.operation}
                {proposal.scope?.length
                  ? ` · ${proposal.scope.map((s: string) => scopeLabelMap[s] ?? s).join('、')}`
                  : ''}
                ）
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-muted-foreground">
                <span>
                  费用 <strong className="type-mono text-foreground">{proposal.amount ?? '待定'} {proposal.currency}</strong>
                </span>
                <span>
                  目标交付 <strong className="type-mono text-foreground">{proposal.deliveryDate ?? '待定'}</strong>
                </span>
              </div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <label id="kindRow" hidden={mode !== 'evidence'} className="field-label">
              <span>回执类型</span>
              <Select value={ctl.flowKind} onValueChange={(v) => ctl.updateFlowField('kind', v)}>
                <SelectTrigger id="flowKind" data-value={ctl.flowKind} className="h-10 text-[14px]">
                  <SelectValue/>
                </SelectTrigger>
                <SelectContent>
                  {evidenceOptions.map(([value, label]) => (
                    <SelectItem key={String(value)} value={String(value)} data-value={String(value)} className="text-[14px]">
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label id="occurRow" hidden={mode !== 'evidence'} className="field-label">
              <span>业务发生 / 计划截止时间</span>
              <Input
                type="datetime-local"
                id="flowOccur"
                value={ctl.flowOccur}
                onChange={(e) => ctl.updateFlowField('occur', e.target.value)}
                className="h-10 type-mono"
              />
            </label>
            {mode === 'evidence' && (
              <div className="md:col-span-2 flex items-center gap-2 text-[14px] text-muted-foreground">
                <Clock className="size-4 shrink-0" aria-hidden="true"/>
                <span>当前系统时间 <span className="type-mono text-foreground">{formatDemoNowLabel(ctl.cursorTime())}</span></span>
              </div>
            )}

            <div id="billRow" hidden={mode !== 'auth'} className="space-y-2 md:col-span-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="field-label flex-1 min-w-0">
                  <span>分提单</span>
                  <Select value={ctl.flowBill} onValueChange={(v) => ctl.updateFlowField('bill', v)}>
                    <SelectTrigger id="flowBill" data-value={ctl.flowBill} className="h-10 type-mono">
                      <SelectValue/>
                    </SelectTrigger>
                    <SelectContent>
                      {affected.map((bill: any) => (
                        <SelectItem key={bill.billId} value={bill.billId} data-value={bill.billId} className="type-mono">
                          {bill.billId}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                {selectedBillRow && (
                  <div className="inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-secondary/45 px-3 text-[14px] shrink-0 whitespace-nowrap">
                    {selectedBillRow.tone === 'ok' ? (
                      <CheckCircle2 className="size-4 text-[var(--ok)] shrink-0"/>
                    ) : selectedBillRow.tone === 'bad' ? (
                      <AlertTriangle className="size-4 text-[var(--bad)] shrink-0"/>
                    ) : (
                      <MinusCircle className="size-4 text-[var(--warn)] shrink-0"/>
                    )}
                    <span className="text-foreground">{selectedBillRow.status}</span>
                  </div>
                )}
              </div>
              {selectedBillRow?.sourceText && (
                <p className="border-l-2 border-border pl-3 text-[14px] text-muted-foreground leading-6">
                  已有回复：“{selectedBillRow.sourceText}”
                </p>
              )}
            </div>
          </div>

          <label className="field-label">
            <span>人工处理说明</span>
            <Textarea
              id="flowNote"
              maxLength={500}
              value={ctl.flowNote}
              onChange={(e) => ctl.updateFlowField('note', e.target.value)}
              placeholder="写明核对对象、原文依据和仍缺事项（至少 6 字）。"
              className="text-[14px]"
              autoFocus
            />
          </label>

          <label className="flex items-start gap-2.5 rounded-md border border-border bg-background px-3.5 py-2.5 text-[14px] leading-6">
            <Checkbox
              id="flowCheck"
              checked={ctl.flowCheck}
              onCheckedChange={(v) => ctl.updateFlowField('check', v === true)}
              className="mt-1"
            />
            <span id="flowCheckText" className="min-w-0 flex-1">
              {mode === 'execute'
                ? '我已逐票核对授权、报价、舱位和许可。'
                : mode === 'close'
                  ? '我已核对签收单和全部受影响票费用授权。'
                  : '我已核对本案证据，此提交是人工处理记录。'}
            </span>
          </label>

          {mode === 'auth' && (
            <div className="flex items-center gap-2 text-[14px] text-muted-foreground">
              <span>保存后进度</span>
              <span className="type-mono font-semibold text-foreground">客户授权 {flow.fullBills}/{flow.affected}</span>
              <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true"/>
              <span className="type-mono font-semibold text-primary">客户授权 {willIncreaseFull}/{flow.affected}</span>
            </div>
          )}

          {ctl.flowError ? (
            <Alert variant="destructive" className="py-2.5 text-[14px]">
              <AlertTriangle className="size-4 shrink-0 mt-1" aria-hidden="true"/>
              <div id="flowError" aria-live="polite" className="min-w-0 flex-1 break-words text-[14px] leading-6">
                {ctl.flowError}
              </div>
            </Alert>
          ) : (
            <span id="flowError" aria-live="polite"/>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" id="flowCancel" onClick={() => ctl.cancelFlow()}>
              取消
            </Button>
            <Button type="submit" id="flowSubmit" className="cta-primary">
              {flowSubmitText[mode] ?? '提交'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
