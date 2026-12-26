from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,re,hashlib
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4199/'
out=Path(sys.argv[2] if len(sys.argv)>2 else '/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-keeper-r3-run/browser/independent')
out.mkdir(parents=True,exist_ok=True)
record=[]
errors=[]

def clean(v): return re.sub(r'\s+',' ',v).strip()
def run():
    with sync_playwright() as pw:
        try: browser=pw.chromium.launch(channel='chrome',headless=True)
        except Exception: browser=pw.chromium.launch(headless=True)
        page=browser.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append('console '+m.type+': '+m.text) if m.type=='error' else None)
        def check(name,condition,detail=''):
            record.append({'assertion':name,'pass':bool(condition),'detail':detail})
            assert condition,name+' '+detail
        def snap(name,shot=True):
            data={
              'name':name,
              'state':clean(page.inner_text('#state')),
              'flowState':clean(page.inner_text('#flowState')),
              'owner':clean(page.inner_text('#ownerText')),
              'blocker':clean(page.inner_text('#blockerText')),
              'phases':clean(page.inner_text('#phaseLine')),
              'timeline':[clean(x) for x in page.locator('#flowTimeline button').all_inner_texts()],
              'actions':[x for x in ['authBtn','executeBtn','receiptBtn','evidenceBtn','pauseBtn','resumeBtn','reassessBtn','closeBtn'] if page.locator('#'+x).is_visible()],
              'scrollWidth':page.evaluate('document.documentElement.scrollWidth'),
              'innerWidth':page.evaluate('innerWidth'),
              'overflowOk':page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            }
            if page.locator('#miles').is_visible(): data['milestones']=[clean(x) for x in page.locator('.mile').all_inner_texts()]
            if shot:
                fn=out/(name+'.png');page.screenshot(path=fn,full_page=True);data['screenshot']=str(fn)
            record.append(data)
            return data
        def open_case(i):
            page.locator('#list button').nth(i).click();page.wait_for_timeout(80)
        def end_cursor():
            page.focus('#range');page.keyboard.press('End');page.wait_for_timeout(50)
        def submit(note,kind=None,occurred=None,bill=None):
            if kind is not None: page.select_option('#flowKind',kind)
            if occurred is not None: page.fill('#flowOccur',occurred)
            if bill is not None: page.select_option('#flowBill',bill)
            page.fill('#flowNote',note)
            page.check('#flowCheck')
            page.click('#flowSubmit')
            page.wait_for_timeout(100)
        def cancel():
            if page.locator('#flowForm').is_visible(): page.click('#flowCancel');page.wait_for_timeout(30)
        def add_evidence(kind,note,occurred):
            page.click('#evidenceBtn');submit(note,kind=kind,occurred=occurred)
        def action_types_dom():
            return page.evaluate("Array.from(document.querySelectorAll('#flowTimeline button')).map(b=>b.className.split(' ')[0]).filter(x=>x!=='receipt')")

        page.set_viewport_size(dict(width=1440,height=940))
        page.goto(url,wait_until='networkidle')
        open_case(1)
        d=snap('r3-direct04-initial')
        check('desktop initial has no horizontal overflow',d['overflowOk'],str((d['scrollWidth'],d['innerWidth'])))
        check('direct-entry fixture begins in verification',d['state']=='回执待核查' and d['flowState']=='待核实',str(d))
        page.click('#editRoute')
        page.select_option('#check0','false')
        page.select_option('#check1','true')
        page.fill('#reason','独立复核：船公司明确未装，码头明确已进场，按 04 签认。')
        page.click('#submitRoute')
        d=snap('r3-direct04-confirmed')
        check('manual confirmation enters 04',d['flowState'].startswith('04'),d['flowState'])
        check('conflicting source receipts remain visible',any('本箱已装上 CORAL SEA' in x for x in d['timeline']) and any('本箱仍在堆场' in x for x in d['timeline']))
        page.click('#executeBtn')
        submit('独立复核：先验证授权未齐时办理复核必须阻断。')
        check('execution review is blocked before complete authorization','复核阻断' in page.inner_text('#flowError'),page.inner_text('#flowError'))
        cancel()
        for bill in ['HBL-2436','HBL-2436B']:
            page.click('#authBtn')
            submit(bill+' 独立复核：客户已同意船期、费用和操作范围。',bill=bill)
        d=snap('r3-direct04-authorized',shot=False)
        check('both affected bills show authorized','客户授权 2/2' in d['phases'],d['phases'])
        page.click('#executeBtn')
        submit('独立复核：两票授权、报价、舱位与许可已核对。')
        check('execution review allowed after complete authorization','执行复核 允许' in page.inner_text('#phaseLine'),page.inner_text('#phaseLine'))
        check('receipt action becomes available',page.locator('#receiptBtn').is_visible())
        page.click('#receiptBtn')
        submit('独立复核：办理回执与已复核操作号、范围一致。')
        d=snap('r3-direct04-execution-receipt')
        expected=['manual-route','execution-review','manual-authorization','manual-authorization','execution-review','execution-receipt']
        check('DOM action order matches real append order',action_types_dom()==expected,str(action_types_dom()))
        with page.expect_download() as dl:
            page.click('#export')
        direct_export=json.loads(dl.value.path().read_text('utf8'))
        (out/'export-direct04.json').write_text(json.dumps(direct_export,ensure_ascii=False,indent=2),'utf8')
        export_types=[x.get('type') for x in direct_export['flow']['timeline'] if x.get('type')!='receipt']
        check('export action order matches DOM append order',export_types==expected,str(export_types))
        add_evidence('LOADED','独立复核：船公司补传正式装船回执。','2026-12-23T12:10')
        d=snap('r3-direct04-enter05')
        check('actual LOADED evidence moves direct 04 into 05',d['flowState'].startswith('05'),d['flowState'])
        check('stage-changing evidence visibly requires signoff review','签认需重审' in d['flowState'] and '重审' in d['blocker'],str(d))
        check('desktop 05 has no horizontal overflow',d['overflowOk'],str((d['scrollWidth'],d['innerWidth'])))
        page.click('#prev');page.wait_for_timeout(60)
        old=snap('r3-direct04-old-cursor',shot=False)
        check('old cursor keeps pre-LOADED signoff current','签认需重审' not in old['flowState'] and '重审' not in old['blocker'],str(old))
        end_cursor()

        # Independent missed-connection close precondition path.
        page.goto(url,wait_until='networkidle')
        open_case(2)
        end_cursor()
        d=snap('r3-missed-initial')
        check('missed connection is visible in 05',d['flowState'].startswith('05') and '确认失约' in ''.join(d.get('milestones',[])),str(d))
        check('reassessment action is visible before reassessment','reassessBtn' in d['actions'],str(d['actions']))
        page.click('#authBtn')
        submit('HBL-2451 独立复核：客户已同意船期、费用和操作范围。',bill='HBL-2451')
        add_evidence('CONNECT','独立复核：中转站补传迟到接驳回执。','2026-12-23T13:20')
        d=snap('r3-missed-later-connect',shot=False)
        check('later CONNECT does not erase reassessment obligation','确认失约后需重评' in d['blocker'] and 'reassessBtn' in d['actions'],str(d))
        add_evidence('ARRIVED','独立复核：目的港代理确认到港。','2026-12-23T13:40')
        add_evidence('AVAILABLE','独立复核：目的港代理确认可提货。','2026-12-23T13:45')
        add_evidence('DELIVERED','独立复核：派送车队确认送达。','2026-12-23T13:50')
        add_evidence('SIGN','独立复核：收货人签收凭证与费用结算单已回收。','2026-12-23T13:55')
        d=snap('r3-missed-close-ready')
        check('sign evidence is present before close attempt','签收' in ''.join(d['timeline']),str(d['timeline'][-4:]))
        page.click('#closeBtn')
        submit('独立复核：签收与费用授权已核对，但失约尚未重评。')
        error=page.inner_text('#flowError')
        d=snap('r3-missed-close-denied')
        check('close denied while reassessment is required','结案阻断' in error and '确认失约后需重评后续方案' in error,error)
        check('denied close remains stage 05 and not closed',d['flowState'].startswith('05') and not d['flowState'].startswith('已结案'),d['flowState'])
        check('close form remains open after denial',page.locator('#flowForm').is_visible())
        cancel()
        page.click('#reassessBtn')
        submit('独立复核：已重评后续班次、逐票交期和客户影响。')
        d=snap('r3-missed-reassessed')
        check('reassessment clears the reassessment blocker','确认失约后需重评' not in d['blocker'],d['blocker'])
        check('reassessment does not auto-close the denied close',d['flowState'].startswith('05') and not d['flowState'].startswith('已结案'),d['flowState'])
        page.click('#closeBtn')
        submit('独立复核：失约重评、签收凭证和费用授权均已核对。')
        d=snap('r3-missed-closed')
        check('close allowed after explicit reassessment and complete evidence',d['flowState'].startswith('已结案') and d['owner']=='已结案',str(d))
        check('close button hidden after closure','closeBtn' not in d['actions'],str(d['actions']))
        timeline_text=' / '.join(d['timeline'])
        check('timeline retains missed then reassessment then close order',timeline_text.find('接驳失约')<timeline_text.find('重评')<timeline_text.rfind('结案'),timeline_text)
        with page.expect_download() as dl2:
            page.click('#export')
        close_export=json.loads(dl2.value.path().read_text('utf8'))
        (out/'export-missed-closed.json').write_text(json.dumps(close_export,ensure_ascii=False,indent=2),'utf8')
        check('export agrees case is CLOSED',close_export['flow']['closed'] is True and close_export['flow']['stage']=='CLOSED',json.dumps({k:close_export['flow'].get(k) for k in ['stage','closed','nextOwner','blockers']},ensure_ascii=False))
        check('export has no reassessment blocker after close',not any('重评' in x for x in close_export['flow']['blockers']),str(close_export['flow']['blockers']))

        page.goto(url,wait_until='networkidle')
        page.set_viewport_size(dict(width=390,height=844))
        open_case(2)
        end_cursor()
        d=snap('r3-mobile-390')
        check('mobile 390 has no horizontal overflow',d['overflowOk'],str((d['scrollWidth'],d['innerWidth'])))
        check('mobile key flow actions remain visible','evidenceBtn' in d['actions'] and 'closeBtn' in d['actions'],str(d['actions']))
        check('no browser console or page errors',not errors,str(errors))
        browser.close()
try:
    run()
except Exception as exc:
    record.append({'fatal':repr(exc)})
    (out/'browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
    raise
(out/'browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
assertions=[x for x in record if 'assertion' in x]
snaps=[x for x in record if 'name' in x]
summary={'assertionsTotal':len(assertions),'assertionsPassed':len([x for x in assertions if x.get('pass')]),'assertionsFailed':[x for x in assertions if not x.get('pass')],'snapshots':len(snaps),'overflowBad':[x['name'] for x in snaps if x.get('overflowOk') is False]}
(out/'browser-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),'utf8')
print(json.dumps(summary,ensure_ascii=False))
