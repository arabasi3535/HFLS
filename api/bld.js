// 건축물대장 조회(v2.56.0) — 「건축물대장」 탭 → 기존 건축물 산정 입력
//  · op=addr&q=주소     : 행정안전부 주소검색 API(business.juso.go.kr) → 법정동코드·지번
//  · op=bld&sigunguCd=&bjdongCd=&platGbCd=&bun=&ji= : 국토교통부 건축HUB
//      - 건축물대장정보 서비스(BldRgstHubService): 표제부·총괄표제부·층별개요
//      - 건축인허가정보 서비스(ArchPmsHubService): 기본개요(신축·증축·용도변경 등 이력)
//  · 키는 서버 환경변수에만: BLD_KEY(공공데이터포털 일반 인증키 Decoding), JUSO_KEY(주소검색 승인키)
//  · 소유자·건축주 등 개인 정보는 받지도 돌려주지도 않음 — 건축물 개요 항목만 골라 돌려줌
//  · 자료 갱신: 건축HUB는 세움터 자료를 매월 수집(실시간 아님)
//  · debug=1: 각 서비스 첫 항목의 필드 이름만(값 없음) — 필드 확인용
const { configured, pipeline, clientIp } = require("./_redis");

const HUB = "https://apis.data.go.kr/1613000";
const JUSO = "https://business.juso.go.kr/addrlink/addrLinkApi.do";
const TIMEOUT = 9000;

const bldKey = () => {
  const k = (process.env.BLD_KEY || "").trim();
  if (!k) return "";
  // Encoding 키를 넣었어도 한 번만 인코딩되도록 되돌림
  try {
    return /%[0-9A-Fa-f]{2}/.test(k) ? decodeURIComponent(k) : k;
  } catch (e) {
    return k;
  }
};
const jusoKey = () => (process.env.JUSO_KEY || "").trim();

async function getText(url, timeout = TIMEOUT) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { "User-Agent": "Mozilla/5.0 (hfls.vercel.app)", Referer: "https://hfls.vercel.app/", Accept: "application/json, */*" } });
    const text = await r.text();
    return { status: r.status, text };
  } finally {
    clearTimeout(t);
  }
}

