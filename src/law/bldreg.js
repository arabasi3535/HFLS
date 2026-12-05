// 건축물대장 → 기존 건축물 산정 입력(v2.56.0)
//  · 대장 용도(건축법 시행령 별표1 — 주용도명 + 기타용도)를 소방시설법 시행령 별표2 세부 용도(uses.js)로 대응
//  · 대응이 애매한 것(세부 종류를 대장만으로 알 수 없는 것)은 sure:false → 「확인 필요」로 표시
//  · 복합건축물 판단: 층별 용도(주차장 제외)가 둘 이상이면 복합건축물(별표2 제30호) — 단서(부속용도 등) 해당 여부는 확인 필요
import { getUse, USE_SHORT } from "./uses";
import { D } from "./sources";

const N = (v) => String(v || "").replace(/[\s·ㆍ.,()]/g, "");
const has = (re, ...xs) => xs.some((x) => re.test(N(x)));

// 건축물대장 주용도코드 앞 2자리 → 건축법 시행령 별표1 분류(층별개요는 세부 용도명만 오므로 코드로 큰 분류를 찾음)
//  · 01~11·14 등은 실제 응답으로 확인(2026.12.4.), 나머지는 별표1 순서 — 이름으로 분류가 보이면 이름이 우선
const CAT = {
  "01": "단독주택", "02": "공동주택", "03": "제1종근린생활시설", "04": "제2종근린생활시설", "05": "문화및집회시설",
  "06": "종교시설", "07": "판매시설", "08": "운수시설", "09": "의료시설", "10": "교육연구시설", "11": "노유자시설",
  "12": "수련시설", "13": "운동시설", "14": "업무시설", "15": "숙박시설", "16": "위락시설", "17": "공장", "18": "창고시설",
  "19": "위험물저장및처리시설", "20": "자동차관련시설", "21": "동물및식물관련시설", "22": "자원순환관련시설",
  "23": "교정및군사시설", "24": "방송통신시설", "25": "발전시설", "26": "묘지관련시설", "27": "관광휴게시설", "28": "장례시설",
};
const CAT_RE = /단독주택|공동주택|근린생활|문화및집회|종교시설|판매시설|운수시설|의료시설|교육연구|노유자|수련시설|운동시설|업무시설|숙박시설|위락시설|공장|창고시설|위험물|자동차관련|항공기|동물및식물|동식물|자원순환|분뇨|쓰레기|교정|군사|방송통신|발전시설|묘지|관광휴게|장례|야영장/;
/** 큰 분류(별표1 이름) */
export function categoryOf(main, code) {
  if (CAT_RE.test(N(main))) return String(main);
  const c = CAT[String(code || "").slice(0, 2)];
  if (c) return c;
  const m = N(main);
  if (/아파트|연립|다세대|기숙사/.test(m)) return "공동주택";
  if (/다가구|다중주택|단독/.test(m)) return "단독주택";
  return String(main || "");
}

