// (v2.76.0) 민원 날짜계산기 — 달력 표시용 가공(계산 결과는 dateCalc.js 그대로, 여기서는 날마다 산입 여부만 표시)
import { toD, fmt, addDays, civilEnd, civilBack } from "./dateCalc";

// 날마다의 표시 — count: 산입(셈에 들어감) / skip: 산입 안 됨(토·일·공휴일 제외) / base: 기산점(초일 불산입·기준일) / ext: 말일 휴일이라 넘어간 날
export const MARK_K = { count: "산입", skip: "산입 안 됨", base: "기산점", ext: "휴일 연장" };

/** 항목·선택지에서 실제로 쓰는 계산법·기간 */
export function effective(item, optionIndex) {
  const opt = item.options && optionIndex != null ? item.options[optionIndex] : null;
  return {
    code: (opt && opt.code) || item.code,
    amount: opt ? opt.amount : item.amount,
    unit: (opt ? opt.unit : item.unit) || "D",
    addInput: (opt && opt.addInput) || null,
    label: opt ? opt.label || `${opt.amount ?? ""}${opt.unit || ""}` : null,
  };
}

/** 시간 단위로 입력하는 계산법(민원처리법 §19① 근무시간) */
export const isHourCode = (code) => code === "MW_H" || code === "MW_I";
/** 기준일에서 거꾸로 세는 계산법 */
export const isBackCode = (code, dir) => code === "MB_R" || code === "EV_PRE" || (code === "SP_B9" && (dir || "before") === "before");

const WORK = [
  [9, 12],
  [13, 18],
];
/** 근무시간을 날마다 나눔(dateCalc.js의 근무시간 계산과 같은 방식) → Map(날짜 → 시간) */
export function workSplit(base, hhmm, hours, cal) {
  const out = new Map();
  let d = toD(base);
  let [H, Mi] = (hhmm || "09:00").split(":").map(Number);
  let t = H + Mi / 60;
  let left = hours;
  for (let guard = 0; guard < 400 && left > 1e-9; guard++) {
    if (cal.isOff(d)) {
      d = addDays(d, 1);
      t = 0;
      continue;
    }
    let used = 0;
    for (const [a, b] of WORK) {
      const s = Math.max(a, t);
      if (s >= b || left <= 1e-9) continue;
      const take = Math.min(b - s, left);
      used += take;
      left -= take;
      t = s + take;
    }
    if (used) out.set(fmt(d), Math.round(used * 100) / 100);
    d = addDays(d, 1);
    t = 0;
  }
  return out;
}

/**
 * 달력 표시 — 날짜(YYYY-MM-DD) → { k: count|skip|base|ext, h?: 근무시간 }
 *  eff: effective() 결과, inp: { base, time, amount, unit, direction, mbrMode }, res: calcItem 결과
 */
export function dayMarks(eff, inp, res, cal) {
  const m = new Map();
  if (!res || !res.ok) return m;
  const base = toD(inp.base);
  const n = inp.amount;
  const u = inp.unit || "D";
  const dl = toD(res.deadline);
  const span = (a, b, k) => {
    for (let d = a; d <= b; d = addDays(d, 1)) m.set(fmt(d), { k });
  };
  const work = (a, b) => {
    for (let d = a; d <= b; d = addDays(d, 1)) m.set(fmt(d), { k: cal.isOff(d) ? "skip" : "count" });
  };
  switch (eff.code) {
    case "MB":
    case "ORD": {
      const start = addDays(base, 1);
      const end = civilEnd(start, n, u);
      m.set(fmt(base), { k: "base" });
      span(start, end, "count");
      if (dl > end) span(addDays(end, 1), dl, "ext");
      break;
    }
    case "MW_C":
    case "HJ": {
      const end = civilEnd(base, n, u);
      span(base, end, "count");
      if (dl > end) span(addDays(end, 1), dl, "ext");
      break;
    }
    case "MW_D":
      work(base, dl);
      break;
    case "SP_23③":
      m.set(fmt(base), { k: "base" });
      work(addDays(base, 1), dl);
      break;
    case "MW_H":
    case "MW_I": {
      const hours = eff.code === "MW_I" ? 3 : n * 8;
      const split = workSplit(inp.base, inp.time, hours, cal);
      for (let d = base; d <= dl; d = addDays(d, 1)) {
        const h = split.get(fmt(d));
        m.set(fmt(d), h ? { k: "count", h } : { k: cal.isOff(d) ? "skip" : "count", h: 0 });
      }
      break;
    }
    case "MB_R":
    case "SP_B9": {
      if (eff.code === "SP_B9" && (inp.direction || "before") !== "before") {
        m.set(fmt(base), { k: "base" });
        span(addDays(base, 1), dl, "count");
        break;
      }
      // 기준일 불산입, 전날이 1일째로 거꾸로 셈
      m.set(fmt(base), { k: "base" });
      const far = civilBack(base, n, u);
      span(far, addDays(base, -1), "count");
      break;
    }
    case "CYC":
      span(base, civilEnd(base, n, u), "count");
      break;
    case "SP_DS":
    case "EV_PRE":
      m.set(fmt(base), { k: "base" });
      break;
    default:
      break;
  }
  return m;
}

