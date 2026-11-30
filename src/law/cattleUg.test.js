import { evaluateAt, STATUS } from "./engine";

// 별표4 제1호다목1)나)·라목7) 「지하층ㆍ무창층(축사는 제외한다)」 — 축사는 무창층만 제외, 지하층은 판정(v2.52.5 사용자 결정)
const bld = (floors, gf, bf) => ({
  action: "new",
  use: "cattle",
  area: floors.reduce((s, f) => s + f.area, 0),
  gf,
  bf,
  floors: floors.map((f) => ({ windowless: false, ...f })),
  f: {},
});
const st = (r, k) => r.byKey[k].status;

test("축사 지하층 600㎡ → 옥내소화전 대상", () => {
  const b = bld([{ level: -1, area: 700 }, { level: 1, area: 500 }], 1, 1);
  expect(st(evaluateAt(b, "2026-11-30"), "hydrant")).toBe(STATUS.REQ);
});
test("축사 무창층 600㎡(지상) → 옥내소화전 제외", () => {
  const b = bld([{ level: 1, area: 700, windowless: true }], 1, 0);
  expect(st(evaluateAt(b, "2026-11-30"), "hydrant")).toBe(STATUS.NONE);
});
test("축사 지하층 1,000㎡ → 스프링클러 대상(해당 층)", () => {
  const b = bld([{ level: -1, area: 1200 }, { level: 1, area: 500 }], 1, 1);
  expect(st(evaluateAt(b, "2026-11-30"), "spk")).toBe(STATUS.REQ);
});
test("축사 무창층 1,000㎡(지상) → 스프링클러 제외", () => {
  const b = bld([{ level: 1, area: 1200, windowless: true }], 1, 0);
  expect(st(evaluateAt(b, "2026-11-30"), "spk")).toBe(STATUS.NONE);
});
