// ============================================================
// (v2.67.0) 소방용품 승인번호 확인 — 한국소방산업기술원 공공데이터(apis.data.go.kr/B552486)
//  · 소방용품 승인정보(opnFsuplAprv01 형식승인 · 02 성능인증 · 03 KFI인정)
//  · 소방용품 승인취소 정보(opnFsuplRtrcn01 · 02 · 03)
//  · 두 API 모두 승인번호로 바로 찾는 변수가 없음(필수: fromAprv·toAprv·gdsClCd 품목 분류코드) →
//    분류코드 01~12 전체를 받아 승인번호로 묶은 색인을 저장소(Redis)에 하루 보관하고 그 안에서 찾음
//  · 02·03 오퍼레이션 이름과 분류코드 범위는 포털 화면(01만 공개 예시)에서 미루어 정함 — 없으면 「없음」으로 넘어감
//  · 키: BLD_KEY(공공데이터포털 일반 인증키) — 활용신청한 서비스만 응답
// (v2.68.0) 승인 여부는 기술원 누리집 「승인번호조회」를 번호로 직접 찾아 판정(실시간, 기술원 화면과 같은 결과)
//  · 공공데이터 승인정보에 없는 번호(예: 수소18-18)가 있어 누리집을 먼저 봄 — 누리집에 연결하지 못할 때만 공공데이터 색인으로 대신
//  · 승인 취소는 공공데이터 승인취소 정보(색인)로 함께 확인
//  · 색인은 앞글자+연도(「수소18」)로 나눠 저장, 저장소 요청은 600KB 안팎으로 끊어 보냄(한 요청 크기 제한)
// (v2.69.0) 합격표시 — 기술원 누리집 「합격표시조회」(합격번호 영문·숫자 + 조회목적)로 종별·제조업체·형식, 상세에서 승인번호·검사 정보
//  · 기술원은 조회 기록(조회목적·일자)을 남김 → 조회목적은 사용자가 고름
//  · 누리집 판정이 안 되고(연결 실패) 공공데이터에도 없으면 「없음」이 아니라 「확인 못 함」(unknown)
// ============================================================
const { configured, pipeline } = require("./_redis");

const BASE = "https://apis.data.go.kr/B552486";
const KINDS = [
  ["01", "형식승인"],
  ["02", "성능인증"],
  ["03", "KFI인정"],
];
const CLS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const TTL = 24 * 3600;
const TIMEOUT = 12000;

const s = (v) => (v == null ? "" : String(v).trim());
/** 승인번호 표기 맞추기 — 공백 없앰, 여러 가지 줄표를 「-」로, 영문 대문자 */
const normNo = (v) =>
  s(v)
    .replace(/\s+/g, "")
    .replace(/[‐-―−－~〜]/g, "-")
    .toUpperCase();
/** 색인 칸 — 앞쪽 글자 + 연도 두 자리(「수소18-18」 → 「수소18」) */
const prefixOf = (no) => (/^[^\d]*\d{0,2}/.exec(normNo(no)) || [""])[0] || "_";

const arr = (v) => (Array.isArray(v) ? v : v && typeof v === "object" ? [v] : []);
/** 응답(JSON 또는 XML) → { items, total } — 오류면 throw */
function parse(text) {
  const t = s(text);
  if (!t) throw new Error("빈 응답");
  if (t.startsWith("<")) {
    const pick = (tag, src = t) => {
      const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(src);
      return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
    };
    const code = pick("resultCode");
    if (code && code !== "00" && code !== "0") throw new Error(pick("resultMsg") || `오류 코드 ${code}`);
    if (!code) throw new Error(pick("returnAuthMsg") || pick("errMsg") || "포털 오류(XML)");
    const items = [];
    const re = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = re.exec(t))) {
      const o = {};
      const fr = /<(\w+)>([\s\S]*?)<\/\1>/g;
      let f;
      while ((f = fr.exec(m[1]))) o[f[1]] = f[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
      items.push(o);
    }
    return { items, total: parseInt(pick("totalCount"), 10) || items.length };
  }
  let j;
  try {
    j = JSON.parse(t);
  } catch (e) {
    throw new Error(`응답 해석 실패: ${t.slice(0, 80)}`);
  }
  const resp = j.response || j;
  const hd = resp.header || j.header || {};
  const code = s(hd.resultCode || j.resultCode);
  if (code && code !== "00" && code !== "0") throw new Error(s(hd.resultMsg || j.resultMsg) || `오류 코드 ${code}`);
  const body = resp.body || j.body || j;
  let items = body.items;
  if (items && !Array.isArray(items) && typeof items === "object") items = items.item;
  items = arr(items);
  return { items, total: parseInt(body.totalCount, 10) || items.length };
}