const arr = (v) => (Array.isArray(v) ? v : v && typeof v === "object" ? [v] : []);
const s = (v) => (v == null ? "" : String(v).trim());
const num = (v) => {
  const n = parseFloat(String(v == null ? "" : v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const ymd = (v) => {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(s(v));
  return m && m[1] !== "0000" && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : "";
};

/** 공공데이터포털 응답 → { items, total } (오류면 throw — 메시지는 포털 오류 코드 그대로) */
function parseHub(text) {
  const t = String(text || "").trim();
  if (!t) throw new Error("빈 응답");
  if (t.startsWith("<")) {
    const pick = (tag) => {
      const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(t);
      return m ? m[1].trim() : "";
    };
    const code = pick("resultCode");
    if (code === "00" || code === "0") throw new Error("XML 응답(형식 확인 필요)");
    throw new Error(pick("returnAuthMsg") || pick("errMsg") || pick("resultMsg") || "포털 오류(XML)");
  }
  let j;
  try {
    j = JSON.parse(t);
  } catch (e) {
    throw new Error(`응답 해석 실패: ${t.slice(0, 80)}`);
  }
  const resp = j.response || j;
  const hd = resp.header || {};
  const code = s(hd.resultCode);
  if (code && code !== "00" && code !== "0") throw new Error(s(hd.resultMsg) || `오류 코드 ${code}`);
  if (!resp.body && (j.resultMsg || j.errMsg || j.message)) throw new Error(s(j.resultMsg || j.errMsg || j.message));
  const body = resp.body || {};
  const items = arr(body.items && typeof body.items === "object" ? body.items.item : null);
  return { items, total: parseInt(body.totalCount, 10) || items.length };
}

/** 한 서비스·오퍼레이션 전체 페이지(최대 10쪽 × 100건) */
async function hubAll(svc, op, loc) {
  const out = [];
  let total = 0;
  for (let page = 1; page <= 10; page++) {
    const p = new URLSearchParams({ serviceKey: bldKey(), ...loc, _type: "json", numOfRows: "100", pageNo: String(page) });
    const url = `${HUB}/${svc}/${op}?${p.toString()}`;
    let { status, text } = await getText(url);
    if (status >= 500 || !String(text || "").trim()) ({ status, text } = await getText(url)); // 포털 일시 오류·빈 응답 — 한 번 다시
    if (status >= 500) throw new Error(`포털 응답 ${status}`);
    const r = parseHub(text);
    total = r.total;
    out.push(...r.items);
    if (!r.items.length || out.length >= total) break;
  }
  return { items: out, total };
}

// ---------- 필드 고르기(개인 정보 없음) ----------
const titleOf = (x) => ({
  pk: s(x.mgmBldrgstPk),
  loc: { sigunguCd: s(x.sigunguCd), bjdongCd: s(x.bjdongCd), platGbCd: s(x.platGbCd) || "0", bun: s(x.bun), ji: s(x.ji) },
  regstrGb: s(x.regstrGbCdNm), // 일반·집합
  regstrKind: s(x.regstrKindCdNm), // 일반건축물·표제부·총괄표제부
  mainAtch: s(x.mainAtchGbCdNm), // 주건축물·부속건축물
  bldNm: s(x.bldNm),
  dongNm: s(x.dongNm),
  platPlc: s(x.platPlc),
  newPlatPlc: s(x.newPlatPlc),
  mainPurps: s(x.mainPurpsCdNm),
  mainPurpsCd: s(x.mainPurpsCd),
  etcPurps: s(x.etcPurps),
  totArea: num(x.totArea),
  archArea: num(x.archArea),
  platArea: num(x.platArea),
  grnd: parseInt(x.grndFlrCnt, 10) || 0,
  ugrnd: parseInt(x.ugrndFlrCnt, 10) || 0,
  heit: num(x.heit),
  strct: s(x.strctCdNm),
  roof: s(x.roofCdNm),
  hhld: parseInt(x.hhldCnt, 10) || 0,
  fmly: parseInt(x.fmlyCnt, 10) || 0,
  ho: parseInt(x.hoCnt, 10) || 0,
  pmsDay: ymd(x.pmsDay),
  stcnsDay: ymd(x.stcnsDay),
  useAprDay: ymd(x.useAprDay),
  elvt: (parseInt(x.rideUseElvtCnt, 10) || 0) + (parseInt(x.emgenUseElvtCnt, 10) || 0),
  crtnDay: ymd(x.crtnDay),
});
const recapOf = (x) => ({
  pk: s(x.mgmBldrgstPk),
  bldNm: s(x.bldNm),
  mainPurps: s(x.mainPurpsCdNm),
  etcPurps: s(x.etcPurps),
  totArea: num(x.totArea),
  platArea: num(x.platArea),
  mainBldCnt: parseInt(x.mainBldCnt, 10) || 0,
  atchBldCnt: parseInt(x.atchBldCnt, 10) || 0,
  hhld: parseInt(x.hhldCnt, 10) || 0,
  pmsDay: ymd(x.pmsDay),
  useAprDay: ymd(x.useAprDay),
  crtnDay: ymd(x.crtnDay),
});
const floorOf = (x) => ({
  pk: s(x.mgmBldrgstPk),
  dongNm: s(x.dongNm),
  gb: s(x.flrGbCd), // 10 지하 · 20 지상 · 30 옥탑
  gbNm: s(x.flrGbCdNm),
  no: parseInt(x.flrNo, 10) || 0,
  noNm: s(x.flrNoNm),
  mainAtch: s(x.mainAtchGbCdNm),
  mainPurps: s(x.mainPurpsCdNm), // 층별개요는 세부 용도명(아파트·영유아보육시설 등) — 큰 분류는 코드 앞 2자리
  mainPurpsCd: s(x.mainPurpsCd),
  etcPurps: s(x.etcPurps),
  area: num(x.area),
  exct: s(x.areaExctYn) === "1" || s(x.areaExctYn).toUpperCase() === "Y",
});
// 건축구분코드(건축HUB 용어 설명 — 건축인허가 층별개요)
const ARCH_GB = { "0100": "신축", "0200": "증축", "0300": "개축", "0400": "재축", "0500": "이전", "0600": "대수선", "0700": "용도변경", "0800": "발코니구조변경", "2000": "허가·신고사항 변경", "3000": "가설건축물 축조" };
const pmsOf = (x) => ({
  pk: s(x.mgmPmsrgstPk),
  archGb: s(x.archGbCdNm) || ARCH_GB[s(x.archGbCd)] || (s(x.archGbCd) ? `코드 ${s(x.archGbCd)}` : ""), // 신축·증축·개축·재축·대수선·용도변경 …
  archGbCd: s(x.archGbCd),
  bldNm: s(x.bldNm),
  mainPurps: s(x.mainPurpsCdNm),
  totArea: num(x.totArea),
  archArea: num(x.archArea),
  pmsDay: ymd(x.archPmsDay || x.pmsDay),
  stcnsDay: ymd(x.realStcnsDay || x.stcnsDay || x.stcnsSchedDay),
  useAprDay: ymd(x.useAprDay),
});
/** 필드 이름만(값 없음) — debug */
const keysOf = (items) => (items[0] ? Object.keys(items[0]).sort() : []);

// ---------- 호출 제한(IP당 10분 60회 — 주소 검색·대장 조회 합산) ----------
async function rateOk(req) {
  if (!configured()) return true;
  try {
    const k = `hfls:bld:rl:${clientIp(req)}`;
    const [n] = await pipeline([["INCR", k]]);
    if (n === 1) await pipeline([["EXPIRE", k, 600]]);
    return n <= 60;
  } catch (e) {
    return true;
  }
}

/** 주소검색 → 후보 목록 */
async function addr(q) {
  const keyword = String(q || "")
    .replace(/[%=><[\]{}'"`;\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (keyword.length < 2) return { error: "주소를 두 글자 이상 입력하십시오.", code: 400 };
  const p = new URLSearchParams({ confmKey: jusoKey(), currentPage: "1", countPerPage: "20", keyword, resultType: "json" });
  const { text } = await getText(`${JUSO}?${p.toString()}`);
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    return { error: "주소검색 응답을 해석하지 못했습니다.", code: 502 };
  }
  const r = j.results || {};
  const cm = r.common || {};
  if (s(cm.errorCode) !== "0") return { error: `주소검색 오류: ${s(cm.errorMessage) || s(cm.errorCode)}`, code: 502 };
  const list = arr(r.juso).map((x) => {
    const adm = s(x.admCd);
    return {
      road: s(x.roadAddrPart1) || s(x.roadAddr),
      jibun: s(x.jibunAddr),
      bdNm: s(x.bdNm),
      zip: s(x.zipNo),
      sigunguCd: adm.slice(0, 5),
      bjdongCd: adm.slice(5, 10),
      platGbCd: s(x.mtYn) === "1" ? "1" : "0",
      bun: s(x.lnbrMnnm).padStart(4, "0"),
      ji: (s(x.lnbrSlno) || "0").padStart(4, "0"),
    };
  });
  return { ok: true, total: parseInt(cm.totalCount, 10) || list.length, list };
}

/** 건축물대장(표제부·총괄표제부·층별개요) + 인허가 이력 */
async function bld(qy, debug) {
  const loc = {
    sigunguCd: s(qy.sigunguCd),
    bjdongCd: s(qy.bjdongCd),
    platGbCd: s(qy.platGbCd) === "1" ? "1" : s(qy.platGbCd) === "2" ? "2" : "0",
    bun: s(qy.bun).padStart(4, "0"),
    ji: (s(qy.ji) || "0").padStart(4, "0"),
  };
  if (!/^\d{5}$/.test(loc.sigunguCd) || !/^\d{5}$/.test(loc.bjdongCd) || !/^\d{4}$/.test(loc.bun) || !/^\d{4}$/.test(loc.ji)) return { error: "지번 코드(시군구·법정동·번·지)를 확인하십시오.", code: 400 };
  const [ti, re, fl, pm] = await Promise.allSettled([
    hubAll("BldRgstHubService", "getBrTitleInfo", loc),
    hubAll("BldRgstHubService", "getBrRecapTitleInfo", loc),
    hubAll("BldRgstHubService", "getBrFlrOulnInfo", loc),
    hubAll("ArchPmsHubService", "getApBasisOulnInfo", loc),
  ]);
  if (ti.status === "rejected") return { error: `건축물대장 조회 실패: ${ti.reason.message}`, code: 502 };
  if (debug) {
    const k = (r) => (r.status === "fulfilled" ? keysOf(r.value.items) : `오류: ${r.reason.message}`);
    return { ok: true, debug: { title: k(ti), recap: k(re), floor: k(fl), pms: k(pm) } };
  }
  const titles = ti.value.items.map(titleOf);
  const recap = re.status === "fulfilled" && re.value.items.length ? recapOf(re.value.items[0]) : null;
  // 총괄표제부의 주건축물 수보다 적게 나오면 같은 번지의 다른 지(부속지번 등)에서 찾아봄
  let others = [];
  const mains = titles.filter((t) => !/부속/.test(t.mainAtch)).length;
  if (recap && recap.mainBldCnt > mains) {
    try {
      const { ji, ...noJi } = loc; // eslint-disable-line no-unused-vars
      const r = await hubAll("BldRgstHubService", "getBrTitleInfo", noJi);
      const have = new Set(titles.map((t) => t.pk));
      others = r.items.map(titleOf).filter((t) => t.pk && !have.has(t.pk)).slice(0, 40);
    } catch (e) {
      others = [];
    }
  }
  const out = {
    ok: true,
    loc,
    titles,
    recap,
    others,
    floors: fl.status === "fulfilled" ? fl.value.items.map(floorOf) : [],
    floorErr: fl.status === "rejected" ? fl.reason.message : "",
    pms: pm.status === "fulfilled" ? pm.value.items.map(pmsOf).sort((a, b) => (a.pmsDay < b.pmsDay ? -1 : a.pmsDay > b.pmsDay ? 1 : 0)) : [],
    pmsErr: pm.status === "rejected" ? pm.reason.message : "",
    crtnDay: titles.map((t) => t.crtnDay).filter(Boolean).sort().pop() || "",
  };
  return out;
}

module.exports = async (req, res) => {
  const qy = req.query || {};
  const send = (code, out, cache) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", cache || "no-store");
    return res.status(code).send(JSON.stringify(out));
  };
  const op = s(qy.op);
  if (op !== "addr" && op !== "bld") return send(400, { ok: false, error: "op=addr(주소 검색) 또는 op=bld(대장 조회)" });
  if (op === "addr" && !jusoKey()) return send(503, { ok: false, error: "서버에 주소검색 승인키(JUSO_KEY)가 설정되지 않았습니다." });
  if (op === "bld" && !bldKey()) return send(503, { ok: false, error: "서버에 공공데이터포털 인증키(BLD_KEY)가 설정되지 않았습니다." });
  if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
  try {
    const r = op === "addr" ? await addr(qy.q) : await bld(qy, s(qy.debug) === "1");
    if (r.error) return send(r.code || 400, { ok: false, error: r.error });
    // 대장 자료는 월 단위 갱신 — 같은 지번은 하루 동안 캐시
    return send(200, r, op === "bld" && !r.debug ? "public, s-maxage=86400, stale-while-revalidate=86400" : "no-store");
  } catch (e) {
    const msg = e && e.name === "AbortError" ? "응답 시간 초과" : (e && e.message) || "오류";
    return send(502, { ok: false, error: `${op === "addr" ? "주소검색" : "건축물대장"} 서버 응답을 받지 못했습니다(${msg}).` });
  }
};
module.exports._t = { parseHub, titleOf, floorOf, pmsOf, ymd };
