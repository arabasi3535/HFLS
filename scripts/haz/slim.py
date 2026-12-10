# 위험물시설 기준 자료 마무리 — /tmp/hzw/linked.json → public/docs/haz/haz.json
import json, sys
d = json.load(open('/tmp/hzw/linked.json'))
def slim(n):
    if n.get('k') == 'img':
        return {'k': 'img', 'src': n['src'], 'w': n['w'], 'h': n['h'], 'alt': n['alt']}
    o = {}
    for k in ('id', 'm', 'h', 't'):
        if n.get(k): o[k] = n[k]
    if n.get('ts'): o['t'] = n['ts']
    if n.get('hs'): o['h'] = n['hs']
    if n.get('rev'): o['rev'] = n['rev']
    if n.get('c'): o['c'] = [slim(c) for c in n['c']]
    return o
out = [{'no': int(k), 'title': d[k]['title'], 'rev': d[k]['rev'], 'c': slim(d[k]['root']).get('c', [])} for k in sorted(d, key=int)]
open(sys.argv[1] if len(sys.argv) > 1 else 'public/docs/haz/haz.json', 'w').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