const ymd8 = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");

// (v2.69.2) 실서버에서 모든 요청이 INVALID_REQUEST_PARAMETER_ERROR — 포털 명세(ServiceKey·검색 시작일 예 20020101·형식 JSON)에
//  맞춘 여러 조합을 차례로 시도하고, 처음 되는 조합을 기억(출처 줄에 「조합 n」으로 표시)
const ymdAgo = (years) => {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() + 1);
  return ymd8(d);
};
const VARIANTS = [
  { key: "serviceKey", rows: 1000, from: () => "19700101", type: true },
  { key: "ServiceKey", rows: 1000, from: () => "20020101", type: false },
  { key: "ServiceKey", rows: 100, from: () => "20020101", type: false },
  { key: "ServiceKey", rows: 100, from: () => ymdAgo(10), type: false },
  { key: "ServiceKey", rows: 100, from: () => ymdAgo(1), type: false },
];
let apiV = -1;
const apiVariant = () => apiV;
const apiUrl = (v, key, svc, op, cls, page) => {
  const V = VARIANTS[v];
  const p = new URLSearchParams({ [V.key]: key, pageNo: String(page), numOfRows: String(V.rows), fromAprv: V.from(), toAprv: ymd8(new Date(Date.now() + 9 * 3600 * 1000)), gdsClCd: cls });
  if (V.type) {
    p.set("type", "json");
    p.set("_type", "json");
  }
  return `${BASE}/${svc}/${op}?${p}`;
};
/** 한 오퍼레이션 · 한 분류코드의 모든 쪽 */
async function fetchAll(getText, key, svc, op, cls) {
  const out = [];
  for (let page = 1; page <= 200; page++) {
    const vs = apiV >= 0 ? [apiV] : VARIANTS.map((x, k) => k);
    let got = null;
    let last = null;
    for (const v of vs) {
      try {
        const r = await getText(apiUrl(v, key, svc, op, cls, page), TIMEOUT);
        if (r.status === 404) throw new Error("서비스 없음");
        got = parse(r.text);
        if (apiV < 0) apiV = v;
        break;
      } catch (e) {
        last = e;
        if (!/INVALID_REQUEST_PARAMETER/.test(e.message || "")) throw e;
      }
    }
    if (!got) throw last;
    out.push(...got.items);
    if (!got.items.length || out.length >= got.total) break;
  }
  return out;
}

/** 동시에 n개씩 */
async function pool(tasks, n) {
  const res = new Array(tasks.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, tasks.length) }, async () => {
      while (i < tasks.length) {
        const k = i++;
        try {
          res[k] = { ok: true, v: await tasks[k]() };
        } catch (e) {
          res[k] = { ok: false, e: e.message || String(e) };
        }
      }
    })
  );
  return res;
}

const cut = (v, n) => (s(v).length > n ? `${s(v).slice(0, n)}…` : s(v));
/** 승인 한 건(짧게) — [종류, 업체, 품목, 승인번호, 승인일, 형식, 분류코드] */
const packA = (kind, cls, it) => [kind, s(it.cmpyNm), s(it.gdsNm), s(it.ctfcnNo), s(it.ctfcnYmd), cut(it.ctfcnFomNm, 300), cls];
/** 취소 한 건 — [종류, 업체, 품목, 승인번호, 취소일, 형식, 사유] */
const packR = (kind, it) => [kind, s(it.cmpyNm), s(it.gdsNm), s(it.ctfcnNo), s(it.rtrcnYmd), cut(it.ctfcnFomNm, 300), cut(it.dspsCn, 200)];

/** 색인 만들기 — (승인·)취소 × 3종류 × 분류코드 12 · which: "r"(취소만) | "ar"(둘 다) */
async function build(getText, key, which = "ar") {
  const jobs = [];
  for (const [n, kind] of KINDS)
    for (const cls of CLS) {
      if (which.includes("a")) jobs.push({ t: "a", kind, cls, f: () => fetchAll(getText, key, "opnFsuplAprv", `opnFsuplAprv${n}`, cls) });
      jobs.push({ t: "r", kind, cls, f: () => fetchAll(getText, key, "opnFsuplRtrcn", `opnFsuplRtrcn${n}`, cls) });
    }
  const res = await pool(
    jobs.map((j) => j.f),
    12
  );
  const A = {};
  const R = {};
  const stat = {};
  res.forEach((r, i) => {
    const j = jobs[i];
    const sk = `${j.t === "a" ? "승인" : "취소"}·${j.kind}`;
    const st = (stat[sk] = stat[sk] || { n: 0, cls: [], err: {} });
    if (!r.ok) {
      st.err[r.e] = (st.err[r.e] || 0) + 1;
      return;
    }
    if (r.v.length) st.cls.push(j.cls);
    st.n += r.v.length;
    for (const it of r.v) {
      const no = normNo(it.ctfcnNo);
      if (!no) continue;
      const px = prefixOf(no);
      const box = j.t === "a" ? A : R;
      (box[px] = box[px] || []).push(j.t === "a" ? packA(j.kind, j.cls, it) : packR(j.kind, it));
    }
  });
  return { A, R, stat, which, at: new Date().toISOString() };
}

