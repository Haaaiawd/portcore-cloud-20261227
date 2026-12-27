from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,re

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out=Path(sys.argv[2] if len(sys.argv)>2 else 'research/runs/T005-R02/browser')
out.mkdir(parents=True,exist_ok=True)
record=[]
errors=[]

def clean(v):
    return re.sub(r'\s+',' ',v).strip()

def run():
    with sync_playwright() as pw:
        try:b=pw.chromium.launch(channel='chrome')
        except Exception:b=pw.chromium.launch()
        page=b.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append('console '+m.type+': '+m.text) if m.type=='error' else None)

        def tab(name):
            page.click('#tab-'+name)
            page.wait_for_timeout(40)
        def radix_select(selector,value):
            page.click(selector)
            page.locator('[data-slot="select-item"][data-value="'+value+'"]').first.click()
            page.wait_for_timeout(30)
        def visible_actions():
            ids=['authBtn','executeBtn','receiptBtn','evidenceBtn','pauseBtn','resumeBtn','reassessBtn','closeBtn']
            found=[x for x in ids if page.locator('button#'+x).is_visible()]
            if page.locator('#moreActions').is_visible():
                page.click('#moreActions')
                menu=page.locator('[data-slot="dropdown-menu-content"]')
                menu.wait_for(state='visible')
                for x in ids:
                    if x not in found and page.locator('[role="menuitem"]#'+x).is_visible():
                        found.append(x)
                page.keyboard.press('Escape')
                menu.wait_for(state='hidden')
            return found
        def click_action(action_id):
            direct=page.locator('button#'+action_id)
            if direct.is_visible():
                direct.click()
            else:
                page.click('#moreActions')
                menu=page.locator('[data-slot="dropdown-menu-content"]')
                menu.wait_for(state='visible')
                page.locator('[role="menuitem"]#'+action_id).click()
            page.wait_for_timeout(50)
        def read_exec_grid():
            opened=page.locator('#execDetails').evaluate('el=>el.open')
            if not opened:
                page.click('#execDetails summary')
                page.wait_for_timeout(30)
            text=page.inner_text('#execGrid')
            if not opened:
                page.click('#execDetails summary')
                page.wait_for_timeout(20)
            return text
        def events():
            return page.evaluate("c.events.slice(0,pos+1).map(r=>r.kind+':'+r.eventId+'@'+r.receivedAt)")
        def timeline():
            tab('records')
            items=[clean(x) for x in page.locator('#flowTimeline button').all_inner_texts()]
            tab('process')
            return items
        def timeline_rows():
            tab('records')
            rows=page.evaluate("Array.from(document.querySelectorAll('#flowTimeline button')).map(b=>({id:b.dataset.id,type:b.className.split(' ')[0],text:b.innerText}))")
            tab('process')
            return rows
        def read_cursor():
            return clean(page.inner_text('#count'))
        def snap(name,shot=True,width='desktop'):
            tab('process')
            if shot:
                fn=out/(name+'-'+width+'.png')
                page.screenshot(path=fn,full_page=True)
            else:
                fn=None
            data={
                'name':name,'url':page.url,'heading':clean(page.inner_text('#heading')),
                'state':clean(page.inner_text('#state')),'flowState':clean(page.inner_text('#flowState')),
                'decisionTitle':clean(page.inner_text('#decisionTitle')),'owner':clean(page.inner_text('#ownerText')),
                'blocker':clean(page.inner_text('#blockerText')),'phases':clean(page.inner_text('#phaseLine')),
                'clock':clean(page.inner_text('#clock')),
                'visibleActions':visible_actions(),'events':events(),
                'scrollWidth':page.evaluate('document.documentElement.scrollWidth'),
                'innerWidth':page.evaluate('innerWidth'),
                'overflowOk':page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            }
            if page.locator('#miles').is_visible():
                data['milestones']=[clean(x) for x in page.locator('.mile').all_inner_texts()]
            data['cursor']=read_cursor()
            data['timeline']=timeline()
            if fn is not None:
                data['screenshot']=str(fn)
            record.append(data)
            return data
        def check(name,condition,detail=''):
            record.append({'assertion':name,'pass':bool(condition),'detail':detail})
            assert condition,name+' '+detail
        def reset_demo():
            page.click('#resetDemoBtn')
            page.wait_for_timeout(40)
        def set_demo_clock(val):
            page.fill('#demoClockInput',val)
            page.wait_for_timeout(50)
        def open_case(index):
            case_ids=['BK-2418','BK-2436','BK-2451']
            cid=case_ids[index]
            row=page.locator(f'[data-case-row="{cid}"]')
            if row.get_attribute('data-expanded')!='true':
                page.locator(f'[data-case-toggle="{cid}"]').click()
                page.wait_for_timeout(50)
            tab('process')
        def goto_pos(n):
            page.focus('#range');page.keyboard.press('Home')
            for _ in range(n):page.keyboard.press('ArrowRight')
            page.wait_for_timeout(30)
            tab('process')
        def step_cursor(direction):
            page.click('#prev' if direction=='prev' else '#next')
            page.wait_for_timeout(30)
            tab('process')
        def range_key(key):
            page.focus('#range');page.keyboard.press(key)
            page.wait_for_timeout(30)
            tab('process')
        def flow_submit(note,kind=None,occurred=None,bill=None):
            if kind is not None:radix_select('#flowKind',kind)
            if occurred is not None:page.fill('#flowOccur',occurred)
            if bill is not None:radix_select('#flowBill',bill)
            page.fill('#flowNote',note)
            if page.locator('#flowCheck').get_attribute('aria-checked')!='true':
                page.click('#flowCheck')
            page.click('#flowSubmit')
            page.wait_for_timeout(80)
        def add_evidence(kind,note,occurred):
            click_action('evidenceBtn')
            flow_submit(note,kind=kind,occurred=occurred)
        def cancel_flow():
            if page.locator('#flowForm').is_visible():page.click('#flowCancel')

        # Desktop baseline and 02→03→04→05 progression.
        page.set_viewport_size(dict(width=1440,height=940))
        page.goto(url)
        reset_demo()
        open_case(0)
        check('desktop initial no horizontal overflow',page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        seq=[]
        for n,want in enumerate(['待提箱','已提箱','已进场','已装船']):
            goto_pos(n)
            d=snap('progress-0'+str(n+2),shot=(n in [0,3]))
            seq.append(d['state'])
            check('progression state '+str(n),d['state']==want,d['state'])
        check('02→03→04→05 sequence',seq==['待提箱','已提箱','已进场','已装船'],str(seq))
        check('05 four milestones visible',page.locator('.mile').count()==4)

        # Direct 04 entry: manual triage, execution gate, authorization, receipt and entry to 05.
        open_case(1)
        d=snap('direct04-before',shot=False)
        check('direct entry starts verify',d['state']=='回执待核查' and d['flowState']=='待核实')
        page.click('#editRoute')
        radix_select('#check0','false')
        radix_select('#check1','true')
        page.fill('#reason','船公司明确回复首程未装，码头明确回复重箱已在场内，按 04 分流。')
        page.click('#submitRoute')
        d=snap('direct04-confirmed')
        check('direct 04 confirmed in flow',d['flowState'].startswith('04'),d['flowState'])
        check('original conflict preserved',any('本箱已装上 CORAL SEA' in x for x in d['timeline']) and any('本箱仍在堆场' in x for x in d['timeline']))
        exec_text=read_exec_grid()
        check('H13-H16 observable in 04',all(x in exec_text for x in ['H13–H14','H15–H16']),exec_text)
        # Gate must refuse before complete authorization.
        click_action('executeBtn')
        flow_submit('复核前已检查授权、报价、舱位和许可，当前先验证缺口提示。')
        check('execution blocked before full auth','复核阻断' in page.inner_text('#flowError') and page.locator('#flowForm').is_visible())
        cancel_flow()
        for bill in ['HBL-2436','HBL-2436B']:
            click_action('authBtn')
            flow_submit(bill+' 客户原话确认同意船期、费用和操作范围，授权当前版本。',bill=bill)
        d=snap('direct04-authorized',shot=False)
        check('both bills authorized','客户授权 2/2' in d['phases'],d['phases'])
        click_action('executeBtn')
        flow_submit('两票授权、预算内报价、舱位和四项许可均已逐票核对。')
        check('execution allowed after full auth','执行复核 允许' in clean(page.inner_text('#phaseLine')),clean(page.inner_text('#phaseLine')))
        check('receipt button appears','receiptBtn' in visible_actions())
        click_action('receiptBtn')
        flow_submit('报关行与码头返回同一实际操作号，办理结果与已复核范围一致。')
        d=snap('direct04-execution-receipt')
        check('execution receipt recorded','办理回执 已登记' in d['phases'],d['phases'])
        rows=timeline_rows()
        action_types=[x['type'] for x in rows if x['type']!='receipt']
        check('same-cursor actions keep real append order',action_types==['manual-route','execution-review','manual-authorization','manual-authorization','execution-review','execution-receipt'],str(action_types))
        with page.expect_download() as direct_download:
            page.click('#export')
        direct_data=json.loads(direct_download.value.path().read_text('utf8'))
        (out/'export-BK-2436.json').write_text(json.dumps(direct_data,ensure_ascii=False,indent=2),'utf8')
        export_types=[x.get('type') for x in direct_data['flow']['timeline'] if x.get('type')!='receipt']
        check('export preserves same append order',export_types==action_types,str(export_types))
        add_evidence('LOADED','船公司补传正式装船回执，确认已装上续程船舶。','2026-12-23T12:10')
        d=snap('direct04-enter05')
        check('direct 04 can enter 05 from actual evidence',d['flowState'].startswith('05'),d['flowState'])
        check('stage-changing evidence marks manual signoff stale','签认需重审' in d['flowState'] and '需重审' in d['phases'] and '重审' in d['blocker'],str(d))
        with page.expect_download() as stale_download:
            page.click('#export')
        stale_data=json.loads(stale_download.value.path().read_text('utf8'))
        (out/'export-BK-2436-stale.json').write_text(json.dumps(stale_data,ensure_ascii=False,indent=2),'utf8')
        stale_flow=stale_data['flow']
        check('export exposes stale manual consistently',stale_flow['manual']['current'] is False and stale_flow['manual']['stale'] is True and stale_flow['manualStatus']['reviewRequired'] is True and '重审' in stale_flow['nextOwner'] and any('重审' in x for x in stale_flow['blockers']),json.dumps({k:stale_flow.get(k) for k in ['manual','manualStatus','nextOwner','blockers']},ensure_ascii=False)[:500])
        exec_text_05=read_exec_grid()
        check('H17-H20 observable in 05',all(x in exec_text_05 for x in ['H17–H18','H19–H20']),exec_text_05)
        loaded_rows=len([x for x in d['timeline'] if '装船' in x])
        step_cursor('prev')
        old=snap('direct04-old-cursor',shot=False)
        check('old cursor hides added loaded evidence',len([x for x in old['timeline'] if '装船' in x])<loaded_rows)
        check('old cursor keeps manual signoff current', '签认需重审' not in old['flowState'] and '需重审' not in old['phases'],str(old))
        step_cursor('next')
        for kind,note,occ in [
            ('ARRIVED','目的港代理回执：续程船已到港。','2026-12-23T12:04'),
            ('AVAILABLE','目的港代理回执：箱子已经可提货。','2026-12-23T12:06'),
            ('DELIVERED','派送车队回执：箱子已经送达收货人仓库。','2026-12-23T12:08'),
            ('SIGN','收货人签收凭证已回收，费用结算单随凭证一并核对。','2026-12-23T12:09'),
        ]:
            add_evidence(kind,note,occ)
        click_action('closeBtn')
        flow_submit('已核对签收凭证和两票费用授权，但尚未重审旧签认。')
        check('stale manual blocks closure','结案阻断' in page.inner_text('#flowError') and '重审' in page.inner_text('#flowError') and page.locator('#flowForm').is_visible(),page.inner_text('#flowError'))
        cancel_flow()
        page.click('#editRoute')
        radix_select('#check0','true')
        page.fill('#reason','已重审船公司正式装船回执，确认原 04 签认对应风险已关闭，按已装船事实重签。')
        page.click('#submitRoute')
        d=snap('direct04-manual-reconfirmed',shot=False)
        check('explicit re-confirmation restores manual currency','签认需重审' not in d['flowState'] and '需重审' not in d['phases'],str(d))
        click_action('closeBtn')
        flow_submit('重审完成后，已核对签收凭证、费用结算单和两票费用授权。')
        d=snap('direct04-reconfirmed-closed',shot=False)
        check('closure allowed after explicit re-confirmation',d['flowState'].startswith('已结案') and d['owner']=='已结案',str(d))
        open_case(2)
        open_case(1)
        d=snap('direct04-switch-back',shot=False)
        check('switching cases preserves independent flow',d['flowState'].startswith('已结案'),d['flowState'])
        check('switching cases does not leak other case events',not any('BK-2451' in x or '釜山' in x for x in d['timeline']),' / '.join(d['timeline']))

        # Deadline without receipt, then late-arriving on-time evidence (advance demo clock to 14:00 first).
        set_demo_clock('2026-12-23T14:00')
        open_case(2)
        goto_pos(3)
        d=snap('connection-overdue-unverified')
        check('overdue is verification only','到期无回执' in ''.join(d.get('milestones',[])),str(d.get('milestones')))
        check('overdue does not create missed',not any('接驳失约' in x or '确认失约' in x for x in d['timeline']),str(d['timeline']))
        add_evidence('CONNECT','中转站补传实际接驳回执：12:50 已按时装上续程船。','2026-12-23T12:50')
        d=snap('connection-ontime-late-evidence')
        check('late-arriving on-time evidence continues tracking','按时接驳' in ''.join(d.get('milestones',[])),str(d.get('milestones')))
        check('on-time evidence still has no missed exception',not any('接驳失约' in x for x in d['timeline']))

        # Fresh seeded state via reset: confirmed miss, reassessment, pause/resume and old-time replay.
        page.goto(url)
        reset_demo()
        # At default 12:10, BK-2451 future 14:00 MISSED must not leak
        open_case(2)
        check('future missed does not leak at default 12:10','确认失约' not in ''.join(page.locator('.mile').all_inner_texts()))
        set_demo_clock('2026-12-23T14:00')
        d=snap('connection-missed-before-reassess',shot=False)
        check('fixture confirms missed connection','确认失约' in ''.join(d.get('milestones',[])),str(d.get('milestones')))
        check('reassessment required','reassessBtn' in visible_actions())
        add_evidence('CONNECT','中转站补传实际接驳回执：13:20 迟到装上续程船。','2026-12-23T13:20')
        d=snap('connection-missed-later-connect',shot=False)
        check('later connect does not erase reassessment obligation','reassessBtn' in visible_actions() and '确认失约后需重评' in d['blocker'],str(d))
        add_evidence('CONNECT_PLAN','船公司补传替代接驳计划：计划 16:00 接驳，仅为计划。','2026-12-23T16:00')
        d=snap('connection-missed-replacement-plan',shot=False)
        check('replacement plan does not erase reassessment obligation','reassessBtn' in visible_actions() and '确认失约后需重评' in d['blocker'],str(d))
        click_action('reassessBtn')
        flow_submit('已重评后续班次、逐票交期和客户影响，先保留原案并更新后续方案。')
        d=snap('connection-missed-reassessed')
        check('reassessment clears required blocker','确认失约后需重评' not in d['blocker'],d['blocker'])
        check('miss and reassessment both retained',any('接驳失约' in x for x in d['timeline']) and any('重评' in x for x in d['timeline']))
        click_action('pauseBtn')
        flow_submit('客户要求暂停半天，等待是否改港的书面回复。')
        d=snap('tracking-paused',shot=False)
        check('pause visible','已暂停' in d['flowState'] and 'pauseBtn' not in d['visibleActions'] and 'resumeBtn' in d['visibleActions'],str(d))
        click_action('resumeBtn')
        flow_submit('客户书面要求恢复跟踪，暂停原因已解除。')
        d=snap('tracking-resumed')
        check('resume visible','已暂停' not in d['flowState'] and any('恢复' in x for x in d['timeline']))
        goto_pos(3)
        old=snap('tracking-old-cursor-before-pause',shot=False)
        check('old cursor hides pause and resume',not any('暂停' in x or '恢复' in x for x in old['timeline']),' / '.join(old['timeline']))
        range_key('End')

        # Fresh seeded state via reset: closure refusal, evidence chain, authorization, sign-off closure and export consistency.
        page.goto(url)
        reset_demo()
        set_demo_clock('2026-12-23T13:00')
        open_case(0)
        click_action('closeBtn')
        flow_submit('尝试核对结案，但当前没有签收凭证也没有费用授权。')
        check('closure refuses missing prerequisites','结案阻断' in page.inner_text('#flowError') and page.locator('#flowForm').is_visible(),page.inner_text('#flowError'))
        cancel_flow()
        click_action('authBtn')
        flow_submit('HBL-2418 客户原话确认船期、费用与操作范围，费用授权已核对。',bill='HBL-2418')
        for kind,note,occ in [
            ('CONNECT_PLAN','船公司补传接驳计划：计划 12:10 接驳，仅为计划，不代表实际。','2026-12-23T12:10'),
            ('CONNECT','中转站回执：12:05 已按时装上续程船。','2026-12-23T12:05'),
            ('ARRIVED','目的港代理回执：船舶已经到港。','2026-12-23T12:10'),
            ('AVAILABLE','目的港代理回执：箱子已经可提货。','2026-12-23T12:20'),
            ('DELIVERED','派送车队回执：箱子已经送达收货人仓库。','2026-12-23T12:30'),
            ('SIGN','收货人签收凭证已回收，费用结算单随凭证一并核对。','2026-12-23T12:40'),
        ]:
            add_evidence(kind,note,occ)
        d=snap('closure-ready',shot=False)
        check('all milestones actual before close','按时接驳' in ''.join(d.get('milestones',[])) and not any(('缺计划' in x or '待跟踪' in x or '到期无回执' in x) for x in d.get('milestones',[])),str(d.get('milestones')))
        click_action('closeBtn')
        flow_submit('已核对签收凭证、费用结算单和 HBL-2418 全额费用授权。')
        d=snap('closure-complete')
        check('case closes only after sign and cost authorization',d['flowState'].startswith('已结案') and d['owner']=='已结案',str(d))
        check('close button hidden after closure','closeBtn' not in d['visibleActions'],str(d['visibleActions']))
        range_key('Home')
        old=snap('closure-old-cursor',shot=False)
        check('old cursor replays before closure',not old['flowState'].startswith('已结案') and not any('结案' in x for x in old['timeline']),str(old))
        range_key('End')
        final=snap('closure-final-before-export',shot=False)
        with page.expect_download() as download:
            page.click('#export')
        path=download.value.path()
        data=json.loads(path.read_text('utf8'))
        (out/'export-BK-2418.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
        check('export keeps legacy fields',data.get('version')=='S01-R04' and 'manual' in data and 'receipts' in data)
        check('export flow matches final dom',data.get('flowVersion')=='T005-R01' and data['flow']['closed'] is True and data['flow']['stage']=='CLOSED',json.dumps(data.get('flow',{}),ensure_ascii=False)[:400])
        check('export receipts match visible cursor',len(data['receipts'])==len(final['events']),str((len(data['receipts']),len(final['events']))))

        # Mobile pass: no horizontal overflow, expanded primary action visible, and secondary actions accessible.
        page.goto(url)
        reset_demo()
        page.set_viewport_size(dict(width=390,height=844))
        open_case(0)
        page.wait_for_timeout(80)
        d=snap('mobile-390-flow',width='mobile')
        check('mobile no horizontal overflow',d['overflowOk'],str((d['scrollWidth'],d['innerWidth'])))
        page.locator('#authBtn').scroll_into_view_if_needed()
        auth_box=page.locator('#authBtn').bounding_box()
        check('mobile primary button visible and reachable',auth_box is not None and auth_box['width']>0 and auth_box['height']>0,str(auth_box))
        for btn in ['authBtn','evidenceBtn','pauseBtn','closeBtn']:
            check('mobile key action accessible '+btn,btn in d['visibleActions'],str(d['visibleActions']))
        click_action('pauseBtn')
        check('mobile pause form opens',page.locator('#flowForm').is_visible())
        check('mobile form no horizontal overflow',page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        cancel_flow()

        check('no browser page errors',not errors,str(errors))
        b.close()

try:
    run()
except Exception as exc:
    record.append({'fatal':repr(exc)})
    (out/'browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
    raise
(out/'browser-log.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
print('browser flow OK',len([x for x in record if 'assertion' in x]),'assertions',len([x for x in record if 'name' in x]),'snapshots',out)
