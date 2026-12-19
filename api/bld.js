// 건축물대장 조회(v2.56.0) — 「건축물대장」 탭 → 기존 건축물 산정 입력
//  · op=addr&q=주소     : 행정안전부 주소검색 API(business.juso.go.kr) → 법정동코드·지번
//  · op=bld&sigunguCd=&bjdongCd=&platGbCd=&bun=&ji= : 국토교통부 건축HUB
//      - 건축물대장정보 서비스(BldRgstHubService): 표제부·총괄표제부·층별개요
//      - 건축인허가정보 서비스(ArchPmsHubService): 기본개요(신축·증축·용도변경 등 이력)
//  · 키는 서버 환경변수에만: BLD_KEY(공공데이터포털 일반 인증키 Decoding), JUSO_KEY(주소검색 승인키)
//  · 소유자·건축주 등 개인 정보는 받지도 돌려주지도 않음 — 건축물 개요 항목만 골라 돌려줌
//  · 자료 갱신: 건축HUB는 세움터 자료를 매월 수집(실시간 아님)
//      - (v2.58.0) 건축물대장 부속지번 — 이 대장에 묶인 다른 필지 / 표제부가 없으면 법정동 부속지번에서 「이 지번을 부속지번으로 둔 대장」을 찾음
//      - (v2.58.0) 건축인허가 동별·층별개요 — 허가(신축·증축·용도변경 등) 당시 층별 용도·면적
//      - (v2.58.0) 주택인허가정보 서비스(HsPmsHubService) 기본개요 — 주택건설사업계획승인(공동주택) — 활용신청 안 했으면 hpErr만
//  · (v2.58.0) op=biz&rn=도로명&mn=본번&sn=부번&sgg=시군구[&grp=multi|use|haz] : 행정안전부 지방행정 인허가(apis.data.go.kr/1741000) —
//      다중이용업 업종(BIZ) 영업 중인 업소를 도로명주소로 찾음. 업종마다 활용신청이 따로 필요(안 했으면 「미신청」으로 표시)
//  · debug=1: 각 서비스 첫 항목의 필드 이름만(값 없음) — 필드 확인용
//  · (v2.38.37) op=geo&q=주소 : 주소검색 → PNU → 연속지적도 필지 가운데 위치(현장 확인 소재지 지도 보기)
//  · (v2.38.35) op=vw : 브이월드 배경지도 설정(키가 없으면 ready:false) · op=pnu&x=경도&y=위도 : 그 위치의 필지(연속지적도) → 법정동코드·지번
//      — 키는 서버 환경변수 VWORLD_KEY(브이월드 인증키). 배경지도 그림은 브라우저가 브이월드에서 바로 받으므로 키가 화면에 전달됨(브이월드는 등록한 서비스 URL로 사용을 제한)
//  · (v2.61.0) 공무원용만: k=확인값(api/_gov.js) 필요 · 결과는 저장소(Redis)에도 캐시 · 공공데이터·주소검색 실제 호출 수를 날짜별로 셈
const crypto = require("crypto");
const { configured, pipeline, clientIp, adminOk, todayKST } = require("./_redis");
const { tokenOk } = require("./_gov");
const kfi = require("./_kfi"); // (v2.67.0) 소방용품 승인번호 확인
const vw = require("./_vworld"); // (v2.38.35) 브이월드 지도 검색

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

// (v2.61.0) 실제로 바깥 서버를 부른 횟수 — 요청이 끝날 때 저장소에 날짜별로 더함(관리자 「사용 신청」 화면에 표시)
const calls = { data: 0, juso: 0 };
async function getText(url, timeout = TIMEOUT) {
  if (!url.includes("vworld.kr")) calls[url.startsWith(JUSO) ? "juso" : "data"] += 1; // (v2.38.35) 브이월드 호출은 공공데이터 횟수에 넣지 않음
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

/** (v2.58.1) 16자리 넘는 숫자(관리 PK 등)는 문자열로 — JSON 숫자로 읽으면 1.000000000000001e+21처럼 뭉개져 허가끼리 섞임 */
const safeBig = (t) => t.replace(/([:[,]\s*)(-?\d{16,})(?=\s*[,}\]])/g, '$1"$2"');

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
    j = JSON.parse(safeBig(t));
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
    // 포털 일시 오류(503)·빈 응답 — 잠깐 쉬고 두 번까지 다시(2026.12.5. 동시 조회 때 503 실측)
    for (let t = 0; t < 2 && (status >= 500 || !String(text || "").trim()); t++) {
      await new Promise((ok) => setTimeout(ok, 400 + t * 600 + Math.floor(Math.random() * 300)));
      ({ status, text } = await getText(url));
    }
    if (status >= 500) throw new Error(`포털 응답 ${status}`);
    if (status === 401 || status === 403) throw new Error(`활용신청 필요(${status})`);
    const r = parseHub(text);
    total = r.total;
    out.push(...r.items);
    if (!r.items.length || out.length >= total) break;
  }
  return { items: out, total };
}