/** 한 분류 안에서 세부 용도 고르기(e: 세부 용도명+기타용도) */
function pick(cat, e, raw) {
  const m = N(cat);
  const R = (id, sure = true, why = "") => ({ id, sure, why });
  if (!m && !e) return R(null, false, "용도 없음");
  if (/단독주택/.test(m)) return R("house");
  if (/공동주택/.test(m)) {
    if (/아파트/.test(e)) return R("apt");
    if (/연립/.test(e)) return R("row");
    if (/다세대/.test(e)) return R("multi");
    if (/기숙사/.test(e)) return R("dorm");
    return R(null, false, "공동주택 종류(아파트·연립·다세대·기숙사) 확인");
  }
  if (/근린생활/.test(m)) {
    if (/목욕|사우나|찜질/.test(e)) return R("bath");
    if (/조산|산후조리/.test(e)) return R("midwife");
    if (/의원|치과|한의원/.test(e)) return R("clinic");
    return R("neigh");
  }
  if (/문화및집회/.test(m)) {
    if (/공연장/.test(e)) return R("perf");
    if (/영화/.test(e)) return R("cinema");
    if (/동물원|식물원/.test(e)) return R("zoo");
    return R("culture");
  }
  if (/종교/.test(m)) return R("religion");
  if (/판매/.test(m)) {
    if (/시장/.test(e) && !/도매|농수산/.test(e)) return R("market", false, "전통시장 해당 여부 확인");
    return R("retail");
  }
  if (/운수/.test(m)) {
    if (/터미널|공항|항만|여객/.test(e)) return R("terminal");
    if (/역사|철도/.test(e)) return R("transport", false, "지하역사면 「철도 지하역사」");
    return R("transport");
  }
  if (/의료/.test(m)) {
    if (/요양병원/.test(e)) return R("nursing");
    if (/정신/.test(e)) return R("mental");
    if (/재활/.test(e)) return R("rehab");
    return R("hosp");
  }
  if (/교육연구/.test(m)) {
    if (/유치원/.test(e)) return R("kinder");
    if (/기숙사|합숙/.test(e)) return R("edu_dorm");
    if (/도서관/.test(e)) return R("library");
    if (/학교|초등|중학|고등|대학/.test(e)) return R("school");
    return R("edu");
  }
  if (/노유자/.test(m)) {
    if (/유치원/.test(e)) return R("kinder");
    if (/어린이집|보육|경로당|노인복지관|노인교실|지역아동|복지관|직업재활|보호작업|지역사회재활|센터/.test(e)) return R("noyu");
    if (/요양원|노인요양|노인의료|양로|노인주거|노인공동생활|주야간|단기보호|재가|방문/.test(e)) return R("noyu_res");
    if (/아동양육|아동복지시설|그룹홈|공동생활가정|장애인거주|장애인생활|정신요양|노숙인|결핵|한센|쉼터/.test(e)) return R("noyu_res2");
    return R("noyu", false, "노유자시설 종류(생활시설·이용시설) 확인");
  }
  if (/수련/.test(m)) {
    if (/유스호스텔|수련원|야영|숙박/.test(e)) return R("training_lodge");
    if (/수련관|문화의집|특화/.test(e)) return R("training");
    return R("training", false, "숙박 가능 여부 확인");
  }
  if (/운동/.test(m)) return R("sports");
  if (/업무/.test(m)) return /오피스텔/.test(e) ? R("officetel") : R("office");
  if (/숙박/.test(m)) return /관광호텔/.test(e) ? R("hotel") : R("lodging");
  if (/위락/.test(m)) return R("entertain");
  if (/공장/.test(m)) return R("factory");
  if (/창고/.test(m)) return /물류터미널/.test(e) ? R("logistics") : R("warehouse");
  if (/위험물/.test(m)) return /가스|충전/.test(e) && !/주유/.test(e) ? R("gas") : R("hazmat");
  if (/자동차관련|항공기/.test(m)) {
    if (/격납/.test(e)) return R("hangar");
    if (/주차/.test(e)) return R("parking");
    return R("aircar");
  }
  if (/동물및식물|동식물/.test(m)) return /축사|우사|돈사|계사|양계|양돈|축산|가축/.test(e) ? R("cattle") : R("animal");
  if (/자원순환|분뇨|쓰레기|폐기물/.test(m)) return /폐기물|재활용|처분|소각|처리/.test(e) ? R("waste") : R("recycle");
  if (/교정|군사/.test(m)) {
    if (/교정|교도|구치|보호관찰|소년원|보호시설/.test(e)) return R("correction");
    if (/국방|군사|군부대|병영/.test(e)) return R("military");
    return R("correction", false, "교정시설·군사시설 구분 확인");
  }
  if (/방송통신/.test(m)) return /방송국/.test(e) ? R("bstation") : R("broadcast");
  if (/발전/.test(m)) return /전기저장|ESS/i.test(e) ? R("ess") : R("power");
  if (/묘지/.test(m)) return R("cemetery");
  if (/관광휴게/.test(m)) return R("tourist");
  if (/장례/.test(m)) return R("funeral");
  return R(null, false, `「${raw || cat}」 — 소방 용도 분류 확인`);
}

