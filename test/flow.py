from pathlib import Path
import xml.etree.ElementTree as ET
import json,re
base=Path(__file__).resolve().parents[1]
diagram=ET.parse(base/'docs/PortCore-Flow.drawio').getroot()
assert len(diagram)==5
pages=[]
for n,page in enumerate(diagram):
    cells=list(page.iter('mxCell'))
    ids={c.get('id') for c in cells}
    assert len(ids)==len(cells)
    pages.append(ids)
    edges=set()
    for c in cells:
        if c.get('parent'):assert c.get('parent') in ids
        if not c.get('edge'):continue
        s,t=c.get('source'),c.get('target')
        assert s!=t and s in ids and t in ids
        if not c.get('id').startswith('pc-'):edges.add((s,t))
    if n not in (1,2):continue
    reply='auth' if n==1 else 'ok'
    for route in [['path0','calc',reply,'run'],['path1']+(['ops'] if n==2 else [])+['calc',reply,'run'],[reply,'wait',reply],[reply]+(['decline'] if n==1 else [])+['retry','ask'],['retry','hold','ask']]:
        assert set(zip(route,route[1:]))<=edges,route
    assert {('needs' if n==1 else 'ask',x) for x in ('path0','path1')}<=edges
tasks=json.loads((base/'rules/tasks.json').read_text('utf8'))
assert len(tasks)==31
for k,t in tasks.items():
    for ref in t['reference'].split(' ·')[0].split(' / '):
        if ref.startswith('0'):
            n,ref=ref.split(' ');span=n.split('–');indices=range(int(span[0])-1,int(span[-1]))
        for i in indices:assert ref in pages[i],(k,i+1,ref)
brief=(base/'rules/PortCore-Rulebook.md').read_text('utf8')
assert re.findall(r'^### (\w+) ',brief,re.M)==list(tasks)
assert json.dumps(brief,ensure_ascii=False).replace('<','\\u003c') in (base/'rules/PortCore-Tasks.html').read_text('utf8')
print('OK 5 pages, 02/03 routes, 31 task references, HTML and Markdown')
for page in diagram:
    index={c.get('id'):c for c in page.iter('mxCell')}
    assert index['pc-agent-name'].get('value')=='AI 智能体'
    assert 'dashed=1;' in index['pc-agent'].get('style')
    for j in range(6):
        assert index['pc-key'+str(j)].get('parent')==('pc-agent' if j<4 else 'pc-layer')
    for key in index:
        if key.endswith('-program'):
            prefix=key[:-7]
            assert index[prefix+'prog-tag'].get('value')=='程序'
            assert float(index[key].find('mxGeometry').get('y'))<float(index[prefix+'action'].find('mxGeometry').get('y'))
print('OK one agent, four capabilities, program and people, mixed rows')
