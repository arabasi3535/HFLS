// (v2.63.0) 건축허가서·주택건설사업계획승인 신청서(세움터 PDF) → 신축 건축물 입력
//  · 건축법 시행규칙 별지 제1호의4서식(건축·대수선·용도변경 허가 신청서) — 동별로 읽고, 고른 동(여러 동이면 합산)을 산정
//  · 주택법 시행규칙 별지 제15호서식(사업계획 승인 신청서) — 공동주택은 단지 전체 층·면적으로 합산, 부대·복리시설 동도 공동주택
//  · 글자 줄(rows: src/lib/pdfRows.js)만 받으므로 브라우저 밖(시험)에서도 같은 결과 — PDF는 서버로 보내지 않음
import { toExisting } from "./bldreg";

const nz = (s) => String(s || "").replace(/[\s※ㆍ·①-⑳㉑-㉟]/g, "");
const num = (s) => {
  const m = /-?[\d,]+(?:\.\d+)?/.exec(String(s || ""));
  return m ? parseFloat(m[0].replace(/,/g, "")) : null;
};
const r2 = (n) => Math.round(n * 100) / 100;

/** 라벨 토큰(공백·원문자 무시) 찾기 */
function findTok(rows, re, from = 0) {
  for (let i = from; i < rows.length; i++) {
    const k = rows[i].toks.findIndex((t) => re.test(nz(t.s)));
    if (k >= 0) return { i, k, t: rows[i].toks[k] };
  }
  return null;
}
/** 같은 줄에서 라벨 오른쪽 글 */
const rightOf = (rows, hit) => rows[hit.i].toks.filter((t) => t.x0 > hit.t.x1 + 2).map((t) => t.s).join(" ").trim();
/** 라벨 바로 아래 줄에서 라벨보다 오른쪽 첫 글 */
function below(rows, hit, maxDy = 14) {
  for (let i = hit.i + 1; i < rows.length && rows[hit.i].y - rows[i].y <= maxDy; i++) {
    const t = rows[i].toks.find((x) => x.x0 >= hit.t.x0 - 6);
    if (t) return t.s;
  }
  return "";
}

/** 층 표기 → 숫자(지하는 음수) */
function levelOf(s) {
  const t = nz(s);
  let m = /^지하(\d+)층?$/.exec(t);
  if (m) return -parseInt(m[1], 10);
  m = /^지상(\d+)층?$/.exec(t);
  if (m) return parseInt(m[1], 10);
  m = /^(-?\d+)층?$/.exec(t);
  if (m) return parseInt(m[1], 10) || null;
  m = /^B(\d+)$/i.exec(t);
  return m ? -parseInt(m[1], 10) : null;
}