/**
 * 대장 용도 → HFLS 용도
 * @param main 주용도명(표제부: 별표1 분류 / 층별개요: 세부 용도명)
 * @param etc 기타용도
 * @param fallbackEtc 정하지 못하면 다시 볼 글(표제부 기타용도 등)
 * @param code 주용도코드(5자리) — 앞 2자리로 큰 분류
 * @returns {{ id: string|null, sure: boolean, why?: string }}
 */
export function mapUse(main, etc, fallbackEtc = "", code = "") {
  const cat = categoryOf(main, code);
  const detail = N(main) === N(cat) ? "" : N(main);
  const r = pick(cat, detail + N(etc), main);
  if ((!r.sure || !r.id) && N(fallbackEtc)) {
    const r2 = pick(cat, detail + N(etc) + N(fallbackEtc), main);
    if (r2.id && r2.sure) return r2;
  }
  return r;
}

/** 주차장 층·부분(부속 용도) — 복합건축물 용도 판단에서 빼고 차고·주차장 면적으로 */
export const isParking = (main, etc) => has(/주차/, etc);

const HOUSE = new Set(["house", "apt", "row", "multi"]);
const WITH_HOUSE = new Set(["2", "5", "12", "13", "14"]); // 제30호나목: 근린생활·판매·업무·숙박·위락 + 주택
const r2 = (n) => Math.round(n * 100) / 100;
const levelOf = (f) => {
  if (f.gb === "30") return null; // 옥탑
  if (f.gb === "10") return -Math.abs(f.no || 0) || null;
  if (f.gb === "20") return f.no || null;
  const m = /^(지하?|B)\s*(\d+)/i.exec(String(f.noNm || ""));
  if (m) return -parseInt(m[2], 10);
  const g = /(\d+)\s*층/.exec(String(f.noNm || ""));
  return g ? parseInt(g[1], 10) : null;
};
export const levelName = (lv) => (lv < 0 ? `지하 ${-lv}층` : `${lv}층`);

/** 이 동(표제부)의 층별개요 */
export function floorsOf(data, title) {
  const all = (data && data.floors) || [];
  if (!title) return [];
  const byPk = title.pk ? all.filter((f) => f.pk && f.pk === title.pk) : [];
  if (byPk.length) return byPk;
  const mains = ((data && data.titles) || []).filter((t) => !/부속/.test(t.mainAtch));
  if (mains.length <= 1) return all.filter((f) => !/부속/.test(f.mainAtch));
  return all.filter((f) => (f.dongNm || "") === (title.dongNm || "") && !/부속/.test(f.mainAtch));
}

/**
 * 대장 조회 결과 + 고른 동 → 기존 건축물 입력값
 * @param {object} data   api/bld op=bld 응답
 * @param {object} title  고른 표제부(titles 중 하나)
 * @param {object} EMPTY  Wizard 빈 입력
 * @returns {{ input, use, rows, notes, unsure }}
 */
