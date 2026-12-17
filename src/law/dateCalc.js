// (v2.76.0) 민원 날짜계산기 엔진 — 근거자료 engine/dateCalcEngine.mjs(2026.12.15. 13:29 판)를 그대로 옮김(계산 로직·문구 변경 없음)
// HFLS 날짜계산기 — 참조 계산 엔진(의존성 없음, ES 모듈)
// 근거: dateCalcData.json(codes·principles), holidaysKR.json
// 날짜는 'YYYY-MM-DD' 문자열로 주고받고, 안에서는 UTC 자정 Date로만 계산(시간대 오차 방지)

const DAY = 86400000;
const WD = ["일", "월", "화", "수", "목", "금", "토"];
export const toD = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const fmt = (d) => d.toISOString().slice(0, 10);
export const fmtK = (d) => `${fmt(d)}(${WD[d.getUTCDay()]})`;
export const addDays = (d, n) => new Date(d.getTime() + n * DAY);
export const diffDays = (a, b) => Math.round((b.getTime() - a.getTime()) / DAY); // b − a
const lastDom = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** 공휴일 달력 — holidaysKR.json을 받음 */
export function makeCalendar(hol) {
  const map = new Map();
  for (const h of hol.days) map.set(h.date, h);
  const years = new Set(hol.coveredYears);
  return {
    holiday: (d) => map.get(fmt(d)) || null,
    covered: (d) => years.has(d.getUTCFullYear()),
    isOff(d) {
      const w = d.getUTCDay();
      return w === 0 || w === 6 || map.has(fmt(d));
    },
    offName(d) {
      const h = map.get(fmt(d));
      if (h) return h.name;
      const w = d.getUTCDay();
      return w === 6 ? "토요일" : w === 0 ? "일요일" : null;
    },
  };
}

/** 민법 §160 — start(기산일)부터 n 단위 기간의 마지막 날 */
export function civilEnd(start, n, unit) {
  if (unit === "D") return addDays(start, n - 1);
  if (unit === "W") return addDays(start, 7 * n - 1);
  const months = unit === "M" ? n : unit === "Q" ? 3 * n : unit === "Y" ? 12 * n : null;
  if (months === null) throw new Error(`단위 ${unit}는 역일 계산 대상이 아님`);
  const y0 = start.getUTCFullYear();
  const m0 = start.getUTCMonth() + months;
  const y = y0 + Math.floor(m0 / 12);
  const m = ((m0 % 12) + 12) % 12;
  const dom = start.getUTCDate();
  if (dom > lastDom(y, m)) return new Date(Date.UTC(y, m, lastDom(y, m))); // §160③ 해당일 없음 → 그 월 말일
  return addDays(new Date(Date.UTC(y, m, dom)), -1); // §160② 기산일에 해당한 날의 전일
}
/** n 단위 전(역산, 같은 날짜 기준, 말일 보정) */
export function civilBack(base, n, unit) {
  if (unit === "D") return addDays(base, -n);
  if (unit === "W") return addDays(base, -7 * n);
  const months = unit === "M" ? n : unit === "Q" ? 3 * n : 12 * n;
  const t = base.getUTCMonth() - months;
  const y = base.getUTCFullYear() + Math.floor(t / 12);
  const m = ((t % 12) + 12) % 12;
  return new Date(Date.UTC(y, m, Math.min(base.getUTCDate(), lastDom(y, m))));
}

function rollForward(d, cal, steps) {
  let x = d;
  while (cal.isOff(x)) {
    steps.push(`${fmtK(x)}은 ${cal.offName(x)} → 다음 날`);
    x = addDays(x, 1);
  }
  return x;
}
function prevWorkday(d, cal) {
  let x = d;
  while (cal.isOff(x)) x = addDays(x, -1);
  return x;
}
function coverWarn(dates, cal, w) {
  for (const d of dates)
    if (d && !cal.covered(d)) {
      w.push(`${d.getUTCFullYear()}년 공휴일 자료가 없어 토·일만 반영했습니다 — 공휴일 자료 갱신 필요`);
      return;
    }
}

