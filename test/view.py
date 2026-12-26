from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    try:
        b=p.chromium.launch(channel="chrome")
    except Exception:
        b=p.chromium.launch()
    page=b.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    for w in [1440,1024,390]:
        page.set_viewport_size(dict(width=w,height=940))
        page.goto((Path(__file__).resolve().parents[1]/'dist/Case.html').as_uri())
        page.set_default_timeout(2500)
        read=page.inner_text
        assert page.locator('#legs button').count()==5 and page.locator('#compare button').count()==2
        page.locator('#list button').first.click()
        assert read('#state')=='已装船' and '5 条' in read('#total')
        if len(sys.argv)>1 and w==1440:page.screenshot(path=sys.argv[1],full_page=True)
        page.locator('.series').nth(4).click()
        assert '补入历史' in read('#detail')
        page.fill('#find','RC-2418-04')
        assert page.locator('#rows tr').count()==2
        page.fill('#find','没有这条消息')
        assert '没有匹配' in read('#rows')
        page.fill('#find','')
        page.click('#order')
        assert '发生时间' in read('#order')
        page.click('#order')
        if w>910:
            page.locator('#filters button').nth(1).click()
            assert page.locator('#rows tr').count()==1
            page.locator('#filters button').first.click()
        page.click('#editRoute')
        assert page.input_value('#check0')=='true'
        page.click('#submitRoute')
        assert '05' in read('#decisionTitle')
        page.click('#prev')
        assert '补入历史' in read('#detail') and read('#state')=='已装船'
        page.locator('#rows button').last.click()
        assert read('#state')=='已装船' and '尚未提箱' in read('#detail')
        page.focus('#range');page.keyboard.press('Home')
        page.click('#editRoute')
        assert [page.input_value('#check'+str(j)) for j in range(3)]==['false']*3
        page.fill('#reason','尝试在缺少责任方核实证据时确认分流。')
        page.click('#submitRoute')
        assert '人工分流证据无效' in read('#routeResult')
        assert page.locator('#routeForm').is_visible()
        page.click('#cancelRoute')
        page.focus('#range')
        assert read('#state')=='待提箱' and '待提箱' in read('#list .active')
        page.keyboard.press('ArrowRight')
        assert read('#state')=='已提箱'
        assert '待确认' in read('#decisionTitle')
        page.click('#editRoute')
        page.fill('#reason','尝试在缺少责任方核实证据时确认进场分流。')
        page.click('#submitRoute')
        assert '人工分流证据无效' in read('#routeResult')
        assert page.locator('#routeForm').is_visible()
        page.click('#cancelRoute')
        page.click('#next')
        assert read('#state')=='已进场' and '装船' not in read('#rows')
        page.locator('#list button').nth(1).click()
        if len(sys.argv)>2 and w==390:page.screenshot(path=sys.argv[2],full_page=True)
        assert read('#state')=='回执待核查' and page.locator('.evidence').count()==1
        page.locator('#rows tr').filter(has_text='RC-2436-03').first.click()
        assert page.locator('.evidence').count()==2
        page.click('#editRoute')
        assert page.is_disabled('#submitRoute')
        page.fill('#reason','请船公司确认首程装船情况')
        page.click('#submitRoute')
        assert '待核实' in read('#decisionTitle')
        page.click('#editRoute')
        page.select_option('#check0','false')
        page.select_option('#check1','true')
        assert page.input_value('#reason')==''
        page.fill('#reason','')
        assert page.is_disabled('#submitRoute')
        page.fill('#reason','船司确认未装，场站确认已进场')
        page.click('#submitRoute')
        assert page.locator('#compare button').count()==0
        assert '04' in read('#decisionTitle') and '报关行' in read('#action')
        assert read('#state')=='回执待核查'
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
        assert '待确认' in read('#decisionTitle')
        assert read('#state')=='回执待核查'
        page.click('#next')
        assert '04' in read('#decisionTitle')
        page.click('#editRoute')
        page.click('#cancelRoute')
        page.locator('#list button').last.click()
        assert '待确认' in read('#decisionTitle')
        assert read('#state')=='接驳失约' and '替代' in read('#action')
        page.click('#play');page.click('#play')
        assert read('#state')=='已进场'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(w,'OK')
    assert not errors,errors
    b.close()
