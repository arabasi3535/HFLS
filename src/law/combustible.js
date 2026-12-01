// 보조 계산기 — 특수가연물 배수 판정(v2.54.0)
//  · 품명·수량: 화재의 예방 및 안전관리에 관한 법률 시행령 별표2(제19조제1항)
//  · 저장·취급 기준(쌓는 높이·면적·간격, 표지): 같은 영 별표3(제19조제2항)
//  · 배수에 따른 소방시설·동의대상: 소방시설법 시행령 별표4·제7조제1항제9호 — 공장·창고시설만
//  · 별표2는 품명별 수량 기준이고 위험물(지정수량 배수 합)과 달리 합산 규정이 없음 → 품명별 최대 배수로 판정, 합계는 참고
export const CB_ITEMS = [
  { id: "cotton", name: "면화류", q: 200, u: "kg" },
  { id: "bark", name: "나무껍질 및 대팻밥", q: 400, u: "kg" },
  { id: "rag", name: "넝마 및 종이부스러기", q: 1000, u: "kg" },
  { id: "yarn", name: "사류(絲類)", q: 1000, u: "kg" },
  { id: "straw", name: "볏짚류", q: 1000, u: "kg" },
  { id: "solid", name: "가연성 고체류", q: 3000, u: "kg" },
  { id: "coal", name: "석탄·목탄류", q: 10000, u: "kg" },
  { id: "liquid", name: "가연성 액체류", q: 2, u: "m3" },
  { id: "wood", name: "목재가공품 및 나무부스러기", q: 10, u: "m3" },
  { id: "foam", name: "고무류·플라스틱류 — 발포시킨 것", q: 20, u: "m3" },
  { id: "rubber", name: "고무류·플라스틱류 — 그 밖의 것", q: 3000, u: "kg" },
];
export const CB_UNITS = { kg: [["kg", "kg", 1], ["t", "톤", 1000]], m3: [["m3", "㎥", 1], ["L", "L", 0.001]] };
export const cbItem = (id) => CB_ITEMS.find((x) => x.id === id) || null;
const num = (v) => {
  if (v === "" || v == null) return null;
  const x = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(x) ? x : null;
};
const r2 = (x) => Math.round(x * 100) / 100;
const fmt = (x) => r2(x).toLocaleString("ko-KR");
export const cbFmt = fmt;

/** (v2.55.0) 세부 계산 — ㎥: 줄마다 바닥면적(㎡) × 높이(m) × 개수, kg: 줄마다 질량(kg) × 개수, 줄끼리 더함 */
export function cbDetail(lines, u) {
  const ls = (lines || []).filter((l) => l && Object.values(l).some((v) => String(v ?? "").trim() !== ""));
  if (!ls.length) return { ok: false, msg: "세부 계산 입력" };
  let total = 0;
  const parts = [];
  for (const l of ls) {
    const n = l.n === "" || l.n == null ? 1 : num(l.n);
    const vals = u === "m3" ? [num(l.a), num(l.h), n] : [num(l.w), n];
    if (vals.some((v) => v === null)) return { ok: false, msg: "세부 계산 — 빈 칸 또는 숫자가 아닌 값" };
    if (vals.some((v) => v < 0)) return { ok: false, msg: "세부 계산 — 음수는 입력할 수 없음" };
    const v = vals.reduce((a, b) => a * b, 1);
    total += v;
    parts.push(u === "m3" ? `${fmt(vals[0])}㎡×${fmt(vals[1])}m×${fmt(vals[2])}` : `${fmt(vals[0])}kg×${fmt(vals[1])}`);
  }
  return { ok: true, total, text: `${parts.join(" + ")} = ${fmt(total)}${u === "m3" ? "㎥" : "kg"}` };
}

