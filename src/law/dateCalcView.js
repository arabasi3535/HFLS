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
