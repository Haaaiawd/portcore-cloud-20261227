from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,re

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4199/Case.html'
out=Path(sys.argv[2] if len(sys.argv)>2 else 'research/runs/T005-R04/browser/sameid')
out.mkdir(parents=True,exist_ok=True)
record=[]
errors=[]

def clean(v):
    return re.sub(r'\s+',' ',v).strip()

def run():
    with sync_playwright() as pw:
        try:b=pw.chromium.launch(channel='chrome')
        except Exception:b=pw.chromium.launch()
        page=b.new_page(viewport=dict(width=1440,height=940))
        page.set_default_timeout(5000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append('console '+m.type+': '+m.text) if m.type=='error' else None)
        def check(name,condition,detail=''):
            record.append({'assertion':name,'pass':bool(condition),'detail':detail})
            assert condition,name+' '+detail
        def snap(name):
            data={
                'name':name,'flowState':clean(page.inner_text('#flowState')),
                'owner':clean(page.inner_text('#ownerText')),'blocker':clean(page.inner_text('#blockerText')),
                'phases':clean(page.inner_text('#phaseLine')),'timeline':clean(page.inner_text('#flowTimeline')),
                'overflowOk':page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            }
            fn=out/(name+'.png')
            page.screenshot(path=fn,full_page=True)
            data['screenshot']=str(fn)
            record.append(data)
            return data
        def flow_submit(note,bill=None):
            if bill is not None:page.select_option('#flowBill',bill)
            page.fill('#flowNote',note)
            page.check('#flowCheck')
            page.click('#flowSubmit')
            page.wait_for_timeout(80)
        page.goto(url)
        page.locator('#list button').nth(1).click()
        page.click('#editRoute')
        page.select_option('#check0','false')
        page.select_option('#check1','true')
        page.fill('#reason','船公司明确回复首程未装，码头明确回复重箱已在场内，按 04 分流。')
        page.click('#submitRoute')
        confirmed=snap('sameid-before-injection')
        check('04 manual confirmation established',confirmed['flowState'].startswith('04'),confirmed['flowState'])
        for bill in ['HBL-2436','HBL-2436B']:
            page.click('#authBtn')
            flow_submit(bill+' 客户原话确认同意船期、费用和操作范围，授权当前版本。',bill=bill)
        check('execution action available before same-id correction',page.locator('#executeBtn').is_visible())
        injected=page.evaluate("""()=>{
 const baseAt=cursorTime()
 const at=plusSeconds(baseAt,60)
 const first={caseId:c.id,boxId:c.box,billId:'HBL-2436',source:'船公司',eventId:'H01-POST-DIVERGENT-UI',kind:'REPLY',occurredAt:at,receivedAt:at,payload:{actual:true,question:'H01',answer:false,text:'第一版：船公司称首程仍未装船。'}}
 const second=structuredClone(first)
 second.payload={actual:true,question:'H01',answer:false,text:'第二版异文：船公司仍称首程未装船，但箱态细节已更正。'}
 c.events.push(first,second)
 c.events.sort((a,b)=>stamp(a.receivedAt)-stamp(b.receivedAt))
 let flow=flowFor()
 flow=appendReceipt(flow,first)
 flow=appendReceipt(flow,second)
 setFlow(flow)
 $('range').max=c.events.length-1
 seek(c.events.length-1)
 const p=flowNow()
 return {at,manualStatus:p.manualStatus,stage:p.stage,blockers:p.blockers,conflicts:p.replay.conflicts.map(r=>({eventId:r.eventId,text:r.payload.text,receivedAt:r.receivedAt}))}
}""")
        record.append({'injected':injected})
        check('injected versions both arrive after confirmation',injected['at']>'2026-12-23T12:10:00+08:00',injected['at'])
        check('core projection marks stale in browser',injected['manualStatus']['stale'] is True and injected['manualStatus']['reviewRequired'] is True and injected['manualStatus']['current'] is False,json.dumps(injected['manualStatus'],ensure_ascii=False))
        check('two same-id versions are conflicts',len([x for x in injected['conflicts'] if x['eventId']=='H01-POST-DIVERGENT-UI'])==2,json.dumps(injected['conflicts'],ensure_ascii=False))
        visible=snap('sameid-divergent-visible-blocked')
        check('same-id correction visible as stale signoff','签认需重审' in visible['flowState'],visible['flowState'])
        check('same-id correction visible as blocker','重审' in visible['blocker'],visible['blocker'])
        check('execution action hidden while manual review is required',not page.locator('#executeBtn').is_visible())
        check('next owner requires manual re-review','重审' in visible['owner'],visible['owner'])
        rowset=page.locator('#rows tr').filter(has_text='H01-POST-DIVERGENT-UI')
        check('both same-id rows visible in receipt table',rowset.count()==2,str(rowset.count()))
        check('both same-id rows marked conflict',rowset.filter(has_text='同号冲突').count()==2)
        check('both divergent texts visible in flow timeline','第一版：船公司称首程仍未装船' in visible['timeline'] and '第二版异文：船公司仍称首程未装船' in visible['timeline'],visible['timeline'])
        with page.expect_download() as download:
            page.click('#export')
        data=json.loads(download.value.path().read_text('utf8'))
        (out/'export-BK-2436-sameid-divergent.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
        flow=data['flow']
        check('export exposes stale manual status',flow['manualStatus']['stale'] is True and flow['manualStatus']['reviewRequired'] is True and flow['manual']['current'] is False,json.dumps({k:flow.get(k) for k in ['manual','manualStatus']},ensure_ascii=False)[:600])
        check('export exposes re-review blocker',any('重审' in x for x in flow['blockers']),json.dumps(flow['blockers'],ensure_ascii=False))
        sameid_rows=[x for x in flow['timeline'] if x.get('type')=='receipt' and x.get('eventId')=='H01-POST-DIVERGENT-UI']
        check('export timeline retains both divergent versions',len(sameid_rows)==2 and len({x.get('text') for x in sameid_rows})==2,json.dumps(sameid_rows,ensure_ascii=False))
        check('no horizontal overflow',visible['overflowOk'])
        check('no browser page errors',not errors,str(errors))
        b.close()

try:
    run()
except Exception as exc:
    record.append({'fatal':repr(exc)})
    (out/'sameid-browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
    raise
(out/'sameid-browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
print('same-id divergent browser OK',len([x for x in record if 'assertion' in x]),'assertions',len([x for x in record if 'name' in x]),'snapshots',out)