const WORK = [
  [9, 12],
  [13, 18],
]; // 근무시간(국가공무원 복무규정 §9 — 점심 12~13시 제외는 확인필요)

/** 근무시간 h시간 뒤 시각(민원처리법 §19①) */
function addWorkHours(date, hhmm, hours, cal, steps) {
  let d = date;
  let [H, Mi] = hhmm.split(":").map(Number);
  let t = H + Mi / 60;
  let left = hours;
  for (let guard = 0; guard < 400; guard++) {
    if (cal.isOff(d)) {
      d = addDays(d, 1);
      t = 0;
      continue;
    }
    let used = 0;
    for (const [a, b] of WORK) {
      const s = Math.max(a, t);
      if (s >= b) continue;
      const can = b - s;
      if (left <= can + 1e-9) {
        const end = s + left;
        used += left;
        steps.push(`${fmtK(d)} ${used}시간 → 누계 ${hours}시간`);
        const hh = Math.floor(end + 1e-9);
        const mm = Math.round((end - hh) * 60);
        return { date: d, time: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` };
      }
      left -= can;
      used += can;
      t = b;
    }
    if (used) steps.push(`${fmtK(d)} ${Math.round(used * 100) / 100}시간`);
    d = addDays(d, 1);
    t = 0;
  }
  throw new Error("근무시간 계산 범위 초과");
}

/**
 * 계산법 코드별 만료일
 * input: { base:'YYYY-MM-DD', time?:'HH:MM', amount?, unit? ('D'|'W'|'M'|'Q'|'Y'), direction? }
 * input.mbrMode: MB_R의 'dual'(기본, P11 ① 국민 신청·신고: 두 날짜) | 'notice'(P11 ② 행정청 통지·공고: 기준일−(N+1) 단일) | 'single'(유효기간 등)
 * 반환: { ok, code, deadline(법정·불이익 판단 기한), time?, recommend?(안내 기한), guidance?(안내 기한이 휴일이면 직전 근무일), steps[], warnings[] }
 */
export function calcByCode(code, input, cal, hint) {
  const steps = [];
  const warnings = [];
  const base = toD(input.base);
  const n = input.amount;
  const u = input.unit || "D";
  let deadline = null;
  let time = null;
  let guidance = null;
  let recommend = null;
  switch (code) {
    case "MB":
    case "ORD": {
      const start = addDays(base, 1);
      steps.push(`초일 불산입: ${fmtK(start)}이 1일째(민법 §157)`);
      const end = civilEnd(start, n, u);
      steps.push(`${n}${UNIT_K[u]}째 ${fmtK(end)}(민법 §160)`);
      if (input.noHolidayExt) {
        // (v2.85.2) 운영기준이 휴일 연장 없이 기한을 정한 항목(선임 연기기한) — 말일이 토·공휴일이어도 그날 만료
        deadline = end;
        if (cal.isOff(end)) steps.push(`${fmtK(end)}은 ${cal.offName(end)} — 운영기준에 따라 연장하지 않고 그날 만료`);
        break;
      }
      deadline = rollForward(end, cal, steps);
      if (+deadline !== +end) steps.push(`말일 토·공휴일 → ${fmtK(deadline)} 만료(민법 §161)`);
      break;
    }
    case "MW_C": {
      const end = civilEnd(base, n, u);
      steps.push(`초일 산입(민원처리법 §19③): ${fmtK(base)}이 1일째, 만료 ${fmtK(end)}`);
      deadline = rollForward(end, cal, steps);
      break;
    }
    case "HJ": {
      const end = civilEnd(base, n, u);
      steps.push(`초일 산입(행정기본법 §6②1): ${fmtK(base)}이 1일째`);
      steps.push(`마지막 날 ${fmtK(end)} — 토·공휴일이어도 그날 만료(§6②2)`);
      deadline = end;
      break;
    }
    case "MB_R": {
      deadline = civilBack(base, n, u);
      const mode = input.mbrMode || "dual";
      if (mode === "notice") {
        // P11 ②: 행정청·위탁기관의 통지·공고 의무 — 단일 기한 기준일−(N+1)일, 그날까지 도달(행정절차법 §15①)
        const n0 = deadline;
        deadline = addDays(n0, -1);
        steps.push(`기준일 ${fmtK(base)} 불산입, 전날을 1일째로 역산하여 ${n}${UNIT_K[u]}째 ${fmtK(n0)} 오전 0시에 기간 만료 → 통지·공고 기한 ${fmtK(deadline)}(그날까지 도달, 행정절차법 §15①)`);
        if (cal.isOff(deadline)) {
          guidance = prevWorkday(deadline, cal);
          steps.push(`${fmtK(deadline)}은 ${cal.offName(deadline)} → 앞당겨 ${fmtK(guidance)}까지 도달하게 안내(해석)`);
        }
      } else if (mode === "dual") {
        // P11(2026.12.15. 통일): 기준일 전날이 1일째, N일째 날 오전 0시에 기간 끝
        recommend = addDays(deadline, -1);
        steps.push(`기준일 ${fmtK(base)} 불산입, 전날을 1일째로 역산하여 ${n}${UNIT_K[u]}째 ${fmtK(deadline)} 오전 0시에 기간 만료(민법 §157 역산, 토·공휴일 포함 — 법제처 21-0074)`);
        steps.push(`안내(권장) 기한 ${fmtK(recommend)} · 불이익(과태료·불승인) 판단 기한 ${fmtK(deadline)}(국민에게 유리한 쪽, 확인필요)`);
        warnings.push("안내 기한과 불이익 판단 기한이 하루 다름 — 날짜를 정한 해석례 없음(P11 확인필요)");
        if (cal.isOff(recommend)) {
          guidance = prevWorkday(recommend, cal);
          steps.push(`안내 기한 ${fmtK(recommend)}은 ${cal.offName(recommend)} → 직전 근무일 ${fmtK(guidance)}까지 내도록 안내(해석)`);
        }
      } else {
        steps.push(`기준일 ${fmtK(base)} 불산입, 전날부터 역산 ${n}${UNIT_K[u]} → ${fmtK(deadline)}(토·공휴일 포함, 법제처 21-0074)`);
        if (cal.isOff(deadline)) {
          guidance = prevWorkday(deadline, cal);
          steps.push(`${fmtK(deadline)}은 ${cal.offName(deadline)} — 앞당기는 규정 없음 → 직전 근무일 ${fmtK(guidance)}까지 내도록 안내(해석)`);
        }
      }
      break;
    }
    case "MW_D": {
      let d = base;
      if (cal.isOff(d)) {
        warnings.push(`접수일 ${fmtK(d)}이 근무일이 아님 — 다음 근무일부터 기산`);
        while (cal.isOff(d)) d = addDays(d, 1);
      }
      let k = 0;
      for (;;) {
        if (!cal.isOff(d)) {
          k += 1;
          if (k === n) break;
        }
        d = addDays(d, 1);
      }
      steps.push(`초일 산입, 토·공휴일 제외 근무일 ${n}일째(민원처리법 §19②)`);
      deadline = d;
      break;
    }
    case "MW_H":
    case "MW_I": {
      const hours = code === "MW_I" ? 3 : n * 8;
      if (code === "MW_I") warnings.push("즉시 처리 = 3근무시간 이내(민원처리법 시행령) — 확인필요");
      steps.push(`${code === "MW_I" ? "즉시" : `${n}일`} = ${hours}근무시간, 접수 시각부터(민원처리법 §19①)`);
      const r = addWorkHours(base, input.time || "09:00", hours, cal, steps);
      deadline = r.date;
      time = r.time;
      warnings.push("근무시간 09~18시·점심 12~13시 제외 기준(국가공무원 복무규정 §9) — 확인필요");
      break;
    }
    case "SP_23③": {
      let d = base;
      let k = 0;
      while (k < n) {
        d = addDays(d, 1);
        if (!cal.isOff(d)) k += 1;
      }
      steps.push(`점검 종료일(초일) 불산입, 토·공휴일 불산입(소방시설법 시행규칙 §23③) — 근무일 ${n}일째`);
      deadline = d;
      break;
    }
    case "SP_B9": {
      if ((input.direction || "before") === "before") {
        deadline = civilBack(base, n, u);
        steps.push(`별표9 문언: 예정일 ${fmtK(base)}의 ${n}일 전날 → ${fmtK(deadline)}(신고·승인기한)`);
        if (hint && hint.recommendExtraDaysBefore) {
          recommend = addDays(deadline, -hint.recommendExtraDaysBefore);
          steps.push(`안내(권장) 기한 ${fmtK(recommend)} · 과태료 판단 기한 ${fmtK(deadline)} — ${hint.note}`);
          if (cal.isOff(recommend)) {
            guidance = prevWorkday(recommend, cal);
            steps.push(`안내 기한 ${fmtK(recommend)}은 ${cal.offName(recommend)} → 직전 근무일 ${fmtK(guidance)}까지 내도록 안내(해석)`);
          }
        }
      } else {
        const start = addDays(base, 1);
        deadline = civilEnd(start, n, u);
        steps.push(`별표9 문언: ${fmtK(start)}을 기산일로 ${n}일이 되는 날 ${fmtK(deadline)}`);
      }
      if (cal.isOff(deadline)) warnings.push(`기한일 ${fmtK(deadline)}이 ${cal.offName(deadline)} — 별표9 기한에 민법 §161 연장 적용 여부 확인필요`);
      break;
    }
    case "SP_DS": {
      deadline = addDays(base, 1);
      steps.push(`처리기간 만료일(${fmtK(base)}) 안에 통지가 없으면 다음 날 ${fmtK(deadline)}에 수리 간주`);
      break;
    }
    case "EV_PRE": {
      deadline = addDays(base, -1);
      steps.push(`사건일 ${fmtK(base)} 전까지 — 안내 기한은 전날 ${fmtK(deadline)}(휴일 연장 없음, P13 확인필요)`);
      warnings.push("사건 기준 사전 기한(EV_PRE): 휴일 연장 없음은 해석 — 확인필요");
      break;
    }
    case "CYC": {
      deadline = addDays(civilEnd(base, n, u), 1);
      steps.push(`주기 ${n}${UNIT_K[u]}: 다음 주기 기준일(참고) ${fmtK(deadline)}`);
      warnings.push("주기 규정은 조문마다 산정 방법이 다름 — 참고용 날짜, 근거 조문 확인");
      break;
    }
    default:
      return { ok: false, code, reason: `계산법 ${code}는 날짜를 산출하지 않음(조문 안내만)`, steps, warnings };
  }
  coverWarn([base, deadline], cal, warnings);
  return {
    ok: true,
    code,
    deadline: fmt(deadline),
    deadlineK: fmtK(deadline),
    time,
    guidance: guidance && fmt(guidance),
    recommend: recommend && fmt(recommend),
    steps,
    warnings,
  };
}
export const UNIT_K = { D: "일", W: "주", M: "개월", Q: "분기", Y: "년", H: "시간" };

/** 항목 단위 계산 — item(dateCalcData.items 한 건)의 코드·기간을 기본값으로 */
export function calcItem(item, input, cal) {
  const opt = item.options && input.optionIndex != null ? item.options[input.optionIndex] : null;
  const code = (opt && opt.code) || item.code;
  let amount = input.amount ?? (opt ? opt.amount : item.amount);
  const unit = input.unit ?? (opt ? opt.unit : item.unit);
  if (opt && opt.addInput === "actualInspectDays" && input.amount == null) {
    const extra = input.actualInspectDays;
    if (!Number.isInteger(extra) || extra < 0)
      return { ok: false, code, reason: "실제검사기간(일) 입력 필요", steps: [], warnings: [] };
    amount = extra + opt.amount;
  }
  const r = calcByCode(code, { ...input, amount, unit, direction: item.b9Direction, mbrMode: item.mbrMode, noHolidayExt: item.noHolidayExt }, cal, item.hint);
  if (opt && opt.addInput === "actualInspectDays" && r.steps) r.steps.unshift(`${opt.label}: 실제검사기간 ${input.actualInspectDays}일 + ${opt.amount}일 = ${amount}일`);
  if (item.status === "확인필요" && r.warnings) r.warnings.unshift("이 항목은 판정상태 「확인필요」 — 산정 결과를 확정 기한으로 사용 금지");
  return r;
}
/** 지연 n개월 도달 여부 — 지연기간은 기한 다음 날부터 역일로 셈(P14) */
export function monthsReached(deadline, actual, n) {
  const end = civilEnd(addDays(deadline, 1), n, "M");
  return actual >= end;
}
/**
 * 과태료 — fine(dateCalcData.fines 한 건)
 * input: { deadline, actual } (delay·B9) | { start, actual } (elapsedFromStart) | { N } (formula) | { count: 1|2|3 } | { outcome: label } | { optionIndex }
 */
export function calcFine(fine, input) {
  const w = [];
  if (fine.status === "확인필요") w.push(fine.statusNote || "과태료 산정 방법 확인필요");
  if (input.outcome) {
    const o = (fine.outcomes || []).find((x) => x.label === input.outcome);
    if (o) return { ok: true, amount: o.amount, label: o.label, warnings: w };
  }
  switch (fine.scheme) {
    case "single":
      return { ok: true, amount: fine.amounts.single, label: "단일 금액", warnings: w };
    case "count": {
      const c = Math.min(3, Math.max(1, input.count || 1));
      return { ok: true, amount: fine.amounts[String(c)], label: `${c}차${c === 3 ? " 이상" : ""} 위반`, warnings: w };
    }
    case "items": {
      const o = fine.options[input.optionIndex || 0];
      return { ok: true, amount: o.amount, label: o.label, warnings: w };
    }
    case "formula": {
      const N = input.N;
      const a = N <= 10 ? 100 : N <= 30 ? 100 + (N - 10) : N <= 60 ? 120 + 2 * (N - 30) : Math.min(300, 180 + 3 * (N - 60));
      return { ok: true, amount: a, label: `미가입 ${N}일`, warnings: w };
    }
    case "delay": {
      const from = toD(fine.measure === "elapsedFromStart" ? input.start : input.deadline);
      const act = toD(input.actual);
      const days = diffDays(from, act);
      if (days <= 0) return { ok: true, amount: 0, label: "기한 내 이행(지연 없음)", delayDays: days, warnings: w };
      for (const t of fine.tiers) {
        const okMin = (!t.gte || (t.gte.unit === "D" ? days >= t.gte.n : monthsReached(from, act, t.gte.n))) && (!t.gt || days > t.gt.n);
        const okMax = (!t.lt || (t.lt.unit === "D" ? days < t.lt.n : !monthsReached(from, act, t.lt.n))) && (!t.lte || days <= t.lte.n);
        if (okMin && okMax) return { ok: true, amount: t.amount, label: t.label, delayDays: days, warnings: w };
      }
      return { ok: true, amount: 0, label: "구간 해당 없음", delayDays: days, warnings: w };
    }
    default:
      return { ok: false, reason: "구조화된 금액 없음 — 원문(raw)을 그대로 표시", warnings: w };
  }
}
