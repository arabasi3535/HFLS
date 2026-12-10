import re, json, sys, os, subprocess
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from rows import rows
from PIL import Image

ROM = ['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ','Ⅸ','Ⅹ','Ⅹ의2','Ⅹ의3','Ⅹ의4','Ⅺ','Ⅻ','ⅩⅢ','ⅩⅣ','ⅩⅤ','ⅩⅥ','ⅩⅦ','ⅩⅧ','ⅩⅨ','ⅩⅩ']
HAN = list('가나다라마바사아자차카타파하') + list('거너더러머버서어저처커터퍼허')
ROMRE = '(?:Ⅹ의[2-4]|Ⅹ[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ])'
NL = r"(?![․·ㆍᆞ,~∼의과와에을를은는이가])(?!\s*(?:내지|부터|및\s|까지))"
MK = [  # (level, regex, seq)
    (1, re.compile(r'^(%s)\.' % ROMRE + NL + r'\s*'), ROM),
    (2, re.compile(r'^(\d+)\.(?!\d)' + NL + r'\s*'), None),
    (3, re.compile(r'^([가-힣])\.' + NL + r'\s*'), HAN),
    (4, re.compile(r'^(\d+)\)' + NL + r'\s*'), None),
    (5, re.compile(r'^([가-힣])\)' + NL + r'\s*'), HAN),
    (6, re.compile(r'^\((\d+)\)' + NL + r'\s*'), None),
    (7, re.compile(r'^\(([가-힣])\)' + NL + r'\s*'), HAN),
]
def idx(seq, v):
    if seq is None: return int(v) - 1
    return seq.index(v) if v in seq else -999

def rowtext(r):
    return ' '.join(w[4] for w in r['ws'])