/** 달력에 그릴 달 목록 — 길면 처음 한 달과 끝 두 달만(가운데는 생략 개수) */
export function monthsToShow(dates) {
  const ds = dates.filter(Boolean).sort();
  if (!ds.length) return { months: [], gap: 0, gapAt: -1 };
  const a = toD(ds[0]);
  const b = toD(ds[ds.length - 1]);
  const all = [];
  for (let y = a.getUTCFullYear(), mo = a.getUTCMonth(); y < b.getUTCFullYear() || (y === b.getUTCFullYear() && mo <= b.getUTCMonth()); ) {
    all.push({ y, m: mo });
    mo += 1;
    if (mo === 12) {
      mo = 0;
      y += 1;
    }
  }
  if (all.length <= 4) return { months: all, gap: 0, gapAt: -1 };
  return { months: [all[0], ...all.slice(-2)], gap: all.length - 3, gapAt: 1 };
}

/** 한 달 칸(일요일 시작) — null은 빈칸 */
export function monthCells(y, mo) {
  const first = new Date(Date.UTC(y, mo, 1));
  const days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const cells = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(fmt(new Date(Date.UTC(y, mo, d))));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** 산입된 날 수(달력 아래 요약) */
export function countSummary(marks) {
  let count = 0;
  let skip = 0;
  let hours = 0;
  for (const v of marks.values()) {
    if (v.k === "count") count += 1;
    if (v.k === "skip") skip += 1;
    if (v.h) hours += v.h;
  }
  return { count, skip, hours: Math.round(hours * 100) / 100 };
}

const PCODE = { MB: ["P1", "P2", "P3", "P4", "P6"], ORD: ["P1", "P2", "P3", "P4"], MB_R: ["P11"], MW_D: ["P9"], MW_H: ["P9"], MW_I: ["P9"], MW_C: ["P9"], HJ: ["P5", "P7"], "SP_23③": ["P12"], EV_PRE: ["P13"] };
/** 관련 계산원칙 — 항목 글에 적힌 P번호 + 계산법의 기본 원칙 */
export function relatedPrinciples(item, eff, principles) {
  const txt = [item.rationale, item.firstDayRule, item.countUnit, item.endHolidayRule, item.note, ...(item.issues || []).map((x) => (typeof x === "string" ? x : JSON.stringify(x)))].join(" ");
  const ids = new Set([...(PCODE[eff.code] || []), ...(txt.match(/P\d+/g) || [])]);
  if (item.fineIds && item.fineIds.length) ids.add("P14");
  return principles.filter((p) => ids.has(p.id));
}

/** 관련 해석례 — 원칙·항목 글에 나온 번호(예: 21-0074)와 맞는 해석례 중 근거로 쓸 수 있는 것(usable) */
export function relatedInterps(item, prins, interps) {
  const txt = [item.rationale, item.firstDayRule, item.countUnit, item.endHolidayRule, item.note, ...prins.map((p) => `${p.interpretations || ""} ${p.basisText || ""}`)].join(" ");
  const refs = new Set(txt.match(/\d{2,4}[-도두다누]\d{3,5}/g) || []);
  return interps.filter((x) => x.usable && x.ref && [...refs].some((r) => x.ref.includes(r)));
}

/** 목록 검색(민원명·조문·ID·기간 문구) */
export function searchItems(items, law, q) {
  const s = (q || "").trim().toLowerCase();
  return items.filter((i) => (!law || i.lawKey === law) && (!s || [i.id, i.name, i.basis, i.periodText, i.startLabel].some((x) => (x || "").toLowerCase().includes(s))));
}

// ============================================================
// (v2.77.0) 정리 목록 — 과태료·벌금 대상 중 날짜 셈이 자주 쟁점이 되는 기한만
//  · 데이터(dateCalcData.json)는 그대로 두고, 여기서 고른 항목·쉬운 이름·기준일 칸 이름만 정한다
//  · 빼는 기준: 「○일 전까지·~하기 전」(거꾸로 세는 기한), 날짜 계산이 안 되는 항목, 주기·보관기간·처분기간
// ============================================================
export const TOPICS = ["소방안전관리자", "자체점검", "훈련·진단", "위험물", "업 등록·공사", "다중이용업"];

// [ID, 쉬운 이름, 기준일 칸 이름, 묶음]
export const CURATED = [
  ["HW-058", "소방안전관리자 선임(신규)", "사용승인일", "소방안전관리자"],
  ["HW-059", "소방안전관리자 선임(증축·용도변경)", "증축 사용승인일·용도변경 대장 기재일", "소방안전관리자"],
  ["HW-060", "소방안전관리자 선임(양수·경매 등)", "권리 취득일(또는 선임 안내 받은 날)", "소방안전관리자"],
  ["HW-062", "소방안전관리자 재선임(해임·퇴직)", "해임·퇴직일(근무 종료일)", "소방안전관리자"],
  ["HW-067", "소방안전관리보조자 선임(신규)", "사용승인일", "소방안전관리자"],
  ["HW-069", "소방안전관리보조자 재선임(해임·퇴직)", "해임·퇴직일(근무 종료일)", "소방안전관리자"],
  ["HW-071", "소방안전관리자·보조자 선임신고", "선임일", "소방안전관리자"],
  ["HW-075", "건설현장 소방안전관리자 선임신고", "선임일", "소방안전관리자"],
  ["HW-088", "소방안전관리자 실무교육(최초)", "선임일", "소방안전관리자"],
  ["SB-030", "최초점검(신축 등)", "사용승인일", "자체점검"],
  ["SB-043", "자체점검 결과보고서 제출(관리업자 → 관계인)", "점검 끝난 날", "자체점검"],
  ["SB-044", "자체점검 결과 보고(관계인 → 소방서)", "점검 끝난 날", "자체점검"],
  ["SB-042", "점검인력 배치상황 통보(관리업자)", "점검 끝난 날", "자체점검"],
  ["SB-046", "이행계획 완료(수리·정비)", "결과 보고일", "자체점검"],
  ["SB-047", "이행계획 완료(철거·교체)", "결과 보고일", "자체점검"],
  ["SB-048", "이행완료 보고", "이행 완료일", "자체점검"],
  ["SB-053", "자체점검기록표 게시", "결과 보고일", "자체점검"],
  ["HW-096", "소방훈련·교육 결과 제출", "훈련·교육 실시일", "훈련·진단"],
  ["HW-054", "화재예방안전진단 결과 제출", "진단 완료일", "훈련·진단"],
  ["WH-36", "위험물안전관리자 재선임(해임·퇴직)", "해임·퇴직일", "위험물"],
  ["WH-37", "위험물안전관리자 선임신고", "선임일", "위험물"],
  ["WH-49", "위험물 정기점검 결과 제출", "정기점검일", "위험물"],
  ["WH-25", "위험물 제조소등 지위승계 신고", "승계일", "위험물"],
  ["WH-27", "위험물 제조소등 용도폐지 신고", "용도 폐지일", "위험물"],
  ["KS-07", "공사업 등록사항 변경신고", "변경일", "업 등록·공사"],
  ["KS-11", "공사업 휴업·폐업·재개업 신고", "휴업·폐업·재개업일", "업 등록·공사"],
  ["KS-13", "공사업 지위승계 신고", "상속·양수·합병일", "업 등록·공사"],
  ["KS-29", "착공신고 중요사항 변경신고", "변경일", "업 등록·공사"],
  ["KS-37", "하자보수(또는 보수계획 통보)", "하자 통보 받은 날", "업 등록·공사"],
  ["KS-42", "공사감리자 변경신고", "변경일", "업 등록·공사"],
  ["KS-46", "감리원 배치통보", "감리원 배치일", "업 등록·공사"],
  ["SB-074", "관리업 등록사항 변경신고", "변경일", "업 등록·공사"],
  ["SB-076", "관리업 지위승계 신고", "승계일", "업 등록·공사"],
  ["DJ-07", "다중이용업 수시교육", "위반 적발일", "다중이용업"],
];

export const LAW_NAME = { KS: "공사업법", SB: "소방시설법", HW: "화재예방법", DJ: "다중이용업소법", WH: "위험물안전관리법" };
const CIRC = (c) => c.charCodeAt(0) - 0x245f; // ① → 1

/** 「법 §50③3」 → 「화재예방법 제50조제3항제3호」, 「규칙 §14①」 → 「… 시행규칙 제14조제1항」 */
export function prettyRef(text, lawKey) {
  if (!text) return text;
  const law = LAW_NAME[lawKey] || "";
  return String(text).replace(/(?:(?<![가-힣])(시행규칙|시행령|규칙|규|영|법))?\s?§\s?(\d+)(의\d+)?([①-⑳])?(?:(\d+(?:의\d+)?)|\s(\d+(?:의\d+)?)(?=호))?(호)?/g, (m, pre, jo, ui, hang, ho1, ho2) => {
    const ho = ho1 || ho2;
    const lead = !pre && m.startsWith(" ") ? " " : "";
    const p = lead + (pre === "법" ? `${law} ` : pre === "영" || pre === "시행령" ? `${law} 시행령 ` : pre === "규칙" || pre === "규" || pre === "시행규칙" ? `${law} 시행규칙 ` : "");
    return `${p}제${jo}조${ui || ""}${hang ? `제${CIRC(hang)}항` : ""}${ho ? `제${ho.replace(/의(\d+)/, "호의$1").replace(/^(\d+)$/, "$1호")}` : ""}`;
  });
}

const SAME = /^(위와 같음|〃|같음)/;
const FINE_AMT = /(?:\d+년 이하 징역 또는 )?[\d천백,]+만원 이하 벌금/;

/** 정리 목록 — 고른 항목에 쉬운 이름·기준일 칸·묶음을 붙인다(없는 ID는 건너뜀) */
export function curatedItems(items) {
  const by = new Map(items.map((i) => [i.id, i]));
  return CURATED.filter(([id]) => by.has(id)).map(([id, dispName, baseLabel, topic]) => ({ ...by.get(id), dispName, baseLabel, topic }));
}

/** 제재 — 과태료(과태료 행이 있으면) 또는 벌금(벌칙 문구에 벌금이 있으면).
 *  「위와 같음」은 데이터 순서상 앞 항목의 문구를 따른다. 금액이 안 적힌 같은 조항은 다른 항목 문구에서 찾는다. */
export function sanctionInfo(item, items, fines) {
  const F = new Map(fines.map((f) => [f.id, f]));
  const fineList = (item.fineIds || []).map((id) => F.get(id)).filter((f) => f && f.kind === "과태료");
  if (fineList.length) return { kind: "과태료", fines: fineList, lines: [], headline: null };
  let txt = item.sanction || "";
  const idx = items.findIndex((i) => i.id === item.id);
  if (SAME.test(txt.trim())) {
    // 앞쪽에서 금액까지 적힌 첫 문구(같은 법)를 따른다
    for (let k = idx - 1; k >= 0 && items[k].lawKey === item.lawKey; k--) {
      const t = items[k].sanction || "";
      if (!SAME.test(t.trim()) && FINE_AMT.test(t)) {
        txt = t;
        break;
      }
    }
  }
  if (!/벌금|징역/.test(txt) && !/§/.test(txt)) return { kind: null, fines: [], lines: [], headline: null };
  let m = txt.match(FINE_AMT);
  if (!m) {
    const ref = (txt.match(/§\s?\d+[①-⑳]?\d*/) || [])[0];
    if (ref) {
      const other = items.find((i) => i.lawKey === item.lawKey && (i.sanction || "").includes(ref) && FINE_AMT.test(i.sanction || ""));
      if (other) m = other.sanction.match(FINE_AMT);
    }
  }
  if (!m && !/벌금|징역/.test(txt)) return { kind: null, fines: [], lines: [], headline: null };
  const lines = txt
    .split(/\.\s+|;\s+/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter(Boolean)
    .map((s) => prettyRef(s, item.lawKey));
  return { kind: "벌금", fines: [], lines, headline: m ? m[0] : null };
}

/** 셈 방식 — 쉬운 말 설명(목록 항목이 쓰는 방식 + 헷갈리기 쉬운 다른 방식) */
export const METHODS = [
  {
    key: "MB",
    title: "첫날 빼고 셈(민법 방식)",
    who: "신고·선임·제출 기한 대부분",
    rules: ["기준일(첫날)은 세지 않고 다음 날이 1일째입니다.", "토·일·공휴일도 셉니다.", "끝날이 토·일·공휴일이면 다음 날로 넘어갑니다(연휴면 연휴 다음 날).", "개월·년 기간은 끝 달의 같은 날 전날에 끝납니다(그날이 없으면 그 달 말일)."],
    basis: "행정기본법 제6조제1항 → 민법 제157조·제160조·제161조",
    prins: ["P1", "P2", "P3", "P4", "P6"],
  },
  {
    key: "SP_23③",
    title: "첫날 빼고, 토·일·공휴일도 빼고 셈",
    who: "자체점검 결과 보고만",
    rules: ["점검이 끝난 날은 세지 않습니다.", "토·일·공휴일은 세지 않고 근무일만 셉니다.", "배치상황 통보·이행계획 완료·이행완료 보고에는 적용하지 않습니다(민법 방식)."],
    basis: "소방시설법 시행규칙 제23조제3항",
    prins: ["P12"],
  },
  {
    key: "HJ",
    title: "첫날부터 셈",
    who: "영업정지·자격정지 같은 제한 기간(이 목록에는 없음)",
    rules: ["첫날이 1일째입니다.", "끝날이 토·일·공휴일이어도 그날 끝납니다.", "이렇게 세는 것이 국민에게 불리하면 민법 방식으로 셉니다."],
    basis: "행정기본법 제6조제2항",
    prins: ["P5", "P7"],
  },
  {
    key: "MW",
    title: "근무시간·근무일로 셈",
    who: "민원 처리기간(행정기관이 처리하는 기간, 이 목록에는 없음)",
    rules: ["5일 이하: 접수 시각부터 근무시간으로 셉니다(하루 8시간, 토·일·공휴일 제외).", "6일 이상: 접수일이 1일째, 근무일만 셉니다.", "주·월·년: 접수일이 1일째입니다."],
    basis: "민원처리법 제19조",
    prins: ["P9"],
  },
  {
    key: "DELAY",
    title: "과태료 지연기간",
    who: "기한을 넘겨 늦게 낸 경우",
    rules: ["기한 다음 날부터 하루씩 셉니다(토·일·공휴일 포함).", "1개월 미만·3개월 이상 같은 구간은 과태료 별표 문구대로 나눕니다."],
    basis: "각 법 시행령 과태료 별표",
    prins: ["P14"],
  },
];

/** 항목이 쓰는 셈 방식 */
export const methodOf = (item) => METHODS.find((m) => m.key === item.code) || null;

/** 원칙 글의 계산 기호(MB·HJ 등)와 P번호를 지운다 */
export const plainText = (s) =>
  String(s || "")
    .replace(/\((?:MB|MB_R|HJ|MW|SP_23③|EV_PRE|SP_B9)[^)]*\)/g, "")
    .replace(/\b(?:MB_R|MB|HJ|MW_[A-Z]|SP_23③|SP_B9|EV_PRE)\b/g, "")
    .replace(/(^|[\s(])P\d+:?\s*/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
