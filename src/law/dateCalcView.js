// (v2.76.0) 민원 날짜계산기 — 달력 표시용 가공(계산 결과는 dateCalc.js 그대로, 여기서는 날마다 산입 여부만 표시)
import { toD, fmt, addDays, civilEnd, civilBack } from "./dateCalc";

// 날마다의 표시 — count: 산입(셈에 들어감) / skip: 산입 안 됨(토·일·공휴일 제외) / base: 기산점(초일 불산입·기준일) / ext: 말일 휴일이라 넘어간 날
export const MARK_K = { count: "산입", skip: "불산입(토·일·공휴일)", base: "초일(불산입)", ext: "말일 연장" };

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
// (v2.85.0) 검토의견 D5 — 자체점검 보고 2건은 시행규칙 제23조제3항(P12)만 근거로 표시
const ONLY_PRINS = { "SB-043": ["P12"], "SB-044": ["P12"] };
// (v2.85.0) 검토의견 D5 — 화면에서 뺀 해석례(링크 정정 메모라 근거가 아님)
export const HIDDEN_INTERPS = new Set(["I-051"]);
export function relatedPrinciples(item, eff, principles, fines) {
  if (ONLY_PRINS[item.id]) return principles.filter((p) => ONLY_PRINS[item.id].includes(p.id));
  const txt = [item.rationale, item.firstDayRule, item.countUnit, item.endHolidayRule, item.note, ...(item.issues || []).map((x) => (typeof x === "string" ? x : JSON.stringify(x)))].join(" ");
  const ids = new Set([...(PCODE[eff.code] || []), ...(txt.match(/P\d+/g) || [])]);
  ids.delete("P14");
  // (v2.85.0) 검토의견 D4 — 과태료 지연기간(P14)은 지연기간형 과태료가 연결된 항목에만
  const F = new Map((fines || []).map((f) => [f.id, f]));
  if ((item.fineIds || []).some((id) => F.get(id) && F.get(id).scheme === "delay")) ids.add("P14");
  return principles.filter((p) => ids.has(p.id));
}