/** 한 줄: 품명·수량·단위 → 기준 단위 환산량·배수 */
export function cbRow(row) {
  const it = cbItem(row.item);
  if (!it) return { ok: false, msg: "품명 선택" };
  if (row.detail && row.detail.on) {
    const d = cbDetail(row.detail.lines, it.u);
    if (!d.ok) return { ok: false, it, msg: d.msg };
    const times = d.total / it.q;
    const ul = CB_UNITS[it.u][0][1];
    return { ok: true, it, base: d.total, times, unitLabel: ul, detail: d.text, text: `[세부] ${d.text} ÷ ${fmt(it.q)}${ul} = ${fmt(times)}배` };
  }
  const a = num(row.amount);
  if (a === null) return { ok: false, it, msg: "수량 입력" };
  if (a < 0) return { ok: false, it, msg: "음수는 입력할 수 없음" };
  const units = CB_UNITS[it.u];
  const u = units.find((x) => x[0] === row.unit) || units[0];
  const base = a * u[2];
  const times = base / it.q;
  return { ok: true, it, base, times, unitLabel: units[0][1], text: `${fmt(a)}${u[1]}${u[2] !== 1 ? ` (= ${fmt(base)}${units[0][1]})` : ""} ÷ ${fmt(it.q)}${units[0][1]} = ${fmt(times)}배` };
}

// 배수 기준(공장·창고시설) — 소방시설법 시행령(2026.10.2. 시행 판) 별표4·제7조
export const CB_RULES = [
  { at: 500, t: "자동화재탐지설비 — 모든 층", src: "소방시설법 시행령 별표4 제2호다목13)", note: "연면적 1천㎡ 이상(다목4))에 해당하지 않는 공장·창고시설" },
  { at: 500, t: "스프링클러설비 — 모든 층(지붕 또는 외벽이 불연재료가 아니거나 내화구조가 아닌 경우)", src: "소방시설법 시행령 별표4 제1호라목10)마)", roof: true },
  { at: 750, t: "옥내소화전설비 — 모든 층", src: "소방시설법 시행령 별표4 제1호다목5)", note: "다목1)·2)에 해당하지 않는 공장·창고시설" },
  { at: 750, t: "옥외소화전설비", src: "소방시설법 시행령 별표4 제1호사목3)", note: "사목1)에 해당하지 않는 공장·창고시설" },
  { at: 750, t: "건축허가등 동의대상", src: "소방시설법 시행령 제7조제1항제9호" },
  { at: 1000, t: "스프링클러설비 — 모든 층", src: "소방시설법 시행령 별표4 제1호라목9)가)" },
];

/** 합계 판정 — use: "factory" | "warehouse" | "other", roofNC: 지붕·외벽 불연재료 아님(내화구조 아님) */
export function cbTotal(rows, opt = {}) {
  const rs = rows.map(cbRow);
  const valid = rs.filter((r) => r.ok);
  const pending = rs.filter((r) => !r.ok && r.it).length;
  const max = valid.reduce((m, r) => Math.max(m, r.times), 0);
  const top = valid.reduce((b, r) => (!b || r.times > b.times ? r : b), null);
  const sum = valid.reduce((s, r) => s + r.times, 0);
  const isFW = opt.use === "factory" || opt.use === "warehouse";
  const hits = !isFW ? [] : CB_RULES.filter((x) => max >= x.at && (!x.roof || opt.roofNC)).map((x) => ({ ...x }));
  const near = !isFW ? [] : CB_RULES.filter((x) => max < x.at && (!x.roof || opt.roofNC)).slice(0, 1);
  let level;
  if (!valid.length) level = "none";
  else if (max >= 1) level = "over";
  else if (pending) level = "hold";
  else level = "under";
  return { rows: rs, max: r2(max), sum: r2(sum), top, pending, level, hits, near, isFW };
}

/** 쌓아 저장하는 기준(영 별표3 제1호나목) — spray: 살수설비 또는 대형수동식소화기 방사범위 포함 */
export function cbPile(coal, spray) {
  return spray ? { h: 15, a: coal ? 300 : 200 } : { h: 10, a: coal ? 200 : 50 };
}
