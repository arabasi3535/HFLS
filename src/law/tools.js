// ============================================================
// 보조 계산기 — 무창층 판정 · 수용인원 산정 (순수 계산 함수, 테스트 대상)
// ============================================================

const n = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const r2 = (x) => Math.round(x * 100) / 100;

/** 무창층 개구부 인정 최소 치수(m) — 지름 50cm 원이 내접하려면 가로·세로 모두 0.5m 이상 */
export const MIN_SIDE = 0.5;

/**
 * 개구부 한 줄 계산
 *  row: { w, h, cnt, excluded }  (m, m, 개)
 *  → { area, counted, reason }
 */
export function openingRow(row) {
  const w = n(row.w);
  const h = n(row.h);
  const cnt = n(row.cnt) ?? (w !== null && h !== null ? 1 : null);
  if (w === null || h === null || cnt === null) return { area: 0, raw: 0, counted: false, reason: "미입력", empty: w === null && h === null };
  if (w < 0 || h < 0 || cnt < 0) return { area: 0, raw: 0, counted: false, reason: "음수 입력 — 0 이상으로 입력" };
  const raw = w * h * cnt; // 판정은 반올림 전 값으로(표시만 소수 둘째 자리)
  const area = r2(raw);
  if (row.excluded) return { area, raw, counted: false, reason: "요건 미충족(직접 제외)" };
  if (w < MIN_SIDE || h < MIN_SIDE) return { area, raw, counted: false, reason: "지름 50cm 원 내접 불가(가로·세로 0.5m 미만)" };
  return { area, raw, counted: true, reason: "" };
}

/**
 * 층별 무창층 판정 (소방시설법 시행령 제2조제1호)
 *  floor: { level, area, doors: [row], windows: [row] }  — 문은 1층만 입력
 *  무창층 = 요건을 갖춘 개구부 면적 합계 ≤ 바닥면적 × 1/30
 */
/** 개구부 면적 직접 입력 — 「면적*개수」(예: 2.4*3, 2.4×3) 허용. 숫자가 아니면 null (v2.54.0) */
export function areaVal(v) {
  const t = String(v == null ? "" : v).replace(/\s+/g, "").replace(/[×xX]/g, "*");
  if (!t) return null;
  const parts = t.split("*");
  if (parts.length > 2 || parts.some((p) => !/^(\d+\.?\d*|\.\d+)$/.test(p))) return null; // 「10.」처럼 입력 중인 값도 숫자로
  return parts.reduce((a, p) => a * parseFloat(p), 1);
}

export function windowlessFloor(floor) {
  const area = n(floor.area);
  // 지하층은 무창층 판정 대상이 아님(시행령 제2조제1호 "지상층 중") — 지하층으로 분류
  if (floor.level < 0) return { area, doors: [], windows: [], direct: 0, sum: 0, limit: null, ratio: null, status: "지하층" };
  const doors = (floor.level === 1 ? floor.doors || [] : []).map((r) => ({ ...r, ...openingRow(r) }));
  const windows = (floor.windows || []).map((r) => ({ ...r, ...openingRow(r) }));
  // 면적 직접 입력(세움터 등에서 확인한 유효 개구부 면적, ㎡) — 0·빈칸·음수는 무시
  const directRaw = (floor.areas || []).map(areaVal).filter((v) => v !== null && v > 0).reduce((s, v) => s + v, 0);
  const direct = r2(directRaw);
  const sumRaw = [...doors, ...windows].filter((r) => r.counted).reduce((s, r) => s + r.raw, 0) + directRaw;
  const sum = r2(sumRaw);
  if (area === null || area <= 0) return { area, doors, windows, direct, sum, limit: null, ratio: null, status: "입력 필요" };
  const limit = area / 30;
  const windowless = sumRaw <= limit + 1e-9;
  // 개구부를 하나도 입력하지 않은 층(치수·면적 모두 비어 있음) — 입력 화면 반영에서 제외
  const noInput = direct === 0 && [...doors, ...windows].every((r) => r.empty);
  return {
    area,
    doors,
    windows,
    direct,
    sum,
    limit: r2(limit),
    ratio: sumRaw / area,
    status: windowless ? "무창층" : "유창층",
    noInput,
    need: windowless ? r2(Math.max(0, limit - sumRaw)) : 0, // 유창층이 되려면 이 값을 '초과'하는 개구부가 더 필요
  };
}

