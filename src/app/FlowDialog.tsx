import type {FormEvent} from 'react'
import type {CaseController} from './controller.ts'
import {flowDescs,flowSubmitText,flowTitles} from './controller.ts'
import {Button} from '@/components/ui/button'
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Textarea} from '@/components/ui/textarea'
import {Checkbox} from '@/components/ui/checkbox'
import {Alert} from '@/components/ui/alert'
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select'

export function FlowDialog({controller:ctl}:{controller:CaseController}){
  const flow=ctl.flowView()
  const mode=ctl.flowMode
  const evidenceOptions=ctl.evidenceOptions(flow.p.stage)
  const affected=flow.p.bills.filter((bill:any)=>bill.affected)

  function submit(e:FormEvent){
    e.preventDefault()
    ctl.submitFlow()
  }

  return (
    <Dialog open={ctl.flowOpen} onOpenChange={open=>{if(!open)ctl.cancelFlow()}}>
      <DialogContent showCloseButton={false} className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-xl">
        <form id="flowForm" onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle id="flowFormTitle" className="text-left">{flowTitles[mode]??''}</DialogTitle>
            <DialogDescription id="flowFormDesc" className="text-left leading-5">{flowDescs[mode]??''}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 md:grid-cols-2">
            <label id="kindRow" hidden={mode!=='evidence'} className="field-label">
              <span>回执类型</span>
              <Select value={ctl.flowKind} onValueChange={v=>ctl.updateFlowField('kind',v)}>
                <SelectTrigger id="flowKind" data-value={ctl.flowKind}><SelectValue/></SelectTrigger>
                <SelectContent>
                  {evidenceOptions.map(([value,label])=><SelectItem key={String(value)} value={String(value)} data-value={String(value)}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <label id="occurRow" hidden={mode!=='evidence'} className="field-label">
              <span>业务发生 / 计划截止时间</span>
              <Input type="datetime-local" id="flowOccur" value={ctl.flowOccur} onChange={e=>ctl.updateFlowField('occur',e.target.value)}/>
            </label>
            <label id="billRow" hidden={mode!=='auth'} className="field-label md:col-span-2">
              <span>分提单</span>
              <Select value={ctl.flowBill} onValueChange={v=>ctl.updateFlowField('bill',v)}>
                <SelectTrigger id="flowBill" data-value={ctl.flowBill}><SelectValue/></SelectTrigger>
                <SelectContent>
                  {affected.map((bill:any)=><SelectItem key={bill.billId} value={bill.billId} data-value={bill.billId}>{bill.billId}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
          </div>

          <label className="field-label">
            <span>人工处理说明</span>
            <Textarea id="flowNote" maxLength={500} value={ctl.flowNote} onChange={e=>ctl.updateFlowField('note',e.target.value)} placeholder="写明核对对象、原文依据和仍缺事项（至少 6 字）。" autoFocus/>
          </label>

          <label className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-[13px] leading-5">
            <Checkbox id="flowCheck" checked={ctl.flowCheck} onCheckedChange={v=>ctl.updateFlowField('check',v===true)} className="mt-0.5"/>
            <span id="flowCheckText">{mode==='execute'?'我已逐票核对授权、报价、舱位和许可。':mode==='close'?'我已核对签收凭证和全部受影响票费用授权。':'我已核对本案证据，此提交是人工处理记录。'}</span>
          </label>

          {ctl.flowError?(
            <Alert variant="destructive" className="py-2"><span id="flowError" aria-live="polite">{ctl.flowError}</span></Alert>
          ):<span id="flowError" aria-live="polite"/>}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" id="flowCancel" onClick={()=>ctl.cancelFlow()}>取消</Button>
            <Button type="submit" id="flowSubmit">{flowSubmitText[mode]??'提交'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
