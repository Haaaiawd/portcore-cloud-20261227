from pathlib import Path
import subprocess, tempfile, json, zipfile, shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
def run(*args,ok=True):
    r=subprocess.run(args,cwd=base,capture_output=True)
    assert (r.returncode==0)==ok,(args,r.stderr.decode('utf8','replace'))
    return r.stdout.decode('utf8')
with tempfile.TemporaryDirectory(dir=root) as temp,sync_playwright() as pw:
    base=Path(temp)
    for name in ['rules','src','fixtures']:shutil.copytree(root/name,base/name)
    (base/'build.mjs').write_text((root/'build.mjs').read_text('utf8').replace("'node_modules/","'../node_modules/"),'utf8')
    run('node','rules/render.mjs')
    assert (base/'rules/PortCore-Tasks.html').read_bytes()==(root/'rules/PortCore-Tasks.html').read_bytes()
    try:b=pw.chromium.launch(channel='chrome')
    except Exception:b=pw.chromium.launch()
    p=b.new_page()
    p.set_default_timeout(3000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((base/'rules/PortCore-Tasks.html').as_uri())
    for w in [390,1024,1440]:
        p.set_viewport_size(dict(width=w,height=900))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.locator('details').count()==6
    assert p.locator('details div').count()==31
    with p.expect_download() as a:p.click('#file')
    a.value.save_as(base/'brief.md')
    assert (base/'brief.md').read_text('utf8').count('### ')==31
    assert (base/'brief.md').read_text('utf8')==(base/'rules/PortCore-Rulebook.md').read_text('utf8')
    tasks=json.loads((base/'rules/tasks.json').read_text('utf8'))
    def pack(g,variant='',bad=False):
        rules=[]
        for i in tasks:
            if i[0] not in g:continue
            rule=dict(id=i,all=['证据一致'],any=['凭证甲','凭证乙'],hold='暂停'+variant,resume='补回执')
            rule['tests']=[dict(facts={'证据一致':v,'凭证乙':True},expected=e) for v,e in [(True,'READY'),(False,'STOP'),(None,'CHECK')]]
            rule['tests']+=[dict(facts={'证据一致':True,'凭证甲':False,'凭证乙':False},expected='STOP')]
            if bad:rule['tests'][1]['expected']='READY'
            rules.append(rule)
        f=g+variant+'.zip'
        with zipfile.ZipFile(base/f,'w') as z:
            z.writestr('rules.json',json.dumps(dict(schema='PortCore.rules.v2',owner='模拟',rules=rules)))
            z.writestr('review.md','测试用')
        return f
    rec=['python','rules/receive.py','test.json']
    run(*rec,pack('A'),pack('A','2'),ok=False)
    run(*rec,pack('ABCDEG','3',True),ok=False)
    with zipfile.ZipFile(base/'bad.zip','w') as z:z.writestr('../test','x')
    run(*rec,'bad.zip',ok=False)
    run(*rec,pack('AG'),ok=False)
    h=run(*rec,pack('ABCDEG')).split()[-1]
    assert len(h)==64
    run('node','build.mjs')
    case=base/'dist/Case.html'
    original=case.read_bytes()
    tool=['node','--experimental-strip-types']
    params=['test.json',h,'模拟复核']
    run(*tool,'rules/activate.mjs',*params)
    assert len(json.loads((base/('dist/approved-'+h+'.json')).read_text('utf8'))['rules'])==31
    run(*tool,'build.mjs',*params)
    assert original==case.read_bytes()
    def radix_select(selector,value):
        p.click(selector)
        p.locator('[data-slot="select-item"][data-value="'+value+'"]').first.click()
        p.wait_for_timeout(30)
    p.goto((base/('dist/Case-'+h+'.html')).as_uri())
    p.locator('#list button').first.click()
    p.click('#editRoute')
    assert p.is_disabled('#submitRoute')
    radix_select('[data-fact="证据一致"]','Y')
    radix_select('[data-fact="凭证乙"]','Y')
    assert p.is_enabled('#submitRoute')
    radix_select('[data-fact="证据一致"]','N')
    assert p.is_disabled('#submitRoute')
    radix_select('[data-fact="证据一致"]','Y')
    p.click('#submitRoute')
    assert '05' in p.inner_text('#decisionTitle')
    assert p.evaluate('journal.at(-1).policy.hash')==h
    candidate=base/'test.json'
    candidate.write_text(candidate.read_text('utf8').replace('测试用','改后'),'utf8')
    run(*tool,'build.mjs',*params,ok=False)
    assert not errors,errors
    b.close()
    print('31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK')