// ============================================================
// 수용인원 산정 — 소방시설법 시행령 제17조, [별표7]
// ============================================================
export const OCC_TYPES = [
  { id: "bed", no: "제1호가목", label: "숙박시설 — 침대가 있는 숙박시설", ex: "호텔·모텔 등 침대 객실" },
  { id: "nobed", no: "제1호나목", label: "숙박시설 — 침대가 없는 숙박시설", ex: "온돌 객실 등", div: 3 },
  { id: "class", no: "제2호가목", label: "강의실·교무실·상담실·실습실·휴게실 용도", ex: "학원·학교 강의실 등", div: 1.9 },
  { id: "hall", no: "제2호나목", label: "강당, 문화 및 집회시설, 운동시설, 종교시설", ex: "공연장·체육관·예배당 등", div: 4.6 },
  { id: "etc", no: "제2호다목", label: "그 밖의 특정소방대상물", ex: "근린생활·판매·업무시설 등", div: 3 },
];

/**
 * 수용인원 산정
 *  i: { type, area, excl, staff, beds1, beds2, seatArea, fixedSeats, benchWidth }
 *  비고1: 복도(준불연재료 이상으로 바닥에서 천장까지 벽으로 구획한 것)·계단·화장실 바닥면적 제외
 *  비고2: 계산 결과 소수점 이하 반올림
 */
export function occupancy(i) {
  const t = OCC_TYPES.find((x) => x.id === i.type);
  if (!t) return { ok: false, msg: "산정 구분을 선택하십시오." };
  const area = n(i.area) ?? 0;
  const excl = n(i.excl) ?? 0;
  const staff = n(i.staff) ?? 0;
  const steps = [];
  const negs = ["area", "excl", "staff", "beds1", "beds2", "nobedArea", "seatArea", "fixedSeats", "benchWidth"].filter((k) => (n(i[k]) ?? 0) < 0);
  if (negs.length) return { ok: false, msg: "음수는 입력할 수 없습니다 — 0 이상으로 입력하십시오." };
  if (excl > area) return { ok: false, msg: "제외 면적이 총 바닥면적보다 큽니다." };

  if (t.id === "bed") {
    const b1 = n(i.beds1) ?? 0;
    const b2 = n(i.beds2) ?? 0;
    // 침대 객실과 온돌(침대 없는) 객실이 함께 있으면 온돌 객실 바닥면적 ÷ 3㎡를 더함(제1호가목·나목 병용)
    const ondol = n(i.nobedArea) ?? 0;
    const raw = staff + b1 + b2 * 2 + ondol / 3;
    steps.push(`종사자 ${staff}명 + 1인용 침대 ${b1}개 + 2인용 침대 ${b2}개 × 2${ondol ? ` + 온돌 객실 ${ondol}㎡ ÷ 3㎡(${r2(ondol / 3)})` : ""} = ${r2(raw)}`);
    return { ok: true, t, raw, result: Math.round(raw), steps };
  }
  const net = area - excl;
  if (t.id === "nobed") {
    const raw = staff + net / 3;
    steps.push(`산정 바닥면적 = ${area} − ${excl} = ${r2(net)}㎡`);
    steps.push(`종사자 ${staff}명 + ${r2(net)}㎡ ÷ 3㎡ = ${r2(raw)}`);
    return { ok: true, t, raw, net, result: Math.round(raw), steps };
  }
  if (t.id === "hall") {
    const seatArea = n(i.seatArea) ?? 0;
    const fixed = n(i.fixedSeats) ?? 0;
    const bench = n(i.benchWidth) ?? 0;
    if (seatArea > net) return { ok: false, msg: "관람석(의자 설치) 부분 면적이 산정 바닥면적보다 큽니다." };
    const floorPart = (net - seatArea) / 4.6;
    const benchPart = bench / 0.45;
    const raw = floorPart + fixed + benchPart;
    steps.push(`산정 바닥면적 = ${area} − ${excl}${seatArea ? ` − 관람석 ${seatArea}` : ""} = ${r2(net - seatArea)}㎡`);
    steps.push(`${r2(net - seatArea)}㎡ ÷ 4.6㎡ = ${r2(floorPart)}`);
    if (fixed) steps.push(`고정식 의자 ${fixed}석`);
    if (bench) steps.push(`긴 의자 정면너비 ${bench}m ÷ 0.45m = ${r2(benchPart)}`);
    if (fixed || bench) steps.push(`합계 = ${r2(raw)}`);
    return { ok: true, t, raw, net, result: Math.round(raw), steps };
  }
  const raw = net / t.div;
  steps.push(`산정 바닥면적 = ${area} − ${excl} = ${r2(net)}㎡`);
  steps.push(`${r2(net)}㎡ ÷ ${t.div}㎡ = ${r2(raw)}`);
  return { ok: true, t, raw, net, result: Math.round(raw), steps };
}
