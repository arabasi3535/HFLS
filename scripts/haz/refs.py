import re, json, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from extract import ROM, HAN
d = json.load(open('/tmp/hzw/raw.json'))
IDX = {}
def index(n, b):
    for c in n.get('c', []):
        if c.get('k') == 'img': continue
        IDX[c['id']] = c
        index(c, b)
for k, v in d.items(): IDX[f'b{k}'] = v['root']; index(v['root'], k)
HAVE = set(int(k) for k in d)
DROP = []
ROMRE = r'(?:Ⅹ의[2-4]|Ⅹ[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ])'
HANC = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허'
SP = r'\s*'
CONN = r'\s*(?:내지|부터|및|또는|ㆍ|·|․|ᆞ|,|과|와)\s*'
RANGE = re.compile(r'\s*(?:내지|부터)\s*')
P_BP = re.compile(r'별표\s*(\d+)(?!\s*의\s*\d)')
P_DONG = re.compile(r'(?:동표|같은\s*표)')
P_RO = re.compile(ROMRE)
P_HO = re.compile(r'제\s*(\d+)\s*호(?!\s*의\s*\d)')
P_MOK = re.compile(r'([%s])\s*목(?!적)' % HANC)
P_SUB = re.compile(r'(\d+)\)')
P_SUBK = re.compile(r'([%s])\)' % HANC)

def seq_range(seq, a, b):
    ia, ib = seq.index(a), seq.index(b)
    return seq[ia:ib + 1] if ia <= ib else [a, b]

def parse_list(text, pos, atom, seq=None, conv=lambda m: m.group(1)):
    """atom 목록: A (내지|부터 B 까지)? (및|·|, C)* → (items, end)"""
    m = atom.match(text, pos)
    if not m: return None, pos
    items = [conv(m)]; end = m.end()
    while True:
        c = re.compile(CONN).match(text, end)
        if not c: break
        m2 = atom.match(text, c.end())
        if not m2: break
        v = conv(m2)
        if seq is None and text[end:c.end()].strip() in (',', '및') and v.isdigit() and items[-1].isdigit() and int(v) < int(items[-1]):
            break
        if RANGE.fullmatch(text[end:c.end()]) or re.match(r'\s*부터', text[end:c.end()]):
            s = seq if seq else [str(i) for i in range(1, 200)]
            if items[-1] in s and v in s: items = items[:-1] + seq_range(s, items[-1], v)
            else: items.append(v)
        else:
            items.append(v)
        end = m2.end()
        k = re.match(r'\s*까지', text[end:])
        if k: end += k.end()
    return items, end

def ctx_of(nid):
    parts = nid.split('-')  # b4, Ⅷ, 1, 가 ...
    b = int(parts[0][1:])
    rest = parts[1:]
    r = rest[0] if rest and (rest[0] in ROM) else None
    after = rest[1:] if r else rest
    return b, r, after

def has_roman(b):
    return any(k.startswith(f'b{b}-') and k.split('-')[1] in ROM for k in IDX)

