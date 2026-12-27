import type {FormEvent} from 'react'
import type {CaseController} from './controller.ts'
import {flowDescs, flowSubmitText, flowTitles} from './controller.ts'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Textarea} from '@/components/ui/textarea'
import {Checkbox} from '@/components/ui/checkbox'
import {Alert} from '@/components/ui/alert'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

export function FlowDialog({controller: ctl}: {controller: CaseController}) {
  const flow = ctl.flowView()
  const mode = ctl.flowMode
  const evidenceOptions = ctl.evidenceOptions(flow.p.stage)
  const affected = flow.p.bills.filter((bill: any) => bill.affected)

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
            <label id="billRow" hidden={mode !== 'auth'} className="field-label md:col-span-2">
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
            <span id="flowCheckText">
              {mode === 'execute'
                ? '我已逐票核对授权、报价、舱位和许可。'
                : mode === 'close'
                  ? '我已核对签收凭证和全部受影响票费用授权。'
                  : '我已核对本案证据，此提交是人工处理记录。'}
            </span>
          </label>

          {ctl.flowError ? (
            <Alert variant="destructive" className="py-2.5 text-[14px]">
              <span id="flowError" aria-live="polite">{ctl.flowError}</span>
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