let mem = { a: null, r: null }; // 저장소가 없을 때(로컬) 이 서버 인스턴스에서만
const MKEY = { a: "hfls:kfi:meta", r: "hfls:kfi:rmeta" };
/** 저장소 명령을 요청 크기(약 600KB) 안에서 끊어 보냄 */
async function sendChunks(cmds) {
  let buf = [];
  let size = 0;
  for (const c of cmds) {
    const n = Buffer.byteLength(JSON.stringify(c));
    if (buf.length && size + n > 600000) {
      await pipeline(buf);
      buf = [];
      size = 0;
    }
    buf.push(c);
    size += n;
  }
  if (buf.length) await pipeline(buf);
}
/** 색인 보관 — 앞글자+연도별로 나눠 저장 */
async function save(ix) {
  const parts = ix.which.includes("a") ? ["a", "r"] : ["r"];
  for (const t of parts) mem[t] = { at: ix.at, stat: ix.stat, box: t === "a" ? ix.A : ix.R };
  if (!configured()) return;
  const cmds = [];
  if (parts.includes("a")) for (const [px, v] of Object.entries(ix.A)) cmds.push(["SET", `hfls:kfi:a:${px}`, JSON.stringify(v), "EX", TTL + 3600]);
  for (const [px, v] of Object.entries(ix.R)) cmds.push(["SET", `hfls:kfi:r:${px}`, JSON.stringify(v), "EX", TTL + 3600]);
  for (const t of parts) cmds.push(["SET", MKEY[t], JSON.stringify({ at: ix.at, stat: ix.stat }), "EX", TTL]);
  await sendChunks(cmds);
}
async function meta(t) {
  if (!configured()) return mem[t] ? { at: mem[t].at, stat: mem[t].stat } : null;
  try {
    const [m] = await pipeline([["GET", MKEY[t]]]);
    return m ? JSON.parse(m) : null;
  } catch (e) {
    return null;
  }
}
async function bucket(t, px) {
  if (!configured()) return (mem[t] && mem[t].box[px]) || [];
  const [v] = await pipeline([["GET", `hfls:kfi:${t}:${px}`]]);
  return v ? JSON.parse(v) : [];
}

/** 색인을 준비(없거나 하루 지났으면 새로 받음, force면 무조건) · t: "a"(승인+취소) | "r"(취소) */
async function ready(getText, key, force, t = "a") {
  const m = await meta(t);
  if (m && !force) return m;
  // 여러 사람이 동시에 새로 받지 않게 잠금
  if (configured()) {
    const [lock] = await pipeline([["SET", `hfls:kfi:lock:${t}`, "1", "NX", "EX", 90]]);
    if (!lock && m) return m;
  }
  const ix = await build(getText, key, t === "a" ? "ar" : "r");
  await save(ix);
  return { at: ix.at, stat: ix.stat };
}

// ---------- 기술원 누리집 「승인번호조회」 ----------
const SITE = "https://www.kfi.or.kr/portal/openDataCtfcnAprv/openDataCtfcnAprv/opnCtfcnAprv.do";
const SITE_VIEW = `${SITE}?menuNo=500362`;
const ent = (v) =>
  s(v)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