export function toExisting(data, title, EMPTY) {
  const notes = [];
  const fl = floorsOf(data, title);
  const lv = new Map(); // level → { area, uses: Map(id → area), raw: [] , park }
  let roof = 0;
  let parkAll = 0;
  let parkUg = 0;
  const unsureMap = new Map(); // 같은 사유는 한 줄로(층만 모음)
  const addUnsure = (k, L, id) => unsureMap.set(k, { id, ls: [...((unsureMap.get(k) || {}).ls || []), L] });
  const sureIds = new Set();
  for (const f of fl) {
    const L = levelOf(f);
    const a = f.exct ? 0 : f.area || 0;
    if (L == null) {
      if (f.gb === "30") roof += a;
      continue;
    }
    const row = lv.get(L) || { area: 0, uses: new Map(), raw: [], park: 0 };
    row.area += a;
    row.raw.push(`${f.mainPurps || "-"}${f.etcPurps ? `(${f.etcPurps})` : ""} ${a ? `${r2(a)}㎡` : ""}`.trim());
    if (isParking(f.mainPurps, f.etcPurps)) {
      row.park += a;
      parkAll += a;
      if (L < 0) parkUg += a;
    } else {
      const mu = mapUse(f.mainPurps, f.etcPurps, title.etcPurps, f.mainPurpsCd);
      if (mu.id) row.uses.set(mu.id, (row.uses.get(mu.id) || 0) + a);
      if (!mu.sure) addUnsure(`${f.mainPurps}: ${mu.why}`, L, mu.id);
      else if (mu.id) sureIds.add(mu.id);
    }
    lv.set(L, row);
  }

  // 같은 건물에 세부 종류가 확인된 같은 용도가 있으면(예: 영유아보육시설 + 기타노유자시설 관리사무소) 따로 묻지 않음
  const unsure = [...unsureMap.entries()].filter(([, v]) => !(v.id && sureIds.has(v.id))).map(([k, v]) => `${[...new Set(v.ls)].sort((a, b) => a - b).map(levelName).join("·")} ${k}`);

  // 건축물 용도
  const ids = [];
  for (const r of lv.values()) for (const id of r.uses.keys()) if (!ids.includes(id)) ids.push(id);
  let use;
  const tm = mapUse(title.mainPurps, title.etcPurps, "", title.mainPurpsCd);
  if (!ids.length) {
    use = parkAll > 0 && !tm.id ? "parking" : tm.id;
    if (!tm.sure) unsure.push(`주용도 ${title.mainPurps}${title.etcPurps ? `(${title.etcPurps})` : ""}: ${tm.why}`);
  } else if (ids.length === 1) use = ids[0];
  else {
    const houses = ids.filter((id) => HOUSE.has(id));
    const others = ids.filter((id) => !HOUSE.has(id));
    use = houses.length && others.every((id) => WITH_HOUSE.has((getUse(id) || {}).no)) ? "mixed_res" : "mixed";
    notes.push(
      `층별 용도가 ${ids.length}가지(${ids.map((id) => USE_SHORT[id] || id).join("·")})라 ${use === "mixed_res" ? "주택 겸용 복합건축물(별표2 제30호나목)" : "복합건축물(별표2 제30호가목)"}로 넣었습니다. 별표2 제30호 단서(부속용도 등)에 해당하면 주된 용도로 바꾸십시오.`
    );
  }
  if (use === "house" && ids.length <= 1) notes.push("단독주택은 특정소방대상물이 아닙니다(주택용소방시설 대상).");

  // 층 목록(Wizard syncFloors와 같은 순서 — 지하 깊은 층부터)
  const gf = Math.max(title.grnd || 0, ...[...lv.keys()].filter((l) => l > 0), 0);
  const bf = Math.max(title.ugrnd || 0, ...[...lv.keys()].filter((l) => l < 0).map((l) => -l), 0);
  const floors = [];
  const rows = [];
  for (let i = bf; i >= 1; i--) floors.push(-i);
  for (let i = 1; i <= gf; i++) floors.push(i);
  const fx = floors.map((L) => {
    const r = lv.get(L);
    const area = r && r.area ? String(r2(r.area)) : "";
    const list = r ? [...r.uses.entries()].filter(([id]) => id !== "house") : [];
    rows.push({ level: L, name: levelName(L), area: r ? r2(r.area) : null, raw: r ? r.raw : [], uses: r ? [...r.uses.keys()] : [], park: r ? r2(r.park) : 0 });
    const out = { level: L, area, windowless: false };
    if (use === "mixed" && list.length) out.mix = list.map(([id, a]) => ({ use: id, area: list.length > 1 ? String(r2(a)) : "" }));
    return out;
  });
  const sum = rows.reduce((t, r) => t + (r.area || 0), 0);
  const tot = title.totArea || 0;
  if (tot && sum && Math.abs(sum - tot) > Math.max(1, tot * 0.01)) notes.push(`층별 면적 합계 ${r2(sum)}㎡와 연면적 ${r2(tot)}㎡가 다릅니다(옥탑·면적 제외 부분 등) — 대장 원본을 확인하십시오.`);
  if (!fl.length) notes.push("층별개요가 없어 층별 바닥면적은 비워 두었습니다(연면적 범위로 판정).");
  if (roof) notes.push(`옥탑 ${r2(roof)}㎡는 층수·층별 면적에 넣지 않았습니다.`);

  const u = getUse(use);
  const date = title.pmsDay || (data.recap && data.recap.pmsDay) || "";
  if (!date) notes.push("대장에 허가일이 없습니다 — 건축허가일을 직접 입력하십시오.");
  else {
    notes.push("기준일은 대장의 「허가일」입니다. HFLS는 건축허가등 「신청일」 기준이므로 신청일을 확인해 고치십시오.");
    if (date < D.P92) notes.push("1992.7.28. 이전 허가는 판정을 지원하지 않습니다(참고값).");
  }
  const pms = (data.pms || []).filter((p) => /증축|용도변경|대수선|개축|재축/.test(p.archGb));
  if (pms.length) notes.push(`이 지번에 증축·용도변경 등 인허가 ${pms.length}건이 있습니다(동 구분 없음 — 고른 건축물의 것인지 이력 표에서 확인). 입력은 현재 대장(변경 후) 기준입니다.`);
  if (parkAll && use !== "parking") notes.push(`층별개요의 주차장 ${r2(parkAll)}㎡(지하 ${r2(parkUg)}㎡)를 「건물 내부 차고·주차장」에 넣었습니다 — 기계식·옥상 주차는 따로 확인하십시오.`);

  const f = {};
  if (parkAll && use !== "parking") {
    f.parkingInside = String(r2(parkAll));
    if (parkUg) f.ugParking = String(r2(parkUg));
  }
  const hh = title.hhld || (data.recap && data.recap.hhld) || 0;
  if (hh && u && u.g.some((k) => ["apt", "row", "multi", "mixed_res"].includes(k))) f.households = String(hh);

  const input = {
    ...EMPTY,
    action: "new",
    date,
    grp: u ? u.no : "",
    use: use || "",
    area: tot ? String(r2(tot)) : sum ? String(r2(sum)) : "",
    gf: String(gf),
    bf: String(bf),
    floors: fx,
    f,
    completed: title.useAprDay || "",
    dec: {},
  };
  if (!use) notes.unshift("소방 용도를 정하지 못했습니다 — 기존 건축물 화면에서 대상물 분류를 직접 고르십시오.");
  return { input, use, rows, notes, unsure };
}