/** 층별 개요 표 — 머리줄의 칸 위치로 글자를 칸에 나누고, 층구분이 있는 줄을 기준으로 위아래 줄바꿈 글을 모음 */
function floorTable(rows, dongOf) {
  const out = [];
  let cols = null;
  let dong = "";
  let pending = [];
  const flush = () => {
    if (!cols || !pending.length) return (pending = []);
    const anchors = [];
    const ws = (r) => r.words || r.toks;
    pending.forEach((r) => {
      const lw = ws(r).filter((t) => t.x0 >= cols.lv[0] && t.x0 < cols.lv[1]);
      const lv = lw.length ? levelOf(lw.map((t) => t.s).join("")) : null;
      if (lv != null) anchors.push({ y: r.y, lv, kind: "", st: [], use: [], area: "" });
    });
    pending.forEach((r) =>
      ws(r).forEach((t) => {
        if (!anchors.length) return;
        const a = anchors.reduce((b, x) => (Math.abs(x.y - r.y) < Math.abs(b.y - r.y) ? x : b));
        if (Math.abs(a.y - r.y) > 16) return;
        const cx = t.x0;
        if (cx >= cols.lv[0] && cx < cols.lv[1]) return;
        if (cols.kind && cx >= cols.kind[0] && cx < cols.kind[1]) a.kind = (a.kind + t.s).trim();
        else if (cx >= cols.st[0] && cx < cols.st[1]) a.st.push([r.y, cx, t.s]);
        else if (cx >= cols.use[0] && cx < cols.use[1]) a.use.push([r.y, cx, t.s]);
        else if (cx >= cols.area[0] && /^[\d,]+(\.\d+)?$/.test(t.s.trim())) a.area = t.s;
      })
    );
    anchors.forEach((a) => {
      // 같은 줄 낱말은 띄어 쓰고, 칸 안 줄바꿈은 붙여 씀(「철근콘크리」+「트구조」)
      const j = (xs) => {
        const ls = [];
        xs.sort((p, q) => q[0] - p[0] || p[1] - q[1]).forEach(([y, , s]) => {
          const l = ls[ls.length - 1];
          if (l && Math.abs(l.y - y) < 2) l.s += ` ${s}`;
          else ls.push({ y, s });
        });
        return ls.map((l) => l.s).join("");
      };
      const area = num(a.area);
      if (area != null) out.push({ dong, level: a.lv, kind: a.kind, struct: j(a.st), use: j(a.use), area });
    });
    pending = [];
  };
  let page = -1;
  rows.forEach((r) => {
    if (r.p !== page) {
      flush(); // 쪽이 바뀌면 끊음(y 좌표가 쪽마다 새로 시작)
      page = r.p;
    }
    const txt = nz(r.text);
    const dm = /동명칭및번호\(?(.+?)\)?$/.exec(txt);
    if (dm && !/⑦|⑪/.test(r.text)) {
      flush();
      dong = dongOf(r, dm[1]);
      return;
    }
    // 머리줄: 건축허가(⑯구조 ⑰용도 ⑱면적) / 주택(⑫층구분 ⑬구조 ⑭용도 ⑮바닥면적)
    const H = (re) => r.toks.find((t) => re.test(nz(t.s)));
    const hLv = H(/층구분$/);
    const hSt = H(/^⑯?구조$/) && r.toks.filter((t) => /구조$/.test(nz(t.s))).pop();
    const hUse = r.toks.filter((t) => /용도$/.test(nz(t.s))).pop();
    const hArea = r.toks.filter((t) => /면적\(㎡\)$/.test(nz(t.s))).pop();
    if (hLv && hSt && hUse && hArea) {
      flush();
      const hKind = H(/건축구분$/);
      const mid = (a, b) => (a.x0 + b.x0) / 2;
      const lvEnd = hKind ? mid(hLv, hKind) : mid(hLv, hSt);
      cols = {
        lv: [hLv.x0 - 12, lvEnd],
        kind: hKind ? [lvEnd, mid(hKind, hSt)] : null,
        st: [hKind ? mid(hKind, hSt) : lvEnd, mid(hSt, hUse)],
        use: [mid(hSt, hUse), mid(hUse, hArea)],
        area: [mid(hUse, hArea)],
      };
      return;
    }
    if (cols) pending.push(r);
  });
  flush();
  return out;
}

/** 동별 개요 — 「동 명칭 및 번호」마다 한 동 */
function dongTable(rows) {
  const out = [];
  const starts = [];
  rows.forEach((r, i) => {
    if (r.toks.some((t) => /^(⑦|⑪)?동명칭및번호$/.test(nz(t.s)) && /⑦|⑪/.test(t.s))) starts.push(i);
  });
  starts.forEach((s, n) => {
    const seg = rows.slice(s, n + 1 < starts.length ? starts[n + 1] : rows.length);
    const get = (re) => {
      const h = findTok(seg, re);
      return h ? rightOf(seg, h) : "";
    };
    const name = get(/동명칭및번호$/).replace(/공구명.*/, "").trim();
    const use = get(/^주용도$/);
    const area = num(get(/^연면적\(㎡\)$/));
    const fl = get(/^층수$/);
    const fm = /지하:?(\d*)층?,?지상:?(\d*)층/.exec(nz(fl));
    const height = num(get(/^높이\(m\)$/));
    const hh = /(\d[\d,]*)세대/.exec(nz(seg.map((r) => r.text).join(" ").split("도시형")[0]));
    out.push({ name, use, area, ug: fm ? parseInt(fm[1] || "0", 10) : 0, gf: fm ? parseInt(fm[2] || "0", 10) : 0, height, hh: hh ? parseInt(hh[1].replace(/,/g, ""), 10) : 0 });
  });
  return out;
}

