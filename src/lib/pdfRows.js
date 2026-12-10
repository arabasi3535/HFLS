// (v2.63.0) pdf.js 글자 조각 → 줄(행) 목록. 세움터 PDF는 글자 하나하나가 조각이라 x 간격으로 낱말·칸을 다시 묶음
/**
 * @param {Array<{str:string, transform:number[], width:number}>} items  page.getTextContent().items
 * @returns {Array<{y:number, toks, words, text:string}>}  위에서 아래 순서 — toks: 칸(간격 9pt 이상으로 나눔), words: 낱말
 */
export function rowsOf(items) {
  const g = [];
  items.forEach((it) => {
    const s = it.str;
    if (!s || !s.trim()) return;
    const x = it.transform[4];
    const y = it.transform[5];
    const w = it.width || 0;
    let row = g.find((r) => Math.abs(r.y - y) <= 2.2);
    if (!row) {
      row = { y, cs: [] };
      g.push(row);
    }
    row.cs.push({ x0: x, x1: x + w, s });
  });
  g.sort((a, b) => b.y - a.y);
  return g.map((r) => {
    r.cs.sort((a, b) => a.x0 - b.x0);
    // 낱말(글자 간격 1pt 미만) — 표 칸 나누기용
    const words = [];
    r.cs.forEach((c) => {
      const w = words[words.length - 1];
      if (w && c.x0 - w.x1 < 1) {
        w.s += c.s;
        w.x1 = c.x1;
      } else words.push({ x0: c.x0, x1: c.x1, s: c.s });
    });
    const toks = [];
    r.cs.forEach((c) => {
      const t = toks[toks.length - 1];
      const gap = t ? c.x0 - t.x1 : 99;
      if (t && gap < 1) {
        t.s += c.s; // 같은 낱말
        t.x1 = c.x1;
      } else if (t && gap < 9) {
        t.s += ` ${c.s}`;
        t.x1 = c.x1;
      } else toks.push({ x0: c.x0, x1: c.x1, s: c.s });
    });
    toks.forEach((t) => {
      t.s = t.s.replace(/\s+/g, " ").trim();
    });
    return { y: r.y, toks, words: words.filter((w) => w.s.trim()), text: toks.map((t) => t.s).join("  ") };
  });
}