/** 법정동 전체 부속지번(최대 30쪽 × 100건, 2쪽부터 10쪽씩 동시에) */
async function hubWide(svc, op, loc, maxPages = 30) {
  const one = async (page) => {
    const p = new URLSearchParams({ serviceKey: bldKey(), ...loc, _type: "json", numOfRows: "100", pageNo: String(page) });
    const url = `${HUB}/${svc}/${op}?${p.toString()}`;
    let { status, text } = await getText(url);
    if (status >= 500 || !String(text || "").trim()) ({ status, text } = await getText(url));
    if (status >= 500) throw new Error(`포털 응답 ${status}`);
    if (status === 401 || status === 403) throw new Error(`활용신청 필요(${status})`);
    return parseHub(text);
  };
  const first = await one(1);
  const pages = Math.min(Math.ceil(first.total / 100), maxPages);
  const out = [...first.items];
  for (let p0 = 2; p0 <= pages; p0 += 10) {
    const batch = [];
    for (let pg = p0; pg < p0 + 10 && pg <= pages; pg++) batch.push(one(pg));
    for (const r of await Promise.all(batch)) out.push(...r.items);
  }
  return { items: out, total: first.total, partial: first.total > maxPages * 100 };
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
// (v2.58.0) 부속지번 — 대장(mgmBldrgstPk)에 묶인 다른 필지
const lot4 = (v) => (s(v) || "0").padStart(4, "0");
const atchOf = (x) => ({
  pk: s(x.mgmBldrgstPk),
  loc: { sigunguCd: s(x.atchSigunguCd) || s(x.sigunguCd), bjdongCd: s(x.atchBjdongCd) || s(x.bjdongCd), platGbCd: s(x.atchPlatGbCd) || "0", bun: lot4(x.atchBun), ji: lot4(x.atchJi) },
  etc: s(x.atchEtcJibunNm), // 블록·로트 등 지번 외 표기
  regstr: s(x.atchRegstrGbCdNm),
});
// 이 지번을 부속지번으로 둔 대장(대표 지번)
const hostOf = (x) => ({
  pk: s(x.mgmBldrgstPk),
  loc: { sigunguCd: s(x.sigunguCd), bjdongCd: s(x.bjdongCd), platGbCd: s(x.platGbCd) || "0", bun: lot4(x.bun), ji: lot4(x.ji) },
  bldNm: s(x.bldNm),
  platPlc: s(x.platPlc),
  newPlatPlc: s(x.newPlatPlc),
  regstrKind: s(x.regstrKindCdNm),
});
// (v2.58.0) 건축인허가 동별·층별개요 — 허가(mgmPmsrgstPk)별
const apDongOf = (x) => ({
  pmsPk: s(x.mgmPmsrgstPk),
  dongPk: s(x.mgmDongOulnPk),
  dongNm: s(x.dongNm),
  bldNm: s(x.bldNm),
  mainAtch: s(x.mainAtchGbCdNm),
  purps: s(x.mainPurpsCdNm),
  purpsCd: s(x.mainPurpsCd),
  totArea: num(x.totArea),
  hhld: parseInt(x.hhldCnt, 10) || 0,
});
const apFloorOf = (x) => ({
  pmsPk: s(x.mgmPmsrgstPk),
  dongPk: s(x.mgmDongOulnPk),
  archGb: s(x.archGbCdNm) || ARCH_GB[s(x.archGbCd)] || "",
  gb: s(x.flrGbCd),
  gbNm: s(x.flrGbCdNm),
  no: parseInt(x.flrNo, 10) || 0,
  noNm: s(x.flrNoNm),
  purps: s(x.mainPurpsCdNm),
  purpsCd: s(x.mainPurpsCd),
  etcPurps: s(x.etcPurps),
  area: num(x.flrArea != null ? x.flrArea : x.area),
});
// (v2.58.0) 주택인허가 기본개요 — 주택건설사업계획승인
const hpOf = (x) => ({
  pk: s(x.mgmHsrgstPk),
  acts: [], // 행위개요(아래에서 붙임)
  bldNm: s(x.bldNm),
  purps: s(x.purpsCdNm),
  totArea: num(x.totArea),
  hhld: parseInt(x.totHhldCnt, 10) || 0,
  dongCnt: parseInt(x.mainBldCnt, 10) || 0,
  apprvDay: ymd(x.apprvDay),
  stcnsDay: ymd(x.stcnsDay),
  useInsptDay: ymd(x.useInsptDay),
  demol: s(x.demolExtngGbCdNm),
});
// (v2.59.1) 주택인허가 행위개요 — 기본개요 한 건이 사업계획승인인지 행위허가·변경 등인지
const hpActOf = (x) => ({
  pk: s(x.mgmHsrgstPk),
  gb: s(x.actGbCdNm) || s(x.actGb),
  name: s(x.cmplxNm) || s(x.fcNm),
  purps: s(x.mainPurpsCdNm),
  totArea: num(x.totArea),
  hhld: parseInt(x.hhldCnt, 10) || 0,
  bef: [s(x.actBefPurpsCdNm), s(x.actBefEtcPurps)].filter(Boolean).join(" "),
  befArea: num(x.actBefArea),
  aft: [s(x.actAftPurpsCdNm), s(x.actAftEtcPurps)].filter(Boolean).join(" "),
  aftArea: num(x.actAftArea),
});
/** 공공데이터포털 「활용신청 안 함」 계열 오류인지 */
const notApproved = (msg) => /SERVICE_ACCESS_DENIED|PERMISSION_DENIED|NOT_REGISTERED|등록되지 않은|승인|권한|Forbidden|Unauthorized|403|401/i.test(String(msg || ""));

// ---------- (v2.58.0) 행정안전부 지방행정 인허가 — 다중이용업 업종 ----------
//  다중이용업소법 시행령 제2조·시행규칙 제2조의 업종 중 인허가 자료(OpenAPI)가 있는 것 전부.
//  학원·고시원·권총사격장·공유주방·전화방·화상대화방·수면방·방탈출카페·만화카페는 이 자료에 없음.
//  id: 공공데이터포털 데이터 번호(활용신청 주소 https://www.data.go.kr/data/{id}/openapi.do)
const MOIS = "https://apis.data.go.kr/1741000";
const BIZ = [
  { grp: "food", slug: "general_restaurants", id: "15154916", name: "일반음식점", law: "100㎡(지하층 66㎡) 이상 — 지상 1층 등 외부로 바로 나가는 영업장은 제외" },
  { grp: "ref", slug: "rest_cafes", id: "15154921", name: "휴게음식점", law: "일반음식점과 같은 면적 기준" },
  { grp: "ref", slug: "bakeries", id: "15155252", name: "제과점", law: "일반음식점과 같은 면적 기준" },
  { grp: "multi", slug: "singing_bars", id: "15154883", name: "단란주점", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "entertainment_bars", id: "15154890", name: "유흥주점", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "movie_theaters", id: "15154848", name: "영화상영관", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "video_viewing_rooms", id: "15155128", name: "비디오물감상실업", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "video_mini_theaters", id: "15155043", name: "비디오물소극장업", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "mixed_video_content_providers", id: "15154937", name: "복합영상물제공업", law: "면적 관계없이 해당" },
  { grp: "ref", slug: "public_baths", id: "15155091", name: "목욕장업", law: "찜질방 등 일부만 — 시설 확인" },
  { grp: "ref", slug: "general_game_providers", id: "15154955", name: "일반게임제공업", law: "지상 1층 등 외부로 바로 나가는 영업장은 제외" },
  { grp: "ref", slug: "youth_game_providers", id: "15154958", name: "청소년게임제공업", law: "지상 1층 등 외부로 바로 나가는 영업장은 제외" },
  { grp: "ref", slug: "pc_bangs", id: "15154951", name: "인터넷컴퓨터게임시설제공업(PC방)", law: "지상 1층 등 외부로 바로 나가는 영업장은 제외" },
  { grp: "multi", slug: "mixed_game_providers", id: "15154945", name: "복합유통게임제공업", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "karaoke_rooms", id: "15155135", name: "노래연습장업", law: "면적 관계없이 해당" },
  { grp: "multi", slug: "postpartum_care", id: "15154981", name: "산후조리업", law: "면적 관계없이 해당" },
  { grp: "ref", slug: "golf_practice_ranges", id: "15154975", name: "골프연습장업(스크린골프 확인용)", law: "스크린골프(가상체험 체육시설업)인지 확인" },
  { grp: "ref", slug: "medical_related_businesses", id: "15154864", name: "의료유사업(안마시술소 확인용)", law: "안마시술소인지 확인" },
  { grp: "ref", slug: "amusement_facilities_other", id: "15155250", name: "테마파크업(기타)(키즈카페 확인용)", law: "키즈카페인지 확인" },
  { grp: "ref", slug: "dance_halls", id: "15155022", name: "무도장업(콜라텍 확인용)", law: "콜라텍인지 확인" },
  // (v2.60.0) 용도 판정 참고 — 같은 건축물 안 업종·면적(근린생활시설 면적 합계, 의료·숙박·공연·운동시설)
  { grp: "use", slug: "hospitals", id: "15154458", name: "병원", law: "의료시설(병원·요양병원·정신병원 등) — 의료기관 종별·병상수 확인" },
  { grp: "use", slug: "clinics", id: "15154874", name: "의원", law: "의원·치과의원·한의원 — 근린생활시설(입원실 없음 등) 또는 의료시설 확인" },
  { grp: "use", slug: "lodgings", id: "15155124", name: "숙박업", law: "숙박시설(일반·생활숙박) — 객실수·사용 층 확인" },
  { grp: "use", slug: "tourist_accommodations", id: "15155090", name: "관광숙박업", law: "관광호텔 등 — 숙박시설" },
  { grp: "use", slug: "performance_halls", id: "15154966", name: "공연장", law: "공연장 — 같은 건축물 안 바닥면적 합계로 근린생활시설·문화및집회시설 구분" },
  { grp: "use", slug: "tourist_performance_halls", id: "15154970", name: "관광공연장업", law: "문화및집회시설·관광휴게시설 확인" },
  { grp: "use", slug: "fitness_centers", id: "15155077", name: "체력단련장업", law: "근린생활시설(면적 합계 기준 이하)·운동시설 구분" },
  { grp: "use", slug: "swimming_pools", id: "15155038", name: "수영장업", law: "운동시설·근린생활시설 구분" },
  { grp: "use", slug: "billiard_halls", id: "15155011", name: "당구장업", law: "근린생활시설(면적 합계 기준 이하)·운동시설 구분" },
  { grp: "use", slug: "martial_arts_dojo", id: "15155085", name: "체육도장업", law: "근린생활시설(면적 합계 기준 이하)·운동시설 구분" },
  { grp: "use", slug: "dance_academies", id: "15155029", name: "무도학원업", law: "위락시설(무도학원) 확인" },
  { grp: "use", slug: "comprehensive_sports_facilities", id: "15155071", name: "종합체육시설업", law: "운동시설 확인" },
  { grp: "use", slug: "registered_sports_facilities", id: "15155018", name: "등록체육시설업", law: "골프장·스키장 등 — 운동시설 확인" },
  // (v2.60.0) 위험물·가스 — 업종 인허가일 뿐, 위험물안전관리법 제조소등 허가(지정수량 배수 등)는 들어 있지 않음
  { grp: "haz", slug: "oil_retailers", id: "15155253", name: "석유판매업", law: "주유소·일반판매소 등 — 위험물 주유취급소·판매취급소 허가 여부 확인" },
  { grp: "haz", slug: "petroleum_alt_fuel_retailers", id: "15155258", name: "석유및석유대체연료판매업", law: "석유대체연료 판매 — 위험물 제조소등 허가 여부 확인" },
  { grp: "haz", slug: "high_pressure_gas", id: "15155163", name: "고압가스업", law: "고압가스 제조·저장·판매 — 고압가스 안전관리법 대상, 소방시설 별도 확인" },
  { grp: "haz", slug: "specific_high_pressure_gas", id: "15154881", name: "특정고압가스업", law: "특정고압가스 사용 — 가스 종류·저장설비 위치 확인" },
];
// 면적·규모 필드(업종마다 다름) — 응답변수 매핑표(행정안전부, 2026.4.7.) 기준
const AREA_KEYS = [
  ["LCTN_AREA", "소재지면적"],
  ["FCLT_TOTAL_SCL", "시설총규모"],
  ["FCAR", "시설면적"],
  ["GFA", "총면적"],
  ["BDST_TFA", "건축물연면적"],
  ["ARCH_TFA", "건축연면적"],
  ["CNTNR_STRR_AREA", "용기저장실면적"],
];
// (v2.60.0) 업종별 규모·특성 값(있을 때만)
const EXTRA_KEYS = [
  ["SCKBD_CNT", "병상"],
  ["HSPTLZRM_CNT", "입원실"],
  ["GSRM_CNT", "객실"],
  ["SEAT_CNT", "좌석"],
  ["GAS_KND_NM", "가스"],
  ["HNDL_GAS_CPCT", "취급가스용량"],
  ["STRG_TL_PSTN", "저장설비 위치"],
  ["USE_PRPS", "사용목적"],
];
const bizOf = (x, b) => {
  const areas = AREA_KEYS.map(([k, label]) => [label, num(x[k])]).filter(([, v]) => v != null && v > 0);
  const flr = [];
  const g = parseInt(x.USE_BGNG_GRND_FLR, 10);
  const g2 = parseInt(x.USE_ED_GRND_FLR, 10);
  const u = parseInt(x.USE_BGNG_UDGD_FLR, 10);
  const u2 = parseInt(x.USE_ED_UDGD_FLR, 10);
  if (u > 0) flr.push(`지하 ${u}${u2 > u ? `~${u2}` : ""}층`);
  if (g > 0) flr.push(`${g}${g2 > g ? `~${g2}` : ""}층`);
  // 층 필드가 없는 업종 — 주소 뒤 상세(「…, 지하2층 S14호」)에서 층을 읽음
  if (!flr.length) {
    const m = /(지하|지상|지|B)?\s*-?(\d{1,3})\s*-?\s*(층|F)(?![가-힣])/i.exec(s(x.ROAD_NM_ADDR).replace(/^[^,(]*?\d+(-\d+)?/, "") || s(x.LOTNO_ADDR).replace(/^.*?\d+(-\d+)?\s/, ""));
    if (m) flr.push(/^(지하|지|B)$/i.test(m[1] || "") ? `지하 ${m[2]}층` : `${m[2]}층`); // 「지1층」은 지하 1층 표기
  }
  return {
    kind: b.name,
    slug: b.slug,
    name: s(x.BPLC_NM),
    status: [s(x.SALS_STTS_NM), s(x.DTL_SALS_STTS_NM)].filter((v, i, a) => v && a.indexOf(v) === i).join(" · "),
    permit: ymd(x.LCPMT_YMD),
    road: s(x.ROAD_NM_ADDR),
    lot: s(x.LOTNO_ADDR),
    type: s(x.MDLCR_INST_BTP_NM) || s(x.DTIL_TPBIZ_NM) || s(x.SNTTN_BZSTAT_NM) || s(x.BZSTAT_SE_NM) || s(x.TPBIZ_SE_NM) || s(x.CULTR_SPTS_TPBIZ_NM) || s(x.MDLCR_SMLR_BBTY_NM),
    grp: b.grp,
    extras: EXTRA_KEYS.map(([k, label]) => [label, s(x[k])]).filter(([, v]) => v && v !== "0" && v !== "0.0"),
    areas,
    multi: s(x.MLT_UTZTN_BSNSSP_YN), // 다중이용업소여부(식품·목욕장 등 일부 업종만)
    floors: flr.join(" · "),
    bldgUse: s(x.BLDG_USG_NM),
  };
};
/** 인허가 OpenAPI 응답 → items(오류면 throw) */
function parseMois(status, text) {
  const t = String(text || "").trim();
  if (status === 401 || status === 403) throw new Error(`활용신청 필요(${status})`);
  if (status >= 500) throw new Error(`포털 응답 ${status}`);
  if (!t) throw new Error("빈 응답");
  if (t.startsWith("<")) {
    const m = /<(returnAuthMsg|errMsg|resultMsg)>([^<]*)</.exec(t);
    const items = [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((mm) => Object.fromEntries([...mm[1].matchAll(/<([A-Z0-9_]+)>([^<]*)<\/\1>/g)].map((x) => [x[1], x[2]])));
    if (items.length || /<resultCode>0+<\/resultCode>/.test(t)) return items;
    throw new Error(m ? m[2] : "XML 오류");
  }
  let j;
  try {
    j = JSON.parse(safeBig(t));
  } catch (e) {
    throw new Error(`응답 해석 실패: ${t.slice(0, 60)}`);
  }
  const env = j.response || j;
  const hd = env.header || {};
  const code = s(hd.resultCode);
  if (code && !/^0+$/.test(code)) throw new Error(s(hd.resultMsg) || `오류 코드 ${code}`);
  const body = env.body || env;
  const src = body.items != null ? body.items : body.item != null ? body.item : body.data;
  return arr(src && !Array.isArray(src) && src.item != null ? src.item : src);
}
/** 도로명주소 한 곳의 영업 중 다중이용업 업종 업소 */
async function biz(qy, debug) {
  // (v2.60.0) grp=multi(다중이용업, 기본) · use(용도 판정 참고) · haz(위험물·가스)
  // (v2.61.0) multi를 셋으로 — multi(업종 자체로 해당 9종) · ref(층·면적·세부 업태로 판단 10종) · food(일반음식점, 자료가 커서 따로)
  const grp = ["multi", "ref", "food", "use", "haz"].includes(s(qy.grp)) ? s(qy.grp) : "multi";
  // (v2.60.1) only=업종 하나만 — 시간 초과된 업종을 따로 다시 부를 때(함수 시간을 혼자 씀)
  const only = s(qy.only);
  const LIST = BIZ.filter((b) => b.grp === grp && (!only || b.slug === only));
  if (only && !LIST.length) return { error: "업종 이름이 맞지 않습니다.", code: 400 };
  const zip = /^\d{5}$/.test(s(qy.zip)) ? s(qy.zip) : "";
  const rn = s(qy.rn).replace(/[%=><[\]{}'"`;\\]/g, "").slice(0, 40);
  const mn = parseInt(qy.mn, 10) || 0;
  const sn = parseInt(qy.sn, 10) || 0;
  const sgg = s(qy.sgg).replace(/[%=><[\]{}'"`;\\]/g, "").slice(0, 30);
  if (!rn || !mn) return { error: "도로명주소(도로명·건물번호)가 필요합니다.", code: 400 };
  const no = `${mn}${sn ? `-${sn}` : ""}`;
  const like = `${rn} ${no}`;
  // 「가나로 1」이 「가나로 10」·「가나로 1-2」에 걸리지 않게 다시 거름 + 시군구 확인
  const re = new RegExp(`${rn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*${no}(?![0-9-])`);
  const lastSgg = sgg.split(" ").pop();
  // 일반음식점(전국 수백만 건)은 「포함」 검색이 20초를 넘김(2026.12.5. 실측) —
  // 우편번호(같음 조건) 조회를 함께 보내 먼저 오는 쪽·둘 다를 합침(우편번호가 없거나 옛 번호인 업소는 주소 조회로만 잡힘)
  const BIG = new Set(["general_restaurants", "rest_cafes"]);
  const wait = only ? 50000 : 25000;
  const one = async (b, cond) => {
    const p = new URLSearchParams({ serviceKey: bldKey(), pageNo: "1", numOfRows: "100", returnType: "json", ...cond, "cond[SALS_STTS_CD::EQ]": "01" });
    const t0 = Date.now();
    const { status, text } = await getText(`${MOIS}/${b.slug}/info?${p.toString()}`, wait);
    return { items: parseMois(status, text), ms: Date.now() - t0 };
  };
  const rs = await Promise.allSettled(
    LIST.map(async (b) => {
      const tries = [one(b, { "cond[ROAD_NM_ADDR::LIKE]": like })];
      if (zip && BIG.has(b.slug)) tries.push(one(b, { "cond[ROAD_NM_ZIP::EQ]": zip }));
      const got = await Promise.allSettled(tries);
      const okk = got.filter((g) => g.status === "fulfilled").map((g) => g.value);
      if (!okk.length) throw got[0].reason;
      const seen = new Set();
      const items = [];
      for (const g of okk)
        for (const x of g.items) {
          const k = `${s(x.BPLC_NM)}|${s(x.ROAD_NM_ADDR)}|${s(x.LCPMT_YMD)}`; // 두 조회에 같은 업소가 겹치면 하나만
          if (!seen.has(k)) {
            seen.add(k);
            items.push(x);
          }
        }
      // 주소 조회가 실패하고 우편번호 조회만 된 경우 — 일부만 찾았을 수 있음
      const partial = got[0].status === "rejected";
      return { items, ms: Math.max(...okk.map((g) => g.ms)), partial, likeErr: partial ? (got[0].reason && got[0].reason.message) || "" : "" };
    })
  );
  const out = { ok: true, grp, like, only: only || undefined, list: [], kinds: [] };
  rs.forEach((r, i) => {
    const b = LIST[i];
    if (r.status === "rejected") {
      const msg = (r.reason && r.reason.message) || "오류";
      out.kinds.push({ slug: b.slug, id: b.id, name: b.name, law: b.law, state: notApproved(msg) ? "미신청" : "오류", msg: notApproved(msg) ? "" : msg });
      return;
    }
    const items = r.value.items.filter((x) => re.test(s(x.ROAD_NM_ADDR)) && (!lastSgg || s(x.ROAD_NM_ADDR).includes(lastSgg)));
    out.kinds.push({ slug: b.slug, id: b.id, name: b.name, law: b.law, state: "ok", n: items.length, partial: r.value.partial || undefined, ms: debug ? r.value.ms : undefined, likeErr: debug ? r.value.likeErr : undefined, keys: debug ? keysOf(r.value.items) : undefined, raw: debug ? r.value.items.length : undefined });
    out.list.push(...items.map((x) => bizOf(x, b)));
  });
  return out;
}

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
      // (v2.58.0) 인허가(업소) 조회용 도로명 요소
      sgg: s(x.sggNm),
      rn: s(x.rn),
      mn: s(x.buldMnnm),
      sn: s(x.buldSlno) === "0" ? "" : s(x.buldSlno),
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
  const [ti, re, fl, pm, at, af, ad, hp, ha] = await Promise.allSettled([
    hubAll("BldRgstHubService", "getBrTitleInfo", loc),
    hubAll("BldRgstHubService", "getBrRecapTitleInfo", loc),
    hubAll("BldRgstHubService", "getBrFlrOulnInfo", loc),
    hubAll("ArchPmsHubService", "getApBasisOulnInfo", loc),
    hubAll("BldRgstHubService", "getBrAtchJibunInfo", loc),
    hubAll("ArchPmsHubService", "getApFlrOulnInfo", loc),
    hubAll("ArchPmsHubService", "getApDongOulnInfo", loc),
    hubAll("HsPmsHubService", "getHpBasisOulnInfo", loc),
    hubAll("HsPmsHubService", "getHpActOulnInfo", loc),
  ]);
  if (ti.status === "rejected") return { error: `건축물대장 조회 실패: ${ti.reason.message}`, code: 502 };
  if (debug) {
    const k = (r) => (r.status === "fulfilled" ? keysOf(r.value.items) : `오류: ${r.reason.message}`);
    return { ok: true, debug: { title: k(ti), recap: k(re), floor: k(fl), pms: k(pm), atch: k(at), apFloor: k(af), apDong: k(ad), hp: k(hp), hpAct: k(ha), hpActGb: ha.status === "fulfilled" ? [...new Set(ha.value.items.map((x) => s(x.actGbCdNm) || s(x.actGb)))] : [] } };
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
  // (v2.58.0) 이 지번에 표제부가 없으면 — 이 지번을 부속지번으로 둔 대장을 법정동 전체 부속지번에서 찾음
  let hosts = [];
  let hostsPartial = false;
  let hostsErr = "";
  if (!titles.length) {
    try {
      const w = await hubWide("BldRgstHubService", "getBrAtchJibunInfo", { sigunguCd: loc.sigunguCd, bjdongCd: loc.bjdongCd });
      const seen = new Map(); // 대표 지번 하나에 일반·총괄표제부가 함께 걸리면 한 번만(건물명 있는 쪽)
      w.items
        .filter((x) => lot4(x.atchBun) === loc.bun && lot4(x.atchJi) === loc.ji && (s(x.atchPlatGbCd) || "0") === loc.platGbCd && (!s(x.atchBjdongCd) || s(x.atchBjdongCd) === loc.bjdongCd))
        .map(hostOf)
        .forEach((h) => {
          if (h.loc.bun === loc.bun && h.loc.ji === loc.ji && h.loc.bjdongCd === loc.bjdongCd) return;
          const k = `${h.loc.bjdongCd}-${h.loc.platGbCd}-${h.loc.bun}-${h.loc.ji}`;
          const o = seen.get(k);
          if (!o || (!o.bldNm && h.bldNm) || (/총괄/.test(o.regstrKind) && !/총괄/.test(h.regstrKind))) seen.set(k, h);
        });
      hosts = [...seen.values()].slice(0, 20);
      hostsPartial = w.partial;
    } catch (e) {
      hostsErr = e.message;
    }
  }
  // 허가별 동·층(같은 허가 키로 묶음)
  const apFloors = af.status === "fulfilled" ? af.value.items.map(apFloorOf) : [];
  const apDongs = ad.status === "fulfilled" ? ad.value.items.map(apDongOf) : [];
  const pms = pm.status === "fulfilled" ? pm.value.items.map(pmsOf).sort((a, b) => (a.pmsDay < b.pmsDay ? -1 : a.pmsDay > b.pmsDay ? 1 : 0)) : [];
  for (const p of pms) {
    p.floors = p.pk ? apFloors.filter((f) => f.pmsPk === p.pk) : [];
    p.dongs = p.pk ? apDongs.filter((d) => d.pmsPk === p.pk) : [];
  }
  const hpMsg = hp.status === "rejected" ? hp.reason.message : "";
  const out = {
    ok: true,
    loc,
    titles,
    recap,
    others,
    hosts,
    hostsPartial,
    hostsErr,
    atch: at.status === "fulfilled" ? at.value.items.map(atchOf).filter((a) => !(a.loc.bun === loc.bun && a.loc.ji === loc.ji && a.loc.bjdongCd === loc.bjdongCd)) : [],
    floors: fl.status === "fulfilled" ? fl.value.items.map(floorOf) : [],
    floorErr: fl.status === "rejected" ? fl.reason.message : "",
    pms,
    pmsErr: pm.status === "rejected" ? pm.reason.message : "",
    apFloorErr: af.status === "rejected" ? af.reason.message : "",
    hp: (() => {
      if (hp.status !== "fulfilled") return [];
      const acts = ha.status === "fulfilled" ? ha.value.items.map(hpActOf) : [];
      return hp.value.items
        .map(hpOf)
        .map((h) => ({ ...h, acts: acts.filter((a) => a.pk && a.pk === h.pk) }))
        .sort((a, b) => (a.apprvDay < b.apprvDay ? -1 : 1));
    })(),
    hpErr: hpMsg ? (notApproved(hpMsg) ? "미신청" : hpMsg) : "",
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
  if (!["addr", "bld", "biz", "kfi", "vw", "pnu", "vwping", "geo"].includes(op)) return send(400, { ok: false, error: "op=addr(주소 검색) · op=bld(대장 조회) · op=biz(다중이용업 업소) · op=kfi(소방용품 승인번호) · op=vw(지도 설정) · op=pnu(지도 위치 → 지번) · op=geo(주소 → 필지 위치)" });
  if (op === "addr" && !jusoKey()) return send(503, { ok: false, error: "서버에 주소검색 승인키(JUSO_KEY)가 설정되지 않았습니다." });
  if ((op === "bld" || op === "biz" || op === "kfi") && !bldKey()) return send(503, { ok: false, error: "서버에 공공데이터포털 인증키(BLD_KEY)가 설정되지 않았습니다." });
  // (v2.38.36) 지도 설정 점검 — 키 값·위치는 내지 않고 브이월드 응답 상태만(5분 저장소 캐시·호출 제한)
  if (op === "vwping") {
    const ck = "hfls:c:vwping2";
    const hit = await cacheGet(ck);
    if (hit) return send(200, { ...hit, cached: true });
    if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
    const head = async (url) => {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), TIMEOUT);
      try {
        const r = await fetch(url, { signal: ac.signal, headers: { "User-Agent": "Mozilla/5.0 (hfls.vercel.app)", Referer: "https://hfls.vercel.app/" } });
        const type = r.headers.get("content-type") || "";
        const text = /^image\//.test(type) ? "" : (await r.text()).slice(0, 300);
        return { status: r.status, type, text };
      } finally {
        clearTimeout(t);
      }
    };
    const r = await vw.ping(getText, head, jusoKey() ? addr : null);
    if (r.ready) await cacheSet(ck, r, 300);
    return send(200, r);
  }
  // (v2.61.0) 공무원용만 — 확인값(k)이 없거나 비밀번호가 바뀌었으면 401
  if (!adminOk(req) && !(await tokenOk(s(qy.k)))) return send(401, { ok: false, gov: true, error: "공무원용 로그인이 필요합니다(비밀번호가 바뀌었으면 다시 로그인해 주십시오)." });
  // (v2.38.35) 브이월드 지도 — 설정(배경지도 키)·지도에서 누른 위치의 필지(지번)
  if (op === "vw") return send(200, vw.config());
  if (op === "pnu") {
    if (!vw.key()) return send(503, { ok: false, ready: false, error: "지도 검색은 준비 중입니다(브이월드 인증키 설정 전)." });
    if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
    try {
      const r = await vw.pnuAt(getText, s(qy.x), s(qy.y), jusoKey() ? addr : null, s(qy.debug) === "1");
      return send(r.ok ? 200 : r.code || 400, r);
    } catch (e) {
      const msg = e && e.name === "AbortError" ? "응답 시간 초과" : (e && e.message) || "오류";
      return send(502, { ok: false, error: `지도(브이월드) 서버 응답을 받지 못했습니다(${msg}).` });
    } finally {
      await flushCalls();
    }
  }
  // (v2.38.37) 적어 둔 주소 → 필지 가운데 위치(현장 확인 소재지 지도 보기) — 같은 주소는 저장소에 7일 보관
  if (op === "geo") {
    if (!vw.key()) return send(503, { ok: false, ready: false, error: "지도 검색은 준비 중입니다(브이월드 인증키 설정 전)." });
    const q = s(qy.q).slice(0, 80);
    if (q.length < 2) return send(400, { ok: false, error: "소재지를 두 글자 이상 입력하십시오." });
    const ck = cacheKey("geo", { q });
    const hit = await cacheGet(ck);
    if (hit) return send(200, hit);
    if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
    try {
      const r = await vw.geoAddr(getText, q, jusoKey() ? addr : null);
      if (r.ok) await cacheSet(ck, r, 7 * 86400);
      return send(r.ok ? 200 : r.code || 400, r);
    } catch (e) {
      const msg = e && e.name === "AbortError" ? "응답 시간 초과" : (e && e.message) || "오류";
      return send(502, { ok: false, error: `지도(브이월드) 서버 응답을 받지 못했습니다(${msg}).` });
    } finally {
      await flushCalls();
    }
  }
  // (v2.67.0) 소방용품 승인번호 — 기술원 승인·취소 정보 색인(저장소 하루 보관)에서 찾음
  if (op === "kfi") {
    if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
    try {
      // (v2.69.0) 합격표시(mark=1) — 기술원 합격표시조회
      const r = s(qy.mark) === "1" ? await kfi.mark(s(qy.pf), s(qy.pn), s(qy.pp)) : await kfi.check(getText, bldKey(), s(qy.no).slice(0, 40), s(qy.force) === "1");
      await flushCalls();
      return send(200, { ok: true, ...r });
    } catch (e) {
      await flushCalls();
      return send(502, { ok: false, error: `기술원 자료를 받지 못했습니다 — ${e.message || e}` });
    }
  }
  const debug = s(qy.debug) === "1";
  // (v2.61.0) 저장소 캐시 — CDN 캐시가 비어도(다른 지역·만료) 같은 조회는 공공데이터를 다시 부르지 않음
  const ck = debug ? "" : cacheKey(op, qy);
  const hit = ck ? await cacheGet(ck) : null;
  if (hit) return send(200, hit, CDN[op]);
  if (!(await rateOk(req))) return send(429, { ok: false, error: "요청이 너무 많습니다. 10분 뒤 다시 시도하십시오." });
  try {
    const r = op === "addr" ? await addr(qy.q) : op === "biz" ? await biz(qy, debug) : await bld(qy, debug);
    if (r.error) return send(r.code || 400, { ok: false, error: r.error });
    // 대장 자료는 월 단위 갱신 — 같은 지번은 하루(CDN)·사흘(저장소) 캐시
    // 인허가(업소)는 매일 갱신 — 반나절 캐시, 미신청·오류·일부만 찾은 업종이 있으면 짧게(신청 직후 반영)
    const shaky = op === "biz" && r.kinds.some((k) => k.state !== "ok" || k.partial);
    if (debug) return send(200, r, "no-store");
    if (shaky) return send(200, r, "public, s-maxage=300");
    if (ck) await cacheSet(ck, r, TTL[op]);
    return send(200, r, CDN[op]);
  } catch (e) {
    const msg = e && e.name === "AbortError" ? "응답 시간 초과" : (e && e.message) || "오류";
    return send(502, { ok: false, error: `${op === "addr" ? "주소검색" : op === "biz" ? "인허가(업소)" : "건축물대장"} 서버 응답을 받지 못했습니다(${msg}).` });
  } finally {
    await flushCalls();
  }
};

// ---------- (v2.61.0) 저장소 캐시·호출 수 ----------
const CDN = { addr: "public, s-maxage=86400", bld: "public, s-maxage=86400, stale-while-revalidate=86400", biz: "public, s-maxage=43200" };
const TTL = { addr: 7 * 86400, bld: 3 * 86400, biz: 12 * 3600 };
/** 조회 조건만으로 만든 열쇠(확인값 k·debug 제외, 항목 순서 무관) */
function cacheKey(op, qy) {
  const keep = Object.keys(qy)
    .filter((k) => k !== "k" && k !== "debug" && k !== "op")
    .sort()
    .map((k) => `${k}=${s(qy[k])}`)
    .join("&");
  return `hfls:c:${op}:${crypto.createHash("sha1").update(keep).digest("hex").slice(0, 24)}`;
}
async function cacheGet(k) {
  if (!configured()) return null;
  try {
    const [v] = await pipeline([["GET", k]]);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
}
async function cacheSet(k, v, ttl) {
  if (!configured()) return;
  try {
    const t = JSON.stringify(v);
    if (t.length < 700000) await pipeline([["SET", k, t, "EX", ttl]]);
  } catch (e) {
    /* 캐시 실패는 무시 */
  }
}
async function flushCalls() {
  const d = calls.data;
  const j = calls.juso;
  calls.data = 0;
  calls.juso = 0;
  if (!configured() || (!d && !j)) return;
  const day = todayKST();
  const cmds = [];
  if (d) cmds.push(["HINCRBY", `hfls:api:${day}`, "data", d]);
  if (j) cmds.push(["HINCRBY", `hfls:api:${day}`, "juso", j]);
  cmds.push(["EXPIRE", `hfls:api:${day}`, 40 * 86400]);
  try {
    await pipeline(cmds);
  } catch (e) {
    /* 무시 */
  }
}
module.exports._t = { parseHub, titleOf, floorOf, pmsOf, ymd, parseMois, bizOf, BIZ, atchOf, hostOf, apFloorOf, hpOf, hpActOf, notApproved };
