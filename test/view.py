from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

def radix_select(page,selector,value):
    page.click(selector)
    page.locator('[data-slot="select-item"][data-value="'+value+'"]').first.click()
    page.wait_for_timeout(30)

with sync_playwright() as p:
    try:
        b=p.chromium.launch(channel="chrome")
    except Exception:
        b=p.chromium.launch()
    page=b.new_page()
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))

    def tab(name):
        page.click('#tab-'+name)
        page.wait_for_timeout(40)
    def read(sel):
        return page.inner_text(sel)
    def select_value(sel):
        return page.locator(sel).get_attribute('data-value')
    def expand_case(case_id):
        row=page.locator(f'[data-case-row="{case_id}"]')
        if row.get_attribute('data-expanded')!='true':
            page.locator(f'[data-case-toggle="{case_id}"]').click()
            page.wait_for_timeout(60)
    def set_find(text):
        tab('evidence')
        page.fill('#find',text)
    def show_records():
        tab('records')
    def assert_min_font_14():
        bad=page.evaluate("""() => {
            const out=[];
            const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
            const seen=new Set();
            while(w.nextNode()){
                const n=w.currentNode;
                if(!n.nodeValue||!n.nodeValue.trim())continue;
                const el=n.parentElement;
                if(!el||seen.has(el)||el.closest('.sr-only'))continue;
                seen.add(el);
                const cs=getComputedStyle(el);
                if(cs.display==='none'||cs.visibility==='hidden'||parseFloat(cs.opacity)===0)continue;
                const r=el.getBoundingClientRect();
                if(r.width===0||r.height===0)continue;
                const fs=parseFloat(cs.fontSize);
                if(fs<13.99)out.push(el.tagName+':'+fs+':'+n.nodeValue.trim().slice(0,20));
            }
            return out;
        }""")
        assert not bad,f'Visible text < 14px: {bad[:5]}'
    def assert_primary_cta(sel):
        style=page.evaluate("""(s) => {
            const el=document.querySelector(s);
            if(!el)return null;
            const cs=getComputedStyle(el);
            return {bg:cs.backgroundColor,color:cs.color};
        }""",sel)
        assert style=={'bg':'rgb(24, 54, 82)','color':'rgb(255, 255, 255)'},f'Primary CTA {sel} style mismatch: {style}'

    for w in [1440,1024,390]:
        page.set_viewport_size(dict(width=w,height=940))
        page.goto((Path(__file__).resolve().parents[1]/'dist/Case.html').as_uri())
        page.click('#resetDemoBtn')
        page.wait_for_timeout(40)
        assert '港序' not in page.title() and '港序' not in page.inner_text('body'), 'visible product name regression'

        # Default MSC-style case list: all 3 rows collapsed, BK-2436 shows both HBL-2436 and HBL-2436B.
        assert page.locator('[data-case-row]').count()==3
        assert page.locator('[data-expanded="true"]').count()==0
        bk2436_row_text=read('[data-case-row="BK-2436"]')
        assert 'HBL-2436' in bk2436_row_text and 'HBL-2436B' in bk2436_row_text and 'PCOU 362436 2' in bk2436_row_text
        assert_min_font_14()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

        # Expand ONLY BK-2436 into OOCL single-axis vertical timeline.
        expand_case('BK-2436')
        assert page.locator('[data-expanded="true"]').count()==1
        assert page.locator('#ooclTimeline .oocl-axis-row').count()>=5 and page.locator('#compare button').count()==2
        assert page.locator('#ooclTimeline [data-node="anomaly-conflict"]').count()==1
        assert page.locator('#ooclTimeline [data-node="human-gate"]').count()==1
        assert_primary_cta('#editRoute')
        assert_min_font_14()
        page.locator('#ooclTimeline [data-node="anomaly-conflict"]').click()
        assert page.locator('#nodeInspector').is_visible() and 'RC-2436-03' in read('#nodeInspector')
        assert '发生时间' in read('#nodeInspector') and '接收时间' in read('#nodeInspector')
        assert page.locator('#nodeInspector [data-field="occurredAt"]').count()>=2
        assert page.locator('#nodeInspector [data-field="receivedAt"]').count()>=2
        assert_min_font_14()
        page.keyboard.press('Escape')
        assert not page.locator('#nodeInspector').is_visible()

        # Demo clock defaults to 12:10 -> BK-2418 hides 13:00 duplicate and BK-2451 hides 13:30/14:00
        assert page.input_value('#demoClockInput')=='2026-12-23T12:10'
        page.fill('#demoClockInput','2026-12-23T14:00')
        page.wait_for_timeout(60)

        # BK-2418 latest state, evidence count, search, sorting and filter behavior (at 14:00).
        expand_case('BK-2418')
        assert page.locator('[data-expanded="true"]').count()==1
        assert read('#state')=='已装船'
        assert_primary_cta('#authBtn')
        assert_min_font_14()
        if len(sys.argv)>1 and w==1440:page.screenshot(path=sys.argv[1],full_page=True)
        tab('evidence')
        assert '5 条' in read('#total')
        assert_min_font_14()
        page.locator('.series').nth(4).click()
        assert '补入历史' in read('#detail')
        set_find('RC-2418-04')
        show_records()
        assert page.locator('#rows tr').count()==2
        set_find('没有这条消息')
        show_records()
        assert '没有匹配' in read('#rows')
        set_find('')
        show_records()
        page.click('#order')
        assert '发生时间' in read('#order')
        page.click('#order')
        if w>910:
            tab('evidence')
            page.locator('#filters button').nth(1).click()
            show_records()
            assert page.locator('#rows tr').count()==1
            tab('evidence')
            page.locator('#filters button').first.click()

        # Confirm the already-supported 05 route, then verify historical cursor replay.
        tab('process')
        page.click('#editRoute')
        assert select_value('#check0')=='true'
        page.click('#submitRoute')
        assert '05' in read('#decisionTitle')
        tab('evidence')
        page.click('#prev')
        assert '补入历史' in read('#detail')
        tab('process')
        assert read('#state')=='已装船'
        show_records()
        page.locator('#rows tr').filter(has_text='订舱确认').first.locator('button').click()
        page.wait_for_timeout(60)
        tab('process')
        assert read('#state')=='已装船'
        tab('evidence')
        assert '尚未提箱' in read('#detail')
        page.focus('#range');page.keyboard.press('Home')
        page.wait_for_timeout(60)
        tab('process')
        assert read('#state')=='待提箱' and '待提箱' in read('#list .active')

        # Incomplete responsibility evidence must not allow a false 02/03/04 manual route.
        page.click('#editRoute')
        assert [select_value('#check'+str(j)) for j in range(3)]==['false']*3
        page.fill('#reason','尝试在缺少责任方核实证据时确认分流。')
        page.click('#submitRoute')
        assert '人工分流证据无效' in read('#routeResult')
        assert page.locator('#routeForm').is_visible()
        page.click('#cancelRoute')
        page.focus('#range')
        page.keyboard.press('ArrowRight')
        page.wait_for_timeout(60)
        assert read('#state')=='已提箱'
        assert '待确认' in read('#decisionTitle')
        page.click('#editRoute')
        page.fill('#reason','尝试在缺少责任方核实证据时确认进场分流。')
        page.click('#submitRoute')
        assert '人工分流证据无效' in read('#routeResult')
        assert page.locator('#routeForm').is_visible()
        page.click('#cancelRoute')
        page.click('#next')
        assert read('#state')=='已进场'
        show_records()
        assert '装船' not in read('#rows')

        # BK-2436 conflict pair, pending verification, correction to 04, export and cursor consistency.
        expand_case('BK-2436')
        tab('process')
        page.wait_for_timeout(60)
        if len(sys.argv)>2 and w==390:page.screenshot(path=sys.argv[2],full_page=True)
        assert read('#state')=='回执待核查'
        tab('evidence')
        assert page.locator('.evidence').count()==1
        show_records()
        page.locator('#rows tr').filter(has_text='RC-2436-03').first.click()
        page.wait_for_timeout(60)
        assert page.locator('.evidence').count()==2
        tab('process')
        page.click('#editRoute')
        assert page.is_disabled('#submitRoute')
        page.fill('#reason','请船公司确认首程装船情况')
        page.click('#submitRoute')
        assert '待核实' in read('#decisionTitle')
        page.click('#editRoute')
        radix_select(page,'#check0','false')
        radix_select(page,'#check1','true')
        assert page.input_value('#reason')==''
        page.fill('#reason','')
        assert page.is_disabled('#submitRoute')
        page.fill('#reason','船司确认未装，场站确认已进场')
        page.click('#submitRoute')
        assert page.locator('#compare button').count()==0
        assert '04' in read('#decisionTitle') and '报关行' in read('#action')
        assert read('#state')=='回执待核查'
        show_records()
        page.click('#history summary')
        with page.expect_download() as download:
            page.click('#history button')
        import json
        data=json.loads(download.value.path().read_text('utf8'))
        assert len(data['manual'])==2 and len(data['receipts'])==6
        assert data['manual'][-1]['path']==[False, True]
        if len(sys.argv)>3 and w==1440:
            Path(sys.argv[3]).write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
        page.click('#prev')
        tab('process')
        assert '待确认' in read('#decisionTitle')
        assert read('#state')=='回执待核查'
        page.click('#next')
        tab('process')
        assert '04' in read('#decisionTitle')
        page.click('#editRoute')
        page.click('#cancelRoute')

        # BK-2451 keeps the missed-connection warning; replay play/pause returns to the first cursor.
        expand_case('BK-2451')
        tab('process')
        page.wait_for_timeout(60)
        assert '待确认' in read('#decisionTitle')
        assert read('#state')=='接驳失约' and '替代' in read('#action')
        assert_primary_cta('#reassessBtn')
        assert_min_font_14()
        page.click('#play');page.click('#play')
        assert read('#state')=='已进场'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(w,'OK')
    assert not errors,errors
    b.close()