TABGAP = 14
def build(no, pdf, imgdir, scale=2):
    R = rows(pdf)
    # ---- 그래픽·표 영역 ----
    seeds = []
    first = next((i for i, r in enumerate(R) if i > 0 and any(rx.match(rowtext(r)) for _, rx, _ in MK)), 1)
    for i, r in enumerate(R):
        if i <= first: continue
        if any(g >= TABGAP for g in r['gaps']) or (r['x0'] > 160 and i > 1):
            seeds.append((r['p'], r['y0'], r['y1']))
    for i in range(first, len(R) - 1):
        a, b = R[i], R[i + 1]
        if a['p'] == b['p'] and b['y0'] - a['y1'] < 3:
            seeds.append((a['p'], a['y0'], a['y1'])); seeds.append((b['p'], b['y0'], b['y1']))
    for i in range(len(R) - 1):
        a, b = R[i], R[i + 1]
        if a['p'] == b['p'] and b['y0'] - a['y1'] > 30: seeds.append((a['p'], a['y1'] + 1, b['y0'] - 1))
    # 페이지 끝 빈 공간(그림이 페이지 하단에) — 마지막 줄 아래 큰 공백은 무시
    # 부표 머리 뒤 표 — 첫 항목(1.) 전까지 강제로 그림
    for i, r in enumerate(R):
        t = rowtext(r)
        if re.match(r'^(■.*)?\[부\s*표', t):
            whole = no == 4
            j = i + 2
            while j < len(R) and (whole or not re.match(r'^\d+\.\s', rowtext(R[j]))):
                seeds.append((R[j]['p'], R[j]['y0'], R[j]['y1'])); j += 1
    seeds.sort()
    regions = []
    for s in seeds:
        if regions and regions[-1][0] == s[0] and s[1] - regions[-1][2] <= 45:
            regions[-1][2] = max(regions[-1][2], s[2]); continue
        regions.append(list(s))
    # 표 영역에 걸친 줄은 본문에서 뺌
    def reg_of(r):
        for k, g in enumerate(regions):
            if r['p'] == g[0] and r['y1'] > g[1] + 1 and r['y0'] < g[2] - 1: return k
        return None
    # 영역 경계: 이웃한 본문 줄을 넘지 않게
    stream = []  # ('row', r) | ('img', k)
    used = set()
    for r in R:
        k = reg_of(r)
        if k is None:
            # 공백 영역(줄 없이 그림만)이 이 줄 앞에 있으면 먼저 넣기
            for kk, g in enumerate(regions):
                if kk not in used and g[0] == r['p'] and g[2] <= r['y0'] + 1 and not any(reg_of(x) == kk for x in R):
                    stream.append(('img', kk)); used.add(kk)
            stream.append(('row', r))
        else:
            if k not in used: stream.append(('img', k)); used.add(k)
            regions[k].append(r)  # 영역 안 글자(검색용)
    for kk in range(len(regions)):
        if kk not in used: stream.append(('img', kk))
    # 이미지 만들기
    pages = {}
    imgs = []
    for k, g in enumerate(regions):
        p, y0, y1 = g[0], g[1], g[2]
        inner = [x for x in g[3:]]
        y0 = min([y0] + [x['y0'] for x in inner]) - 7
        y1 = max([y1] + [x['y1'] for x in inner]) + 7
        prev = [x for x in R if x['p'] == p and x['y1'] <= y0 + 7 and reg_of(x) is None]
        nxt = [x for x in R if x['p'] == p and x['y0'] >= y1 - 7 and reg_of(x) is None]
        if prev: y0 = max(y0, max(x['y1'] for x in prev) + 2)
        if nxt: y1 = min(y1, min(x['y0'] for x in nxt) - 2)
        if p not in pages:
            base = f'/tmp/hzw/pg_{no}_{p}'
            subprocess.run(['pdftoppm', '-r', str(72 * scale), '-f', str(p + 1), '-l', str(p + 1), '-gray', '-png', '-singlefile', pdf, base], check=True)
            pages[p] = Image.open(base + '.png').convert('L')
        im = pages[p].crop((int(42 * scale), int(y0 * scale), int(553 * scale), int(y1 * scale)))
        # 빈 이미지(그림 없음)면 버림
        ex = im.getextrema()
        if ex[0] > 245: imgs.append(None); continue
        # 좌우 여백 줄이기
        bbox = Image.eval(im, lambda v: 255 - v).getbbox()
        if bbox: im = im.crop((max(0, bbox[0] - 8), 0, min(im.width, bbox[2] + 8), im.height))
        name = f'b{no}-{len(imgs) + 1}.webp'
        im.save(os.path.join(imgdir, name), 'WEBP', quality=72, method=6)
        txt = ' / '.join(rowtext(x) for x in inner)
        imgs.append({'src': name, 'w': im.width // scale, 'h': im.height // scale, 'alt': txt[:600]})
    return R, stream, imgs

REJ = []
ODD = []
PART = set('은는을를에로와과및며')
CORPUS = []
def corpus_count(x):
    return sum(l.count(x) for l in CORPUS)
def join(a, b):
    if a and b and not a.endswith(' '):
        tail = a.split(' ')[-1]; head = b.split(' ')[0]
        if tail and head:
            j = corpus_count(tail + head); s = corpus_count(tail + ' ' + head)
            if j > s: return a + b
            if s > j: return a + ' ' + b
            ct = corpus_count(tail); ch = corpus_count(head)
            pe = corpus_count(tail + ' ') / ct if ct >= 2 else None
            ps = corpus_count(' ' + head) / ch if ch >= 2 else None
            if pe is not None and ps is not None:
                return a + ' ' + b if pe * ps >= 0.2 else a + b
            if pe is not None and ps is None and len(head) >= 2:
                return a + ' ' + b if pe >= 0.6 else a + b
            if ps is not None and len(tail) >= 2:
                return a + ' ' + b if ps >= 0.5 else a + b
    if not a: return b
    la, fb = a[-1], b[0]
    if la in ')」』' and fb in '을를의에이가은는과와로도만': return a + b
    if la in '.,:;)」』' or la in PART: return a + ' ' + b
    if la.isdigit() and fb.isdigit(): return a + b
    return a + b

def parse(no, R, stream, imgs):
    global RM
    RM = sorted(x['x1'] for x in R)[int(len(R) * 0.8)]
    head = R[0]
    m = re.search(r'<(개정|신설)\s*([^>]+)>', rowtext(head))
    rev = m.group(2).strip() if m else ''
    root = {'id': f'b{no}', 'lv': 0, 'm': '', 't': '', 'c': []}
    stack = [root]
    title = ''
    started = False
    cur = None  # 텍스트를 이어 붙일 노드
    roman_used = False
    i = 0
    for kind, v in stream:
        if kind == 'img':
            im = imgs[v]
            if im:
                tgt = cur or stack[-1]
                tgt.setdefault('c', []).append({'k': 'img', **im})
            continue
        r = v
        t = rowtext(r)
        if r is head: continue
        if not started:
            # 제목 줄(들)
            hit = any(rx.match(t) for _, rx, _ in MK)
            if not hit:
                title = (title + ' ' + t).strip(); continue
            started = True
        # 부표 머리
        mb = re.match(r'^■.*\[(부\s*표\s*\d*)\]\s*<(?:개정|신설)\s*([^>]+)>', t) or re.match(r'^\[(부\s*표\s*\d*)\]\s*<(?:개정|신설)?\s*([^>]+)>', t)
        if mb:
            name = re.sub(r'\s+', '', mb.group(1)).replace('부표', '부표 ').strip()
            node = {'id': f'b{no}-{name.replace(" ", "")}', 'lv': 1, 'm': f'[{name}]', 't': '', 'rev': mb.group(2).strip(), 'c': [], 'annex': True}
            stack = [root, node]; root['c'].append(node); cur = node; continue
        if stack[-1].get('annex') and not stack[-1].get('h') and not any(rx.match(t) for _, rx, _ in MK):
            stack[-1]['h'] = t.strip(); continue
        if t.strip() == '비고' or t.startswith('비고 ') and len(t) < 6:
            node = {'id': '', 'lv': 1.5, 'm': '비고', 't': '', 'c': []}
            while stack[-1]['lv'] >= 1.5: stack.pop()
            stack[-1]['c'].append(node); stack.append(node); cur = node; continue
        acc = None
        for lv, rx, seq in MK:
            mm = rx.match(t)
            if not mm: continue
            ix = idx(seq, mm.group(1))
            if ix < 0: continue
            # 같은 단계 다음 번호?
            for d in range(len(stack) - 1, 0, -1):
                s = stack[d]
                if s['lv'] == lv and (s.get('ix') == ix - 1 or (lv == 1 and 0 < ix - s.get('ix', -9) <= 4)) and r['x0'] <= s.get('_x', 999) + 13:
                    acc = (lv, ix, mm, d); break
            if not acc and ix == 0 and (lv > stack[-1]['lv'] or not any(x['lv'] == lv for x in stack)): acc = (lv, ix, mm, len(stack))
            if not acc and ix == 0 and lv == 2 and stack[-1]['lv'] >= 2:
                # 한 단계 위로 올라가 새 목록(예: 로마 숫자 없이 바로)
                pass
            if acc: break
        if not acc and any(rx.match(t) for _, rx, _ in MK):
            REJ.append((no, t[:60]))
        if acc:
            lv, ix, mm, d = acc
            del stack[d:]
            node = {'id': '', 'lv': lv, 'ix': ix, 'm': mm.group(0).strip(), 't': t[mm.end():].strip(), 'c': [], '_x': r['x0']}
            stack[-1]['c'].append(node); stack.append(node); cur = node
            if lv == 1: roman_used = True
        else:
            if cur is None:
                root['t'] = join(root['t'], t)
            elif cur.get('_short'):
                if cur.get('_rows') == 1 and cur['lv'] in (1, 2) and not re.search(r'(\.|다|것)$', cur['t']) and not cur.get('h'):
                    cur['h'] = cur['t']; cur['t'] = t
                else:
                    cur['t'] = (cur['t'] + '\n' + t) if cur['t'] else t
            else:
                cur['t'] = join(cur['t'], t)
        if cur is not None:
            cur['_rows'] = cur.get('_rows', 0) + 1
            cur['_short'] = r['x1'] < RM - 25
    # id 붙이기
    def setid(n, path):
        for ch in n.get('c', []):
            if ch.get('k') == 'img': continue
            if ch.get('annex'): p2 = [ch['id'].split('-', 1)[1]]
            elif ch['lv'] == 1.5: p2 = path + ['비고']
            else:
                key = ch['m'].rstrip('.').strip()
                p2 = path + [key]
            if not ch.get('annex'): ch['id'] = f'b{no}-' + '-'.join(p2)
            setid(ch, p2)
    setid(root, [])
    def clean(n):
        xs = [c.get('_x') for c in n.get('c', []) if c.get('_x') is not None]
        if len(xs) >= 2:
            med = sorted(xs)[len(xs)//2]
            for c in n['c']:
                if c.get('_x') is not None and abs(c['_x'] - med) > 14: ODD.append((no, c['m'], round(c['_x']), round(med), c['t'][:50]))
        for k in ('_rows', '_short', 'ix', '_x'): n.pop(k, None)
        for ch in n.get('c', []): clean(ch)
    clean(root)
    return {'no': no, 'title': title, 'rev': rev, 'root': root}

if __name__ == '__main__':
    out = {}
    imgdir = sys.argv[1]
    for no in [4,5,6,7,8,9,10,11,12,13,14,15,16]:
        CORPUS.extend(rowtext(x) for x in rows(f'/tmp/hz/b{no}.pdf'))
    os.makedirs(imgdir, exist_ok=True)
    for no in [4,5,6,7,8,9,10,11,12,13,14,15,16]:
        R, stream, imgs = build(no, f'/tmp/hz/b{no}.pdf', imgdir)
        out[no] = parse(no, R, stream, imgs)
    json.dump(out, open('/tmp/hzw/raw.json', 'w'), ensure_ascii=False)
    for x in ODD: print('ODD', x)
