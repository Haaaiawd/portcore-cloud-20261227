"""Read ZIPs without extracting files. Pass plain data only to the project engine."""
import json,sys,zipfile,subprocess
from pathlib import Path
def unique(pairs):
    out={}
    for k,v in pairs:
        if k in out: raise ValueError('重复字段 '+k)
        out[k]=v
    return out
def load(file):
    if Path(file).stat().st_size>2000000:raise ValueError('文件过大')
    with zipfile.ZipFile(file) as z:
        if sorted(z.namelist())!=['review.md','rules.json']:raise ValueError('压缩包根目录仅放 rules.json 和 review.md')
        if any(f.file_size>1000000 for f in z.infolist()):raise ValueError('内容过大')
        doc=json.loads(z.read('rules.json').decode('utf-8-sig'),object_pairs_hook=unique)
        note=z.read('review.md').decode('utf-8-sig').strip()
        if not note:raise ValueError('缺少研究记录')
        return dict(doc=doc,note=note)
if __name__=='__main__':
    if len(sys.argv)!=3:sys.exit('python rules/receive.py 新候选.json PortCore-Rules.zip')
    data=[load(f) for f in sys.argv[2:]]
    sys.exit(subprocess.run(['node','--experimental-strip-types','rules/check.mjs',sys.argv[1]],input=json.dumps(data).encode()).returncode)