def resolve(nid, text):
    if nid.startswith('b') and ('부표' in nid or '비고' in nid): rel_ok = False
    else: rel_ok = True
    cb, cr, cafter = ctx_of(nid)
    out = []  # segments
    i = 0; last = 0; lastB = None; lastB_pos = None; lastR = None; lastR_pos = None; lastRB = None; lastHo = None
    while i < len(text):
        start = i; b = None; r = None; hos = None; moks = None; subs = None; ext = False; explicit_b = False; dong_ho = None
        same_sent0 = lambda p: p is not None and '. ' not in text[p:i]
        m = P_BP.match(text, i)
        if m:
            pre = text[max(0, i - 8):i]
            if re.search(r'(영|시행령|법)\s*$|」\s*$', pre): ext = True
            b = int(m.group(1)); explicit_b = True; i = m.end()
            if not ext: lastB = b; lastB_pos = i
        else:
            m = P_DONG.match(text, i)
            if m and lastB:
                b = lastB; explicit_b = True; i = m.end(); lastB_pos = i
        j = re.match(SP, text[i:]).end() if explicit_b else 0
        ros, e = parse_list(text, i + j, P_RO, ROM, lambda m: m.group(0))
        if ros:
            # 로마 숫자 바로 앞이 한글 낱말 일부면(예: 없음) 무시
            r = ros; i = e
        if explicit_b or r:
            j = re.match(SP, text[i:]).end()
        else:
            j = 0
            pre = text[max(0, i - 3):i]
            if P_HO.match(text, i) and re.search(r'(조|항|의\d+)\s*$', pre):  # 제2조제1호 등 조문
                _, i = parse_list(text, i, P_HO, None)
                # 뒤따르는 목도 건너뜀
                mm = P_MOK.match(text, re.match(SP, text[i:]).end() + i)
                if mm: i = mm.end()
                continue
        h, e = parse_list(text, i + j, P_HO, None)
        if h: hos = h; i = e
        elif not explicit_b and not r and text.startswith('동호', i) and lastHo and same_sent0(lastHo[3]):
            dong_ho = lastHo; i += 2
        j2 = re.match(SP, text[i:]).end()
        if hos or explicit_b or r or True:
            mk, e = (None, i)
            if dong_ho:
                mk, e = parse_list(text, i + j2, P_MOK, list(HANC))
            elif hos or (not explicit_b and not r):
                # 목만 단독일 때는 앞 글자가 한글 낱말 끝이 아니어야(각목, 다목적 등 제외)
                if not hos:
                    pc = text[i - 1] if i > 0 else ' '
                    if re.match(r'[가-힣]', pc) and pc not in '의는은과와및': mk = None
                    else: mk, e = parse_list(text, i, P_MOK, list(HANC))
                else:
                    mk, e = parse_list(text, i + j2, P_MOK, list(HANC))
            elif r and not hos:
                mk = None
            if mk: moks = mk; i = e
        if moks:
            sb, e = parse_list(text, i, P_SUB, None)
            if sb: subs = sb; i = e
            else:
                sb, e = parse_list(text, i, P_SUBK, list(HANC))
                if sb: subs = sb; i = e
        if dong_ho and not moks:
            i = start + 2; continue
        if not (explicit_b or r or hos or moks):
            i = start + 1; continue
        if ext:
            continue
        # 대상 만들기
        same_sent = lambda p: p is not None and '. ' not in text[p:start]
        if not b and lastB and same_sent(lastB_pos) and (r or hos):
            b = lastB; explicit_b = True
        tb = b if b else cb
        if tb not in HAVE:
            out.append((start, i, [], 'miss', tb)); continue
        if not explicit_b and not r and not rel_ok: continue
        def ids_for(tb, rr, pre=None):
            base = [f'b{tb}'] + ([rr] if rr else []) + (pre or [])
            res = []
            if hos:
                for hh in hos:
                    if moks and hh == hos[-1]:
                        for mm in moks:
                            if subs and mm == moks[-1]:
                                for ss in subs: res.append(base + [hh, mm, ss + ')'])
                            else: res.append(base + [hh, mm])
                    else: res.append(base + [hh])
            elif moks:
                for mm in moks:
                    if subs and mm == moks[-1]:
                        for ss in subs: res.append(base + [mm, ss + ')'])
                    else: res.append(base + [mm])
            else:
                res.append(base)
            return ['-'.join(x) for x in res]
        cands = []
        if r:
            cands.append([x for rr in r for x in ids_for(tb, rr)])
        elif hos:
            if lastR and same_sent(lastR_pos) and (not explicit_b or lastRB == tb): cands.append(ids_for(tb, lastR))
            if explicit_b and tb != cb: cands.append(ids_for(tb, None))
            else: cands.append(ids_for(tb, cr if has_roman(tb) else None))
        elif moks:
            if explicit_b: continue
            if dong_ho or (lastHo and same_sent(lastHo[3])):
                hb, hr, hh, _ = dong_ho or lastHo
                cands.append(ids_for(hb, hr, [hh]))
            k = max([q for q, x in enumerate(cafter) if len(x) == 1 and x in HANC] or [-1])
            pre = cafter[:k] if k >= 0 else cafter
            cands.append(ids_for(cb, cr, pre))
        else:
            cands.append(ids_for(tb, None))
        if r:
            lastR = r[-1]; lastR_pos = i; lastRB = tb
        ok = []
        for ids in cands:
            ok = [x for x in ids if x in IDX and x != nid]
            if ok: break
        if hos and ok:
            parts = ok[-1].split('-')
            if len(parts) >= 2:
                hr = parts[1] if parts[1] in ROM else None
                hh = parts[2] if hr and len(parts) > 2 else (parts[1] if not hr else None)
                if hh: lastHo = (tb, hr, hh, i)
        ok = []
        for ids in cands:
            ok = [x for x in ids if x in IDX and x != nid]
            if ok: break
        if ok: out.append((start, i, ok, 'ok', tb))
        elif cands and cands[-1]: DROP.append((nid, text[start:i], cands[-1][:3]))
    return out

def segs(nid, text):
    refs = resolve(nid, text)
    res = []; last = 0
    for s, e, ids, kind, tb in refs:
        if s < last: continue
        if s > last: res.append(text[last:s])
        frag = text[s:e]
        after = text[e:e + 40].split('.')[0]
        jy = bool(re.search(r'준용|준하여|따를\s*것|따라|적합', after))
        if kind == 'ok': res.append({'x': frag, 'r': ids, **({'j': 1} if jy else {})})
        else: res.append({'x': frag, 'miss': tb})
        last = e
    if last < len(text): res.append(text[last:])
    return res

STAT = {'ok': 0, 'miss': 0}
def walk(n):
    for c in n.get('c', []):
        if c.get('k') == 'img': continue
        for key in ('t', 'h'):
            if c.get(key):
                sg = segs(c['id'], c[key])
                for x in sg:
                    if isinstance(x, dict): STAT['ok' if 'r' in x else 'miss'] += 1
                if any(isinstance(x, dict) for x in sg): c[key + 's'] = sg
        walk(c)
for k, v in d.items(): walk(v['root'])
json.dump(d, open('/tmp/hzw/linked.json', 'w'), ensure_ascii=False)
print(STAT)
for x in DROP: print('DROP', x)
if __name__ == '__main__' and len(sys.argv) > 1:
    for nid in sys.argv[1:]:
        n = IDX[nid]; print(nid, n['t'][:200]); print('  ->', [x for x in n.get('ts', []) if isinstance(x, dict)])