/** 관련 해석례 — 원칙·항목 글에 나온 번호(예: 21-0074)와 맞는 해석례 중 근거로 쓸 수 있는 것(usable) */
export function relatedInterps(item, prins, interps) {
  const txt = [item.rationale, item.firstDayRule, item.countUnit, item.endHolidayRule, item.note, ...prins.map((p) => `${p.interpretations || ""} ${p.basisText || ""}`)].join(" ");
  const refs = new Set(txt.match(/\d{2,4}[-도두다누]\d{3,5}/g) || []);
  return interps.filter((x) => x.usable && x.ref && !HIDDEN_INTERPS.has(x.id) && [...refs].some((r) => x.ref.includes(r)));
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
export const TOPICS = ["소방안전관리자", "자체점검", "소방훈련·안전진단", "위험물 안전관리", "공사업·관리업", "다중이용업"];

// [ID, 쉬운 이름, 기준일 칸 이름, 묶음]
export const CURATED = [
  ["HW-058", "소방안전관리자 선임(신규)", "사용승인일", "소방안전관리자"],
  ["HW-059", "소방안전관리자 선임(증축·용도변경)", "증축 사용승인일·용도변경 대장 기재일", "소방안전관리자"],
  ["HW-060", "소방안전관리자 선임(양수·경매 등)", "권리 취득일(또는 선임 안내 수령일)", "소방안전관리자"],
  ["HW-062", "소방안전관리자 재선임(해임·퇴직)", "해임·퇴직일(근무 종료일)", "소방안전관리자"],
  // (v2.85.0) 검토의견 A-2 — 선임 기준일 추가(v2.85.1 원문 대조: 건설현장 해임 재선임만 확인필요)
  ["HW-061", "소방안전관리자 선임(관리 권원 분리·조정)", "권원 분리·조정일", "소방안전관리자"],
  ["HW-063", "소방안전관리자 선임(업무대행 종료)", "업무대행 종료일", "소방안전관리자"],
  ["HW-064", "소방안전관리자 선임(자격 정지·취소)", "자격 정지·취소일", "소방안전관리자"],
  ["HW-062Y", "소방안전관리자 선임(선임 유예 후 사용개시)", "사용개시일", "소방안전관리자"],
  ["HW-073D", "소방안전관리자 선임(감독자 교육 미이수)", "감독자 교육기한 만료일", "소방안전관리자"],
  ["HW-075R", "건설현장 소방안전관리자 재선임(해임)", "해임일", "소방안전관리자"],
  // (v2.85.0) 검토의견 A-3 — 선임 연기
  ["HW-065D", "소방안전관리자 선임 연기기한", "시험일·수료일", "소방안전관리자"],
  ["HW-066", "선임 연기 → 선임기간 지정 통보(소방서장)", "연기신청서 접수일", "소방안전관리자"],
  ["HW-067", "소방안전관리보조자 선임(신규)", "사용승인일", "소방안전관리자"],
  ["HW-069", "소방안전관리보조자 재선임(해임·퇴직)", "해임·퇴직일(근무 종료일)", "소방안전관리자"],
  ["HW-071", "소방안전관리자·보조자 선임신고", "선임일", "소방안전관리자"],
  ["HW-075", "건설현장 소방안전관리자 선임신고", "선임일", "소방안전관리자"],
  ["HW-088", "소방안전관리자 실무교육(최초)", "선임일", "소방안전관리자"],
  ["HW-090M", "소방안전관리보조자 실무교육(최초·지정된 사람)", "선임일", "소방안전관리자"],
  ["HW-073", "업무대행 감독자 교육", "감독자 선임일", "소방안전관리자"],
  ["SB-030", "최초점검(신축 등)", "사용승인일", "자체점검"],
  ["SB-043", "자체점검 결과보고서 제출(관리업자 → 관계인)", "점검 완료일", "자체점검"],
  ["SB-044", "자체점검 결과 보고(관계인 → 소방서)", "점검 완료일", "자체점검"],
  ["SB-042", "점검인력 배치상황 통보(관리업자)", "점검 완료일", "자체점검"],
  ["SB-046", "이행계획 완료(수리·정비)", "결과 보고일", "자체점검"],
  ["SB-047", "이행계획 완료(철거·교체)", "결과 보고일", "자체점검"],
  ["SB-048", "이행완료 보고", "이행 완료일", "자체점검"],
  ["SB-053", "자체점검기록표 게시", "결과 보고일", "자체점검"],
  ["HW-096", "소방훈련·교육 결과 제출", "훈련·교육 실시일", "소방훈련·안전진단"],
  ["HW-054", "화재예방안전진단 결과 제출", "진단 완료일", "소방훈련·안전진단"],
  ["WH-36", "위험물안전관리자 재선임(해임·퇴직)", "해임·퇴직일", "위험물 안전관리"],
  ["WH-37", "위험물안전관리자 선임신고", "선임일", "위험물 안전관리"],
  ["WH-49", "위험물 정기점검 결과 제출", "정기점검 실시일", "위험물 안전관리"],
  ["WH-25", "위험물 제조소등 지위승계 신고", "승계일", "위험물 안전관리"],
  ["WH-27", "위험물 제조소등 용도폐지 신고", "용도 폐지일", "위험물 안전관리"],
  ["KS-07", "공사업 등록사항 변경신고", "변경일", "공사업·관리업"],
  ["KS-11", "공사업 휴업·폐업·재개업 신고", "휴업·폐업·재개업일", "공사업·관리업"],
  ["KS-13", "공사업 지위승계 신고", "상속·양수·합병일", "공사업·관리업"],
  ["KS-29", "착공신고 중요사항 변경신고", "변경일", "공사업·관리업"],
  ["KS-37", "하자보수(또는 보수계획 통보)", "하자 통보 수령일", "공사업·관리업"],
  ["KS-42", "공사감리자 변경신고", "변경일", "공사업·관리업"],
  ["KS-46", "감리원 배치통보", "감리원 배치일", "공사업·관리업"],
  ["SB-074", "관리업 등록사항 변경신고", "변경일", "공사업·관리업"],
  ["SB-076", "관리업 지위승계 신고", "승계일", "공사업·관리업"],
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
    // (v2.85.0) 조항이 여럿이면 차례로(예: 「법 §35①② 위반 미선임: 법 §50③3」 → §50③3의 금액)
    for (const ref of txt.match(/§\s?\d+[①-⑳]?\d*/g) || []) {
      const other = items.find((i) => i.lawKey === item.lawKey && (i.sanction || "").includes(ref) && FINE_AMT.test(i.sanction || ""));
      if (other) {
        m = other.sanction.match(FINE_AMT);
        break;
      }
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

/** 기간 계산 방식 — 개조식 설명(목록 항목이 쓰는 방식 + 혼동하기 쉬운 다른 방식)
 *  (v2.78.0) 문체를 「~셈·~임」 개조식으로, 용어를 초일 산입·불산입·만료일 등 실무 용어로 */
export const METHODS = [
  {
    key: "MB",
    title: "민법 방식 — 초일 불산입",
    short: "초일 불산입 · 말일이 토요일·공휴일이면 익일 만료",
    who: "신고·선임·제출 기한 대부분",
    rules: ["초일 불산입 — 기산 사건일 익일이 1일째", "기간 중 토·일·공휴일 산입", "말일이 토요일·공휴일이면 익일 만료(연휴 시 연휴 다음 날)", "월·연 단위: 역(曆)에 따라 계산 — 최종 월의 기산일 해당일 전일 만료(해당일 없으면 그 월 말일)"],
    basis: "행정기본법 제6조제1항 → 민법 제157조·제160조·제161조",
    prins: ["P1", "P2", "P3", "P4", "P6"],
  },
  {
    key: "SP_23③",
    title: "근무일 계산 — 초일·휴일 불산입",
    short: "초일 불산입 · 토·일·공휴일 불산입(근무일만 산입)",
    who: "자체점검 결과 보고·결과보고서 제출에 한함",
    rules: ["점검 완료일(초일) 불산입", "토·일·공휴일 불산입 — 근무일만 산입", "배치상황 통보·이행계획 완료·이행완료 보고는 미적용(민법 방식)"],
    basis: "소방시설법 시행규칙 제23조제3항",
    prins: ["P12"],
  },
  {
    key: "HJ",
    title: "행정기본법 방식 — 초일 산입",
    short: "초일 산입 · 말일이 휴일이어도 그날 만료",
    who: "영업정지·자격정지 등 권익 제한 기간(본 목록 해당 없음)",
    rules: ["초일 산입 — 개시일이 1일째", "말일이 토요일·공휴일이어도 그날 만료", "국민에게 불리한 경우 민법 방식 적용"],
    basis: "행정기본법 제6조제2항",
    prins: ["P5", "P7"],
  },
  {
    key: "MW",
    title: "민원 처리기간 — 근무시간·근무일",
    short: "5일 이하 근무시간 · 6일 이상 근무일",
    who: "행정기관의 민원 처리기간(선임 연기 시 선임기간 지정 통보)",
    rules: ["5일 이하: 접수 시각부터 근무시간 계산(1일 8시간, 토·일·공휴일 제외)", "6일 이상: 초일 산입, 근무일만 산입", "주·월·연 단위: 초일 산입"],
    basis: "민원 처리에 관한 법률 제19조",
    prins: ["P9"],
  },
  {
    key: "DELAY",
    title: "과태료 지연기간",
    short: "만료일 익일부터 역일 산입",
    who: "법정 기한 경과 후 이행(신고·제출·보고 등)",
    rules: [
      "만료일 익일부터 역일(曆日) 산입 — 토·일·공휴일 포함",
      "월 단위 구간: 만료일 익일 기산, 해당 월수 경과 여부로 판단",
      "구간 경계(미만·이상·초과·이내)는 과태료 별표 문언 기준",
      "위험물안전관리법: 별표9 자체 기준(기한 익일 기산 30일 이내·31일 이후)",
    ],
    note: "지연기간 산정 방법은 별표에 규정 없음(해석 기준) — 확인필요",
    basis: "각 법 시행령 과태료 부과기준 별표",
    prins: ["P14"],
  },
];

/** 항목이 쓰는 셈 방식 */
export const methodOf = (item) => METHODS.find((m) => m.key === item.code || (m.key === "MW" && /^MW_/.test(item.code || ""))) || null;

/** 원칙 글의 계산 기호(MB·HJ 등)와 P번호를 지운다 */
export const plainText = (s) =>
  String(s || "")
    .replace(/\((?:MB|MB_R|HJ|MW|SP_23③|EV_PRE|SP_B9)[^)]*\)/g, "")
    .replace(/\b(?:MB_R|MB|HJ|MW_[A-Z]|SP_23③|SP_B9|EV_PRE)\b/g, "")
    .replace(/(^|[\s(])P\d+:?\s*/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

// ============================================================
// (v2.78.0) 과태료 지연기간 — 정리 목록 항목에 연결된 지연기간 구간형 과태료(scheme: delay)
//  · 구간·금액은 dateCalcData.json fines 그대로(코드에 금액을 적지 않음), 여기서는 표시 이름만
// ============================================================
const DELAY_NAME = {
  "F-HW-054": "소방안전관리자·보조자 선임신고 지연",
  "F-HW-057": "건설현장 소방안전관리자 선임신고 지연",
  "F-HW-062": "소방훈련·교육 결과 제출 지연",
  "F-HW-063": "화재예방안전진단 결과 제출 지연",
  "F-SB-037": "자체점검 결과 보고 지연",
  "F-SB-038": "이행계획 완료·이행완료 보고 지연",
  "F-SB-040": "관리업 등록사항 변경·지위승계 신고 지연",
  "F-KS-006": "하자 미보수(3일 경과)",
  "F-WH-100": "위험물 제조소등 지위승계 신고 지연",
  "F-WH-101": "위험물 제조소등 용도폐지 신고 지연",
  "F-WH-103": "위험물안전관리자 선임신고 지연",
  "F-WH-107": "위험물 정기점검 결과 제출 지연",
};

/** 정리 목록 항목에 연결된 지연기간 과태료 — [{ fine, items, name }] (목록 순서) */
export function delayFines(list, fines) {
  const F = new Map(fines.map((f) => [f.id, f]));
  const out = new Map();
  for (const i of list)
    for (const fid of i.fineIds || []) {
      const f = F.get(fid);
      if (!f || f.kind !== "과태료" || f.scheme !== "delay" || !f.tiers || !f.tiers.length) continue;
      if (!out.has(fid)) out.set(fid, { fine: f, items: [], name: DELAY_NAME[fid] || null });
      out.get(fid).items.push(i);
    }
  return [...out.values()].map((x) => ({ ...x, name: x.name || `${x.items.map((i) => i.dispName).join(" · ")} 지연` }));
}

// ============================================================
// (v2.82.0) 달력 중심 계산기 — 같은 업무는 하나로 묶고 기준일(또는 구분)을 고르게 함
//  · 항목 ID·쉬운 이름·기준일 칸 이름은 위 CURATED 그대로, 여기서는 묶음과 고르는 글자만 정함
//  · who: 같은 업무 안에서 대상(예: 소방안전관리자·보조자)을 먼저 고르는 경우
// ============================================================
export const TASKS = [
  {
    key: "fsm",
    topic: "소방안전관리자",
    name: "선임·재선임",
    ask: "기준일",
    who: ["소방안전관리자", "소방안전관리보조자"],
    next: "HW-071",
    cases: [
      { id: "HW-058", who: "소방안전관리자", label: "사용승인일", sub: "신축" },
      { id: "HW-059", who: "소방안전관리자", label: "사용승인일", sub: "증축·용도변경" },
      { id: "HW-060", who: "소방안전관리자", label: "권리 취득일", sub: "양수·경매 등" },
      { id: "HW-062", who: "소방안전관리자", label: "근무 종료일", sub: "해임·퇴직 → 재선임" },
      { id: "HW-061", who: "소방안전관리자", label: "권원 분리·조정일", sub: "관리 권원 분리" },
      { id: "HW-063", who: "소방안전관리자", label: "업무대행 종료일", sub: "대행계약 해지·종료" },
      { id: "HW-064", who: "소방안전관리자", label: "자격 정지·취소일", sub: "자격 정지·취소" },
      { id: "HW-062Y", who: "소방안전관리자", label: "사용개시일", sub: "선임 유예 후" },
      { id: "HW-073D", who: "소방안전관리자", label: "감독자 교육기한 만료일", sub: "감독자 교육 미이수" },
      { id: "HW-075R", who: "소방안전관리자", label: "해임일", sub: "건설현장 → 재선임", next: "HW-075" },
      { id: "HW-067", who: "소방안전관리보조자", label: "사용승인일", sub: "신축" },
      { id: "HW-069", who: "소방안전관리보조자", label: "근무 종료일", sub: "해임·퇴직 → 재선임" },
    ],
  },
  {
    key: "fsm-rep",
    topic: "소방안전관리자",
    name: "선임신고",
    ask: "구분",
    cases: [
      { id: "HW-071", label: "일반 대상물", sub: "관리자·보조자" },
      { id: "HW-075", label: "건설현장", sub: "건설현장 소방안전관리자" },
    ],
  },
  {
    key: "fsm-defer",
    topic: "소방안전관리자",
    name: "선임 연기",
    ask: "구분",
    next: "HW-071",
    cases: [
      { id: "HW-065D", label: "연기기한", sub: "시험일·수료일부터 3일(운영기준)" },
      { id: "HW-066", label: "선임기간 지정 통보", sub: "소방서장, 3일 이내" },
    ],
  },
  {
    key: "fsm-edu",
    topic: "소방안전관리자",
    name: "실무교육·감독자 교육",
    ask: "구분",
    cases: [
      { id: "HW-088", label: "소방안전관리자", sub: "실무교육(최초)" },
      { id: "HW-090M", label: "소방안전관리보조자", sub: "지정된 사람 3개월" },
      { id: "HW-073", label: "업무대행 감독자", sub: "감독자 교육" },
    ],
  },
  { key: "self-first", topic: "자체점검", name: "최초점검", ask: "기준일", cases: [{ id: "SB-030", label: "사용승인일", sub: "신축 등" }] },
  {
    key: "self-rep",
    topic: "자체점검",
    name: "점검 결과 보고",
    ask: "구분",
    cases: [
      { id: "SB-044", label: "관계인 → 소방서", sub: "결과 보고" },
      { id: "SB-043", label: "관리업자 → 관계인", sub: "결과보고서 제출" },
      { id: "SB-042", label: "관리업자", sub: "점검인력 배치상황 통보" },
    ],
  },
  {
    key: "self-after",
    topic: "자체점검",
    name: "보고 후 조치",
    ask: "구분",
    cases: [
      { id: "SB-046", label: "이행계획 완료", sub: "수리·정비" },
      { id: "SB-047", label: "이행계획 완료", sub: "철거·교체" },
      { id: "SB-048", label: "이행완료 보고" },
      { id: "SB-053", label: "점검기록표 게시" },
    ],
  },
  {
    key: "drill",
    topic: "소방훈련·안전진단",
    name: "결과 제출",
    ask: "구분",
    cases: [
      { id: "HW-096", label: "소방훈련·교육 결과" },
      { id: "HW-054", label: "화재예방안전진단 결과" },
    ],
  },
  {
    key: "wh-mgr",
    topic: "위험물 안전관리",
    name: "위험물안전관리자",
    ask: "기준일",
    cases: [
      { id: "WH-36", label: "근무 종료일", sub: "해임·퇴직 → 재선임", next: "WH-37" },
      { id: "WH-37", label: "선임일", sub: "선임신고" },
    ],
  },
  {
    key: "wh-site",
    topic: "위험물 안전관리",
    name: "제조소등",
    ask: "구분",
    cases: [
      { id: "WH-49", label: "정기점검 결과 제출" },
      { id: "WH-25", label: "지위승계 신고" },
      { id: "WH-27", label: "용도폐지 신고" },
    ],
  },
  {
    key: "ks-reg",
    topic: "공사업·관리업",
    name: "공사업 신고",
    title: "공사업 변경·휴폐업·지위승계 신고",
    ask: "구분",
    cases: [
      { id: "KS-07", label: "등록사항 변경" },
      { id: "KS-11", label: "휴업·폐업·재개업" },
      { id: "KS-13", label: "지위승계" },
    ],
  },
  {
    key: "ks-site",
    topic: "공사업·관리업",
    name: "공사·감리",
    ask: "구분",
    cases: [
      { id: "KS-29", label: "착공신고 중요사항 변경" },
      { id: "KS-42", label: "공사감리자 변경신고" },
      { id: "KS-46", label: "감리원 배치통보" },
      { id: "KS-37", label: "하자보수", sub: "또는 보수계획 통보" },
    ],
  },
  {
    key: "sb-reg",
    topic: "공사업·관리업",
    name: "관리업 신고",
    title: "관리업 변경·지위승계 신고",
    ask: "구분",
    cases: [
      { id: "SB-074", label: "등록사항 변경" },
      { id: "SB-076", label: "지위승계" },
    ],
  },
  { key: "dj-edu", topic: "다중이용업", name: "수시교육", ask: "기준일", cases: [{ id: "DJ-07", label: "위반 적발일" }] },
];

/** 업무 묶음에 항목을 붙인다 — { ...task, cases: [{ ...case, item }] } (데이터에 없는 ID는 건너뜀) */
export function taskList(list) {
  const by = new Map(list.map((i) => [i.id, i]));
  return TASKS.map((t) => ({ ...t, cases: t.cases.filter((c) => by.has(c.id)).map((c) => ({ ...c, item: by.get(c.id) })) })).filter((t) => t.cases.length);
}

/** 항목 ID → 그 항목이 든 업무와 순번 */
export function findCase(tasks, id) {
  for (const t of tasks) {
    const k = t.cases.findIndex((c) => c.id === id);
    if (k >= 0) return { task: t, index: k };
  }
  return null;
}

/** 기간 글자 — 「30일」 · 「근무일 15일」 · 「6개월」 */
export const spanText = (item) => `${item.code === "SP_23③" ? "근무일 " : ""}${item.amount}${UNIT_K2[item.unit] || ""}`;
const UNIT_K2 = { D: "일", W: "주", M: "개월", Q: "분기", Y: "년" };

/**
 * 한 줄 요약 — 결과를 한눈에(계산 과정은 상세에서)
 *  marks: dayMarks 결과(ext가 있으면 말일 연장)
 */
export function briefLine(item, baseLabel, marks) {
  const span = spanText(item);
  const ext = [...marks.values()].filter((v) => v.k === "ext").length;
  if (item.code === "SP_23③") return `${baseLabel} 다음 날부터 근무일만 산입 · ${span}째 만료`;
  const head = `${baseLabel} 다음 날부터 ${span}`;
  if (item.unit !== "D") return `${head} · 역(曆)에 따라 계산${ext ? ` · 말일 휴일로 ${ext}일 연장 만료` : ""}`;
  return ext ? `${head} · 말일 휴일로 ${ext}일 연장 만료` : `${head}째 만료`;
}

/** 과태료 금액 한 줄 — 구간형 제외(구간형은 이행일로 계산) */
export function fineAmountText(f) {
  if (f.scheme === "single" && f.amounts) return `${f.amounts.single}만원`;
  if (f.scheme === "count" && f.amounts) return `1차 ${f.amounts["1"]} · 2차 ${f.amounts["2"]} · 3차 이상 ${f.amounts["3"]}만원`;
  if (f.scheme === "items" && f.options) return f.options.map((o) => `${o.label} ${o.amount}만원`).join(" · ");
  if (f.scheme === "delay" && f.tiers) return f.tiers.map((t) => `${t.label} ${t.amount}`).join(" · ") + "만원";
  return null;
}

/** 과태료 위반 내용 — 짧은 글만(긴 별표 인용문은 조항으로 대신) */
export const fineLabel = (f) => {
  const v = String(f.violation || "").trim();
  if (v && v.length <= 40 && !v.startsWith('"')) return prettyRef(v.replace(/^§/, "법 §"), f.lawKey);
  return f.legalBasis ? prettyRef(`법 ${f.legalBasis}`, f.lawKey) : "과태료";
};

/**
 * 계산 방식 비교표 — METHODS의 개조식 원칙을 같은 물음(행)으로 맞춰 놓은 것
 *  [행 이름, 민법 방식, 근무일 계산, 행정기본법 방식, 민원 처리기간]
 */
export const METHOD_COLS = [
  { key: "MB", name: "민법 방식", tag: "대부분" },
  { key: "SP_23③", name: "근무일 계산", tag: "자체점검 보고" },
  { key: "HJ", name: "초일 산입", tag: "권익 제한 기간" },
  { key: "MW", name: "민원 처리기간", tag: "행정기관 처리" },
];
// 값: [글자, 상태] — 상태 y(세는 쪽)·n(빼는 쪽)·x(해당 없음·특수)
export const METHOD_ROWS = [
  ["첫날(초일)", [["불산입 — 다음 날이 1일째", "n"], ["불산입", "n"], ["산입 — 당일이 1일째", "y"], ["6일 이상 산입 · 5일 이하 근무시간", "x"]]],
  ["기간 중 토·일·공휴일", [["산입", "y"], ["불산입 — 근무일만", "n"], ["산입", "y"], ["불산입 — 근무일만", "n"]]],
  ["말일이 토요일·공휴일", [["다음 날 만료(연휴면 연휴 다음 날)", "y"], ["근무일만 산입하므로 해당 없음", "x"], ["그날 만료", "n"], ["일 단위는 해당 없음(근무일만 산입)", "x"]]],
  ["월·연 단위", [["역(曆)에 따라 — 기산일 해당일 전날 만료", "x"], ["해당 없음", "x"], ["역에 따라 · 초일 산입", "x"], ["주·월·연 단위는 초일 산입", "x"]]],
  ["적용", [["신고·선임·제출 기한 대부분", "x"], ["자체점검 결과 보고·결과보고서 제출만", "x"], ["영업정지·자격정지 등(국민에게 불리하면 민법 방식)", "x"], ["행정기관의 민원 처리기간", "x"]]],
  ["근거", [["행정기본법 제6조제1항 → 민법 제157조·제160조·제161조", "x"], ["소방시설법 시행규칙 제23조제3항", "x"], ["행정기본법 제6조제2항", "x"], ["민원 처리에 관한 법률 제19조", "x"]]],
];

/** 지연기간 산정 원칙 — [물음, 답] */
export const DELAY_RULES = [
  ["기산점", "만료일 다음 날(지연 1일째)"],
  ["토·일·공휴일", "모두 산입(역일)"],
  ["개월 구간", "만료일 다음 날 기산, 해당 개월 수 경과 여부로 판단"],
  ["구간 경계", "미만·이상·초과·이내는 과태료 별표 문언에 따름"],
  ["위험물", "별표9 자체 기준 — 기한 다음 날 기산 30일 이내·31일 이후"],
];

// ============================================================
// (v2.83.0) 같은 기간·같은 제재는 하나로 묶음 — 기준일 카드를 다시 고르지 않게
//  · 묶는 조건: 계산 방식·기간·단위가 같고 제재(과태료 행 또는 벌금 문구)도 같을 때
//  · 제재가 다르면(예: 정기점검 결과 제출 ↔ 지위승계 신고) 따로 둠 — 결과 아래 과태료가 달라지므로
// ============================================================
export function groupCases(cases, sanctionKey) {
  const groups = [];
  const at = new Map();
  for (const c of cases) {
    const i = c.item;
    const k = [i.code, i.amount, i.unit, sanctionKey(i), c.next || ""].join("|");
    if (!at.has(k)) {
      at.set(k, groups.length);
      groups.push({ key: k, cases: [] });
    }
    groups[at.get(k)].cases.push(c);
  }
  return groups.map((g) => ({ ...g, id: g.cases.map((c) => c.id).join("+"), item: g.cases[0].item, next: g.cases.map((c) => c.next).find(Boolean) || null }));
}

/** 묶음의 기준일 안내 — 「사용승인일(신축·증축·용도변경) · 권리 취득일(양수·경매 등) · 근무 종료일(해임·퇴직 → 재선임)」 */
export function hintText(cases) {
  const by = new Map();
  for (const c of cases) {
    if (!by.has(c.label)) by.set(c.label, []);
    if (c.sub) by.get(c.label).push(c.sub);
  }
  return [...by].map(([l, subs]) => (subs.length ? `${l}(${subs.join("·")})` : l)).join(" · ");
}

/** 묶음 이름 — 업무 전체가 한 묶음이면 업무 이름, 아니면 고른 구분 이름을 이음 */
export function groupTitle(task, group, who, groupsCount) {
  if (group.cases.length === 1) return group.item.dispName;
  if (groupsCount === 1 || group.cases.length >= 3) return task.title || `${who || task.topic} ${task.name}`;
  return group.cases.map(caseName).join(" · ");
}

/** 구분 이름 — 「이행계획 완료(수리·정비)」 */
export const caseName = (c) => (c.sub ? `${c.label}(${c.sub})` : c.label);
/** (v2.86.0) 기준일·구분 카드의 짧은 이름 — 한 건이면 그 이름, 여럿이면 이름 2개까지 + 「외 N」(전체 목록은 날짜 아래 안내에) */
export function optName(cases) {
  if (cases.length === 1) return cases[0].label;
  const full = cases.map(caseName).join(" · ");
  if (cases.length === 2 && full.length <= 30) return full; // 짧으면 구분 글자까지(예: 이행계획 완료(수리·정비) · 이행완료 보고)
  const names = [...new Set(cases.map((c) => c.label))];
  return names.length <= 2 ? names.join(" · ") : `${names.slice(0, 2).join(" · ")} 외 ${names.length - 2}`;
}

/** 묶음 기준일 안내 한 줄 — 기준일로 고르던 업무는 기준일 이름, 구분으로 고르던 업무는 「구분: 기준일」 */
export function groupHint(task, group) {
  const body = task.ask === "기준일" ? hintText(group.cases) : group.cases.map((c) => `${caseName(c)}: ${c.item.baseLabel}`).join(" · ");
  return `기준일 — ${body}`;
}

export const DELAY_TOPIC = "과태료 지연기간";

// ============================================================
// (v2.85.0) 주인 검토의견 반영 — 결과 아래 안내 문구·처분 기준일·제재 미기재 항목
//  · 문구 출처는 검토의견서(지침·질의회신·자료집) — v2.85.1에서 근거 원문과 대조, 계산 방식은 바꾸지 않음
// ============================================================
const EDU_RULE = "과태료(50만원, 차수 구분 없음)·행정처분(1차 경고, 2차 자격정지 3개월, 3차 6개월)은 이수기한이 속한 달의 말일까지 미이수한 경우에 함(소방청 지침)";
const SB46 = "소방청 질의답변은 초일 산입으로 안내한 사례가 있어(하루 앞당겨짐) 처분 전 확인 필요";
export const GUIDE = {
  "HW-088": [EDU_RULE],
  "HW-090M": [EDU_RULE, "3개월 대상: 안전관련 업무경력(2년 이상)으로 선임된 보조자(소방청 지침)"],
  "HW-060": ["선임 안내는 서면만 인정 — 구두·전화 안내는 불인정, 설명 후 관계자 서명을 받은 경우는 서면으로 봄"],
  "HW-062Y": ["사용개시일 = 유예기간 종료일 다음 날 또는 유예기간 중 사용개시일", "사용개시는 7일 이내 소방서에 통보(지침)"],
  "HW-073D": ["감독자 교육기한: 감독자로 선임된 날부터 3개월(화재예방법 제24조제3항)"],
  "HW-073": ["교육기한 경과 시 그날부터 30일 이내 소방안전관리자 선임명령(질의회신) — 「선임·재선임」의 감독자 교육기한 만료일로 산정"],
  "HW-075": ["건설현장 소방안전관리자는 착공신고일까지 선임(선임기간: 착공신고일~사용승인일)"],
  "HW-065D": ["연기 신청은 2급·3급만 가능", "연기 신청은 선임기한(30일) 이전에, 선임기한 안에 시험·강습교육이 없는 경우만", "연기기한 말일이 토·공휴일이어도 연장하지 않음(운영기준 예시)", "이어지는 선임신고 14일은 말일이 휴일이면 다음 날로 연장", "연기기한 3일은 운영기준 — 법령에는 정한 바 없음", "개정(안)의 5일은 미공포(참고)"],
  "HW-066": ["소방서장은 연기신청서를 받은 날부터 3일 이내 선임기간을 정해 통보(시행규칙 제14조제4항)", "산정 방식: 근무시간 기준(신청서 서식 처리기간 3일) — 검토의견은 민법 방식, 확인필요"],
  "HW-054": ["제출 의무자: 안전원 또는 진단기관(관계인 아님)"],
  "HW-096": ["공공기관 특급 소방안전관리대상물은 결과 제출 의무 없음(공공기관 규정 적용)"],
  "KS-29": ["변경일 = 행정기관이 설계변경을 승인한 날", "분할합병 지위승계는 등록수첩 발급일"],
  "SB-046": [SB46],
  "SB-047": [SB46],
};
/** 처분 기준일 = 법정 기한이 속한 달의 말일(실무교육 미이수자 처리지침) */
export const MONTH_END = new Set(["HW-088", "HW-090M"]);
/** 자료에 제재 조항이 없거나 미확정인 항목(정리 목록의 「과태료·벌금 대상만」 예외) */
export const NO_SANCTION = new Set(["HW-062Y", "HW-073D", "HW-075R", "HW-065D", "HW-066", "HW-073", "SB-042"]);
/** 우편 제출 도달주의 안내 대상 — 관계인 등이 소방서 등에 내는 신고·제출·보고 */
const ARRIVAL_RE = /신고|결과 제출|결과 보고|이행완료 보고/;
export const ARRIVAL = "우편 제출은 도달주의 — 기한 안에 소방서 등 접수기관에 도달해야 함";
export const needsArrival = (item) => ARRIVAL_RE.test(item.dispName || item.name || "") && item.id !== "SB-043";

/** 묶음의 안내 문구 — 같은 문구는 한 번, 묶음 안 일부 구분에만 해당하면 앞에 구분 이름 */
export function guideLines(cases) {
  const out = [];
  const seen = new Set();
  const multi = cases.length > 1;
  for (const c of cases)
    for (const g of GUIDE[c.id] || []) {
      if (seen.has(g)) continue;
      seen.add(g);
      const all = cases.every((x) => (GUIDE[x.id] || []).includes(g));
      out.push(multi && !all ? `${caseName(c)}: ${g}` : g);
    }
  if (cases.some((c) => needsArrival(c.item))) out.push(ARRIVAL);
  return out;
}

/** 달의 말일 — 「2027-06-15」 → 「2027-06-30」 */
export function monthEnd(ds) {
  const [y, m] = ds.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ds.slice(0, 8)}${String(last).padStart(2, "0")}`;
}