const dot = (d) => (d ? `${d.replace(/-/g, ".")}.` : "");
/**
 * (v2.58.0) 건축인허가 층별개요(허가 당시) → 기존 건축물 입력값
 * @param {object} data   api/bld op=bld 응답
 * @param {object} title  고른 표제부(위치·구조 등 참고)
 * @param {object} p      data.pms 중 하나(floors·dongs 포함)
 * @param {string} dongPk 허가 안의 동(mgmDongOulnPk) — 동이 하나면 ""
 */
export function fromPermit(data, title, p, dongPk, EMPTY) {
  // 면적 0인 줄은 「이 허가에서 바뀌지 않은 층」 표시라 뺌(2026.12.5. 실제 자료)
  const fl = (p.floors || []).filter((f) => (!dongPk || f.dongPk === dongPk) && f.area > 0);
  const dongs = p.dongs || [];
  const d = dongs.find((x) => x.dongPk === dongPk) || (dongs.length === 1 ? dongs[0] : null);
  const sum = fl.reduce((t, f) => t + (f.area || 0), 0);
  const t2 = {
    ...title,
    pk: "__pms",
    dongNm: "",
    pmsDay: p.pmsDay,
    useAprDay: p.useAprDay || "",
    totArea: (d && d.totArea) || (dongs.length <= 1 ? p.totArea : 0) || sum || 0,
    grnd: 0,
    ugrnd: 0,
    mainPurps: (d && d.purps) || p.mainPurps || title.mainPurps,
    mainPurpsCd: (d && d.purpsCd) || "",
    etcPurps: "",
    hhld: (d && d.hhld) || 0,
  };
  const data2 = {
    ...data,
    titles: [t2],
    recap: null,
    pms: [],
    floors: fl.map((f) => ({ pk: "__pms", dongNm: "", gb: f.gb, no: f.no, noNm: f.noNm || "", mainAtch: "주건축물", mainPurps: f.purps, mainPurpsCd: f.purpsCd, etcPurps: f.etcPurps || "", area: f.area, exct: false })),
  };
  const r = toExisting(data2, t2, EMPTY);
  r.notes = r.notes.filter((n) => !/^기준일은 대장의|^이 지번에 증축/.test(n));
  r.notes.unshift(`${p.archGb || "허가"}(${dot(p.pmsDay)}) 당시 건축인허가 층별개요로 넣었습니다. 기준일은 이 허가일이며 HFLS는 「신청일」 기준이므로 신청일을 확인해 고치십시오.`);
  if (/증축|용도변경|대수선|개축|재축/.test(p.archGb || "")) r.notes.push(`${p.archGb} 허가의 층별개요는 그 허가에서 바뀐 부분만 담고 있습니다 — 건축물 전체가 아니므로 산정 전에 대장 원본으로 확인하십시오.`);
  return r;
}