/**
 * 페이지별 글자 줄 → 허가서 내용
 * @param {Array<Array<{y,toks,text}>>} pages
 */
export function parsePermit(pages) {
  const all = pages.flatMap((rows, p) => rows.map((r) => ({ ...r, p })));
  const head = nz(pages[0] ? pages[0].map((r) => r.text).join(" ") : "");
  const form = /주택법시행규칙\[?별지제15호서식/.test(head) || /사업계획(승인|변경승인)?.*신청서/.test(head) ? "house" : /건축법시행규칙\[?별지제1호의4서식/.test(head) ? "arch" : "";
  if (!form) return { form: "", error: "건축허가 신청서(건축법 시행규칙 별지 제1호의4서식) 또는 주택건설사업계획 승인 신청서(주택법 시행규칙 별지 제15호서식) PDF만 읽을 수 있습니다." };
  const p1 = pages[0];
  const date = ((p1.map((r) => r.text).join(" ").match(/\d{4}-\d{2}-\d{2}/) || [])[0] || "").trim();
  let site = "";
  let total = null;
  let hhld = 0;
  let houseType = "";
  if (form === "arch") {
    const a = findTok(p1, /^대지위치$/);
    const b = findTok(p1, /^지번$/);
    site = [a ? below(p1, a) : "", b ? below(p1, b) : ""].filter(Boolean).join(" ");
    const t = findTok(all, /^연면적합계$/);
    total = t ? num(below(all, t)) : null;
  } else {
    const a = findTok(p1, /대지위치$/);
    site = a ? rightOf(p1, a) : "";
    const tr = p1.find((r) => /건폐율.*연면적/.test(nz(r.text)));
    total = tr ? num(tr.toks[tr.toks.length - 1].s) : null;
    const h = findTok(p1, /주택형태$/);
    houseType = h ? (rightOf(p1, h).match(/아파트|연립주택|다세대주택|기숙사/) || [""])[0] : "";
    const hh = /(\d[\d,]*)세대/.exec(nz(p1.map((r) => r.text).join(" ")));
    hhld = hh ? parseInt(hh[1].replace(/,/g, ""), 10) : 0;
  }
  const extend = form === "arch" && /증축허가/.test(head);
  const dongs = dongTable(all);
  // 층별 개요: 건축허가 「Ⅲ.층별개요」~「Ⅳ.대수선개요」, 주택 「Ⅱ.층별개요」~「Ⅲ.형별개요」
  const si = all.findIndex((r) => /층별개요$/.test(nz(r.text)) && /^(Ⅲ|Ⅱ)\./.test(nz(r.text)));
  const ei = all.findIndex((r, i) => i > si && /^(Ⅳ\.대수선개요|Ⅲ\.형별개요)/.test(nz(r.text)));
  const sec = si >= 0 ? all.slice(si, ei > si ? ei : all.length) : [];
  const floors = floorTable(sec, (r, v) => v.replace(/^\(|\)$/g, "").trim() || nz(r.toks[r.toks.length - 1].s));
  dongs.forEach((d) => {
    const fl = floors.filter((f) => f.dong === d.name);
    d.sum = r2(fl.reduce((s, f) => s + f.area, 0));
    d.ok = d.area != null && fl.length > 0 && Math.abs(d.sum - d.area) <= Math.max(0.5, d.area * 0.002);
    d.kinds = [...new Set(fl.map((f) => f.kind).filter(Boolean))];
  });
  return { form, site, date, total, hhld, houseType, extend: extend || floors.some((f) => f.kind === "증축"), dongs, floors };
}

// 「숙박시설-관광호텔」「공동주택(아파트)」「공장(제조시설/부대시설)」 → 대장 형식 주용도·기타용도
function splitUse(s) {
  const t = String(s || "").trim();
  let m = /^([^-(]+)-(.+)$/.exec(t);
  if (m) return [m[1].trim(), m[2].trim()];
  m = /^([^(]+)\((.+)\)$/.exec(t);
  if (m) return [m[1].trim(), m[2].trim()];
  return [t, ""];
}

/**
 * 고른 동(건축허가) 또는 단지 전체(주택) → 신축 건축물 입력
 * @param {object} P  parsePermit 결과
 * @param {string[]} pick  합산할 동 이름(건축허가) — 주택은 무시(전체)
 * @returns {{ input, notes: string[], unsure: string[], warn: string[], label: string }}
 */
export function permitToInput(P, pick, EMPTY) {
  const house = P.form === "house";
  const names = house ? P.dongs.map((d) => d.name) : pick;
  const ds = P.dongs.filter((d) => names.includes(d.name));
  const fl = P.floors.filter((f) => names.includes(f.dong));
  const ht = P.houseType || "아파트";
  const floors = fl.map((f) => {
    let [main, etc] = splitUse(f.use);
    if (house) {
      // 공동주택 단지: 부대·복리시설도 공동주택(주차장 면적은 차고·주차장 칸으로)
      etc = /주차/.test(f.use) ? "주차장" : ht;
      main = "공동주택";
    }
    return { pk: "pdf", dongNm: f.dong, gb: f.level < 0 ? "10" : "20", no: Math.abs(f.level), noNm: "", area: f.area, mainPurps: main, etcPurps: etc, mainAtch: "주" };
  });
  const tot = house && P.total ? P.total : r2(ds.reduce((s, d) => s + (d.area || 0), 0));
  const [tm, te] = house ? ["공동주택", ht] : splitUse((ds[0] || {}).use);
  const title = {
    pk: "pdf",
    dongNm: house ? "단지 전체" : names.join("·"),
    mainPurps: tm,
    etcPurps: te,
    grnd: Math.max(0, ...ds.map((d) => d.gf || 0)),
    ugrnd: Math.max(0, ...ds.map((d) => d.ug || 0)),
    totArea: tot,
    hhld: house ? P.hhld || ds.reduce((s, d) => s + (d.hh || 0), 0) : 0,
  };
  const c = toExisting({ titles: [title], floors, recap: {}, pms: [] }, title, EMPTY);
  // 신축 입력에 맞게: 기준일·사용승인일·대장 안내는 뺌
  const notes = c.notes.filter((n) => !/허가일|대장|1992\.7\.28/.test(n)).map((n) => n.replace("층별개요의", "층별 개요의"));
  const label = house ? `${P.site} 공동주택 단지` : `${names.join("·")}`;
  const input = { ...c.input, action: "new", date: "", completed: "", name: label.trim() };

  const warn = [];
  if (P.extend) warn.push("증축 허가서 — 증가 부분만 적혀 있습니다. 기존 동에 붙는 증축이면 기존 건축물 탭에서 산정하십시오.");
  if (!house) {
    const bad = ds.filter((d) => !d.ok);
    if (bad.length) warn.push(`층별 면적 합계가 동 연면적과 다릅니다: ${bad.map((d) => `${d.name} ${d.sum}㎡/${d.area}㎡`).join(", ")}`);
    const low = P.floors.filter((f) => f.level === 1 || f.level === 2).reduce((s, f) => s + f.area, 0);
    if (P.dongs.length > 1 && low >= 9000) warn.push(`전체 동 지상 1·2층 바닥면적 합계 ${r2(low).toLocaleString("ko-KR")}㎡ — 연소 우려 구조(시행규칙 제17조)면 옥외소화전설비 대상, 배치도 확인`);
  } else if (P.total && Math.abs(r2(fl.reduce((s, f) => s + f.area, 0)) - P.total) > Math.max(1, P.total * 0.002)) {
    warn.push(`층별 면적 합계와 전체 연면적 ${P.total}㎡가 다릅니다 — 원본 확인`);
  }
  return { input, notes, unsure: c.unsure, warn, label };
}