/** 누리집 검색 결과 → { items:[{cmpy,gds,no,ymd,fom}], total } */
function parseSite(html) {
  const h = s(html);
  const tb = /<tbody[^>]*>([\s\S]*?)<\/tbody>/i.exec(h);
  if (!tb && !/승인\(인정\)번호/.test(h)) throw new Error("누리집 화면 형식이 바뀌었습니다");
  const items = [];
  for (const tr of (tb ? tb[1] : "").split(/<tr[\s>]/i).slice(1)) {
    const dd = [...tr.matchAll(/<dd[^>]*>([\s\S]*?)<\/dd>/gi)].map((m) => ent(m[1]));
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => ent(m[1]));
    const first = /<span[^>]*>([\s\S]*?)<\/span>/i.exec(tr); // 업체명(PC 화면 칸)
    const v = dd.length >= 5 ? dd : td.length >= 5 ? [first ? ent(first[1]) : td[0], ...td.slice(1)] : null;
    if (!v || !v[2]) continue;
    items.push({ cmpy: v[0], gds: v[1], no: v[2], ymd: v[3].replace(/\./g, "-"), fom: cut(v[4], 300) });
  }
  const t = /전체글\s*:?\s*(?:<[^>]*>\s*)*([\d,]+)/.exec(h);
  return { items, total: t ? parseInt(t[1].replace(/,/g, ""), 10) : items.length };
}
async function siteGet(url) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; hfls.vercel.app)", Accept: "text/html,*/*", "Accept-Language": "ko-KR,ko" } });
    return { status: r.status, text: await r.text() };
  } catch (e) {
    if (e.name === "AbortError") throw new Error("시간 초과");
    // (v2.69.2) 「fetch failed」만으로는 원인을 알 수 없어 속 원인(코드·내용)을 붙임 — 예: UND_ERR_CONNECT_TIMEOUT, ECONNRESET, UNABLE_TO_VERIFY_LEAF_SIGNATURE
    const c = e && e.cause;
    const detail = c ? [c.code, c.message].filter(Boolean).join(" ") : "";
    throw new Error(detail ? `${e.message || "fetch failed"} — ${detail.slice(0, 160)}` : e.message || String(e));
  } finally {
    clearTimeout(tm);
  }
}
/** 번호로 누리집 검색(포함 검색이라 여러 쪽일 수 있음 — 같은 번호가 나올 때까지 최대 5쪽) */
async function siteSearch(get, raw) {
  const n = normNo(raw);
  const rows = [];
  let total = 0;
  for (let pi = 1; pi <= 5; pi++) {
    const r = await get(`${SITE}?menuNo=500362&searchYn=Y&ctfcnNo=${encodeURIComponent(s(raw))}&pageIndex=${pi}`);
    if (r.status >= 400) throw new Error(`응답 ${r.status}`);
    const p = parseSite(r.text);
    total = p.total;
    rows.push(...p.items);
    if (!p.items.length || rows.length >= total || rows.some((x) => normNo(x.no) === n)) break;
  }
  return { rows, total };
}

// ---------- 기술원 누리집 「합격표시조회」 ----------
const MARK = "https://www.kfi.or.kr/portal/openData/openData";
const PURPOSE = { "009001": "감리", "009002": "소방검사", "009003": "소비자", "009004": "기타" };
/** 목록 → [{ gds, cmpy, fom, tic, rcpt, gb }] */
function parseMarkList(html) {
  const h = s(html);
  const m = /합격표시결과 목록[\s\S]*?<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(h);
  if (!m) throw new Error("누리집 화면 형식이 바뀌었습니다");
  const out = [];
  for (const tr of m[1].split(/<tr[\s>]/i).slice(1)) {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1]);
    if (td.length < 3) continue;
    const a = /openDataView\('([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/.exec(tr) || [];
    out.push({ gds: ent(td[0]), cmpy: ent(td[1]), fom: cut(ent(td[2]), 300), tic: s(a[1]), rcpt: s(a[2]), gb: s(a[3]) });
  }
  return out;
}
/** 상세(제품정보·검사정보) — 검사자 이름은 빼고 날짜만 */
function parseMarkDetail(html) {
  const o = {};
  for (const m of s(html).matchAll(/<th[^>]*class="th-2"[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi)) o[ent(m[1])] = ent(m[2]);
  const two = (v) => s(v).split(/\s*\/\s*/);
  const only = (v) => (/에한해/.test(s(v)) ? "" : s(v));
  const [aprvNo, aprvYmd] = two(o["승인번호 및 승인일자"]);
  const [rcptNo, rcptYmd] = two(o["접수번호 및 접수일자"]);
  const insp = two(o["검사자 및 검사일자"]);
  return {
    aprvNo: s(aprvNo),
    aprvYmd: s(aprvYmd).replace(/\./g, "-"),
    fomNm: s(o["형식명"]),
    inspKind: s(o["검사종류"]),
    rcptNo: s(rcptNo),
    rcptYmd: s(rcptYmd).replace(/\./g, "-"),
    inspYmd: s(insp[insp.length - 1]).replace(/\./g, "-"),
    lot: only(o["로트번호 또는 제조번호"]),
    qty: only(o["수량"]),
    passNo: only(o["합격번호"]),
    verdict: s(o["종합판정"]),
  };
}
/** 합격표시 확인 → { status: ok|none, pf, pn, purpose, items:[{…목록, …상세}], view } */
async function mark(pfRaw, pnRaw, purpose, get = siteGet) {
  const pf = s(pfRaw).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12);
  const pn = s(pnRaw).replace(/\D/g, "").slice(0, 10);
  const pp = PURPOSE[purpose] ? purpose : "009002";
  if (!pf || !pn) return { status: "none", pf, pn, purpose: PURPOSE[pp], items: [], view: `${MARK}/opnPsmrk.do?menuNo=500336` };
  const q = (p) => new URLSearchParams({ menuNo: "500336", searchGb: "01", hisMode: "Y", serMode: "Y", prfc: p, psmrkNo: pn, checkPurpose: pp });
  let list = [];
  for (const p of [...new Set([pf, pf.replace(/-/g, "")])]) {
    const r = await get(`${MARK}/opnPsmrk.do?${q(p)}`);
    if (r.status >= 400) throw new Error(`응답 ${r.status}`);
    list = parseMarkList(r.text);
    if (list.length) break;
  }
  const items = [];
  for (const it of list.slice(0, 3)) {
    let d = {};
    if (it.tic && it.rcpt && it.gb !== "4" && it.gb !== "5") {
      try {
        const p = q(pf);
        p.set("ticWrtsCd", it.tic);
        p.set("inspRcptNo", it.rcpt);
        const r = await get(`${MARK}/opnPsmrkDtl.do?${p}`);
        if (r.status < 400) d = parseMarkDetail(r.text);
      } catch (e) {
        d = {};
      }
    }
    items.push({ gds: it.gds, cmpy: it.cmpy, fom: it.fom, ...d });
  }
  return { status: items.length ? "ok" : "none", pf, pn, purpose: PURPOSE[pp], items, view: `${MARK}/opnPsmrk.do?menuNo=500336` };
}