// ---------- (v2.58.2) 다중이용업소 해당 여부(조회 화면 정렬·강조용 — 최종 판단은 현장·서류) ----------
// 다중이용업소법 시행령 제2조: 면적·층과 관계없이 해당하는 업종
const BIZ_ALWAYS = {
  singing_bars: "단란주점영업",
  entertainment_bars: "유흥주점영업",
  movie_theaters: "영화상영관",
  video_viewing_rooms: "비디오물감상실업",
  video_mini_theaters: "비디오물소극장업",
  mixed_video_content_providers: "복합영상물제공업",
  mixed_game_providers: "복합유통게임제공업",
  karaoke_rooms: "노래연습장업",
  postpartum_care: "산후조리업",
};
const FOOD = ["general_restaurants", "rest_cafes", "bakeries"];
const GAME = ["general_game_providers", "youth_game_providers", "pc_bangs"];
/**
 * 업소 한 곳의 다중이용업소 해당 여부
 * @returns {{ lv: 2|1|0, why: string }} 2 해당 · 1 확인 필요 · 0 해당 안 될 가능성 높음
 */
export function bizLevel(b) {
  const multi = String(b.multi || "").trim();
  const yes = /^(Y|1)$/i.test(multi);
  const no = /^(N|0)$/i.test(multi);
  const area = Math.max(0, ...(b.areas || []).map(([, v]) => v || 0));
  const ug = /지하/.test(b.floors || "");
  const fl = /^(\d+)층/.exec(b.floors || "");
  if (yes) return { lv: 2, why: "인허가 자료에 다중이용업소로 표시" };
  if (BIZ_ALWAYS[b.slug]) return { lv: 2, why: `${BIZ_ALWAYS[b.slug]} — 면적·층 관계없이 해당(영 제2조)` };
  if (FOOD.includes(b.slug)) {
    if (area >= 100 || (ug && area >= 66)) return { lv: 1, why: `영업장 ${area}㎡${ug ? "(지하층)" : ""} — 면적 기준 이상, 지상 1층·지상과 직접 접한 층으로 외부 출입구가 직접 연결되면 제외(영 제2조제1호)${no ? " · 인허가 자료는 「아님」" : ""}` };
    return { lv: 0, why: area ? `영업장 ${area}㎡ — 면적 기준(100㎡, 지하층 66㎡) 미만` : "면적 자료 없음" };
  }
  if (GAME.includes(b.slug)) {
    if (ug || (fl && +fl[1] >= 2)) return { lv: 2, why: `${b.floors} 영업장 — 지상 1층·외부 직접 연결 제외 규정에 해당하지 않음(영 제2조)` };
    return { lv: 1, why: "지상 1층(또는 지상과 직접 접한 층)이고 주된 출입구가 외부 지면과 직접 연결되면 제외 — 층·출입구 확인" };
  }
  if (b.slug === "public_baths") return { lv: 1, why: "찜질방 등 일부 목욕장업만 해당 — 시설·수용인원 확인" };
  return { lv: 1, why: "같은 인허가 업종 안에 다중이용업(스크린골프·안마시술소·키즈카페·콜라텍)이 섞여 있어 영업 형태 확인" };
}
