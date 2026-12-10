import re, html, subprocess, sys, statistics
def words(pdf):
    out = subprocess.run(['pdftotext','-bbox',pdf,'-'],capture_output=True,text=True).stdout
    pages=[]
    for pm in re.finditer(r'<page width="([\d.]+)" height="([\d.]+)">(.*?)</page>', out, re.S):
        ws=[]
        for w in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', pm.group(3)):
            ws.append((float(w.group(1)),float(w.group(2)),float(w.group(3)),float(w.group(4)),html.unescape(w.group(5))))
        pages.append(ws)
    return pages
def rows(pdf):
    R=[]
    for pi,ws in enumerate(words(pdf)):
        ws=sorted(ws,key=lambda w:((w[1]+w[3])/2,w[0]))
        cur=[]
        for w in ws:
            yc=(w[1]+w[3])/2
            if cur and abs(yc-cur[-1][5])>3.5:
                R.append(mk(pi,cur)); cur=[]
            cur.append(w+(yc,))
        if cur: R.append(mk(pi,cur))
    return R
def mk(pi,ws):
    ws=sorted(ws,key=lambda w:w[0])
    gaps=[ws[i+1][0]-ws[i][2] for i in range(len(ws)-1)]
    return dict(p=pi,x0=ws[0][0],x1=max(w[2] for w in ws),y0=min(w[1] for w in ws),y1=max(w[3] for w in ws),ws=ws,gaps=gaps,h=statistics.median([w[3]-w[1] for w in ws]))
if __name__=='__main__':
    R=rows(sys.argv[1])
    for r in R[:int(sys.argv[2]) if len(sys.argv)>2 else 40]:
        t=''
        for i,w in enumerate(r['ws']):
            if i: t+= ' ⟨%d⟩ '%r['gaps'][i-1] if r['gaps'][i-1]>9 else ' '
            t+=w[4]
        print(r['p'],round(r['x0']),round(r['y0']),round(r['y1']),round(r['x1']),'|',t[:110])