const unpackA = ([kind, cmpy, gds, no, ymd, fom, cls]) => ({ kind, cmpy, gds, no, ymd, fom, cls });
const unpackR = ([kind, cmpy, gds, no, ymd, fom, why]) => ({ kind, cmpy, gds, no, ymd, fom, why });

/** 승인번호 확인 → { status: ok|cancel|none, src: site|api, aprv, related, rtrcn, near, at, stat, siteErr } */
async function check(getText, key, raw, force, get = siteGet) {
  const n = normNo(raw);
  const px = prefixOf(n);
  // ① 누리집(실시간)
  let site = null;
  let siteErr = "";
  if (n) {
    try {
      site = await siteSearch(get, raw);
    } catch (e) {
      siteErr = e.message || String(e);
    }
  }
  // ② 공공데이터 색인 — 누리집이 되면 취소 정보만, 안 되면 승인·취소 모두
  const t = site ? "r" : "a";
  let m = null;
  let idxErr = "";
  try {
    m = await ready(getText, key, force, t);
  } catch (e) {
    idxErr = e.message || String(e);
    if (!site) throw e;
  }
  const R = m && n ? (await bucket("r", px)).filter((x) => normNo(x[3]) === n).map(unpackR) : [];
  let A = [];
  let related = [];
  let near = [];
  if (site) {
    A = site.rows.filter((x) => normNo(x.no) === n);
    related = site.rows.filter((x) => normNo(x.no).startsWith(`${n}-`));
  } else if (n) {
    const a = await bucket("a", px);
    A = a.filter((x) => normNo(x[3]) === n).map(unpackA);
    related = a.filter((x) => normNo(x[3]).startsWith(`${n}-`)).map(unpackA);
    if (!A.length && !R.length) near = [...new Set(a.map((x) => s(x[3])).filter((x) => normNo(x).replace(/\D/g, "") === n.replace(/\D/g, "")))].slice(0, 5);
  }
  return {
    status: R.length ? "cancel" : A.length ? "ok" : site ? "none" : "unknown",
    src: site ? "site" : "api",
    no: n,
    aprv: A,
    related: related.slice(0, 10),
    rtrcn: R,
    near,
    siteErr,
    apiVariant: apiVariant() >= 0 ? apiVariant() + 1 : 0,
    idxErr,
    view: SITE_VIEW,
    at: m ? m.at : "",
    stat: m ? m.stat : {},
  };
}

module.exports = { check, mark, PURPOSE, ready, normNo, prefixOf, parse, parseSite, parseMarkList, parseMarkDetail, build, _t: { packA, packR, pool, resetApi: () => (apiV = -1) } };
