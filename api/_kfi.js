// ============================================================
// (v2.67.0) 소방용품 승인번호 확인 — 한국소방산업기술원 공공데이터(apis.data.go.kr/B552486)
//  · 소방용품 승인정보(opnFsuplAprv01 형식승인 · 02 성능인증 · 03 KFI인정)
//  · 소방용품 승인취소 정보(opnFsuplRtrcn01 · 02 · 03)
//  · 두 API 모두 승인번호로 바로 찾는 변수가 없음(필수: fromAprv·toAprv·gdsClCd 품목 분류코드) →
//    분류코드 01~12 전체를 받아 승인번호로 묶은 색인을 저장소(Redis)에 하루 보관하고 그 안에서 찾음
//  · 02·03 오퍼레이션 이름과 분류코드 범위는 포털 화면(01만 공개 예시)에서 미루어 정함 — 없으면 「없음」으로 넘어감
//  · 키: BLD_KEY(공공데이터포털 일반 인증키) — 활용신청한 서비스만 응답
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
const PER = 1000;
const TIMEOUT = 12000;

const s = (v) => (v == null ? "" : String(v).trim());
/** 승인번호 표기 맞추기 — 공백 없앰, 여러 가지 줄표를 「-」로, 영문 대문자 */
const normNo = (v) =>
  s(v)
    .replace(/\s+/g, "")
    .replace(/[‐-―−－~〜]/g, "-")
    .toUpperCase();
/** 앞쪽 글자(숫자 전) — 「소공20-17」 → 「소공」 */
const prefixOf = (no) => (/^[^\d]*/.exec(normNo(no)) || [""])[0] || "_";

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

/** 한 오퍼레이션 · 한 분류코드의 모든 쪽 */
async function fetchAll(getText, key, svc, op, cls) {
  const out = [];
  const to = ymd8(new Date(Date.now() + 9 * 3600 * 1000));
  for (let page = 1; page <= 20; page++) {
    const p = new URLSearchParams({ serviceKey: key, pageNo: String(page), numOfRows: String(PER), fromAprv: "19700101", toAprv: to, gdsClCd: cls, type: "json", _type: "json" });
    const r = await getText(`${BASE}/${svc}/${op}?${p}`, TIMEOUT);
    if (r.status === 404) throw new Error("서비스 없음");
    const { items, total } = parse(r.text);
    out.push(...items);
    if (!items.length || out.length >= total) break;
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

/** 색인 만들기 — 승인·취소 × 3종류 × 분류코드 12 */
async function build(getText, key) {
  const jobs = [];
  for (const [n, kind] of KINDS)
    for (const cls of CLS) {
      jobs.push({ t: "a", kind, cls, f: () => fetchAll(getText, key, "opnFsuplAprv", `opnFsuplAprv${n}`, cls) });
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
  return { A, R, stat, at: new Date().toISOString() };
}

let mem = null; // 저장소가 없을 때(로컬) 이 서버 인스턴스에서만
/** 색인 보관 — 앞글자별로 나눠 저장(한 값이 너무 커지지 않게) */
async function save(ix) {
  mem = ix;
  if (!configured()) return;
  const cmds = [];
  for (const [px, v] of Object.entries(ix.A)) cmds.push(["SET", `hfls:kfi:a:${px}`, JSON.stringify(v), "EX", TTL + 3600]);
  for (const [px, v] of Object.entries(ix.R)) cmds.push(["SET", `hfls:kfi:r:${px}`, JSON.stringify(v), "EX", TTL + 3600]);
  cmds.push(["SET", "hfls:kfi:meta", JSON.stringify({ at: ix.at, stat: ix.stat, px: Object.keys(ix.A).length }), "EX", TTL]);
  for (let i = 0; i < cmds.length; i += 40) await pipeline(cmds.slice(i, i + 40));
}
async function meta() {
  if (!configured()) return mem ? { at: mem.at, stat: mem.stat } : null;
  try {
    const [m] = await pipeline([["GET", "hfls:kfi:meta"]]);
    return m ? JSON.parse(m) : null;
  } catch (e) {
    return null;
  }
}
async function bucket(px) {
  if (!configured()) return mem ? { a: mem.A[px] || [], r: mem.R[px] || [] } : { a: [], r: [] };
  const [a, r] = await pipeline([
    ["GET", `hfls:kfi:a:${px}`],
    ["GET", `hfls:kfi:r:${px}`],
  ]);
  return { a: a ? JSON.parse(a) : [], r: r ? JSON.parse(r) : [] };
}

/** 색인을 준비(없거나 하루 지났으면 새로 받음, force면 무조건) */
async function ready(getText, key, force) {
  const m = await meta();
  if (m && !force) return m;
  // 여러 사람이 동시에 새로 받지 않게 1분 잠금
  if (configured()) {
    const [lock] = await pipeline([["SET", "hfls:kfi:lock", "1", "NX", "EX", 90]]);
    if (!lock && m) return m;
  }
  const ix = await build(getText, key);
  await save(ix);
  return { at: ix.at, stat: ix.stat };
}

/** 승인번호 확인 → { status: ok|cancel|none, aprv, rtrcn, at, stat } */
async function check(getText, key, no, force) {
  const n = normNo(no);
  const m = await ready(getText, key, force);
  if (!n) return { status: "none", no: n, aprv: [], rtrcn: [], at: m.at, stat: m.stat };
  const { a, r } = await bucket(prefixOf(n));
  const A = a
    .filter((x) => normNo(x[3]) === n)
    .map(([kind, cmpy, gds, ctfcnNo, ymd, fom, cls]) => ({ kind, cmpy, gds, no: ctfcnNo, ymd, fom, cls }));
  const R = r
    .filter((x) => normNo(x[3]) === n)
    .map(([kind, cmpy, gds, ctfcnNo, ymd, fom, why]) => ({ kind, cmpy, gds, no: ctfcnNo, ymd, fom, why }));
  // 같은 번호의 비슷한 표기(앞글자 같고 숫자만 같은 것) — 오타 도움
  const near = A.length || R.length ? [] : [...new Set(a.map((x) => s(x[3])).filter((x) => normNo(x).replace(/\D/g, "") === n.replace(/\D/g, "")))].slice(0, 5);
  return { status: R.length ? "cancel" : A.length ? "ok" : "none", no: n, aprv: A, rtrcn: R, near, at: m.at, stat: m.stat };
}

module.exports = { check, ready, normNo, prefixOf, parse, build, _t: { packA, packR, pool } };
