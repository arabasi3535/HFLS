// (v2.38.43) 보조 계산기 결과서 내용 — 계산기마다 결과가 있으면 결과서, 없으면 null
import { windowlessReport, occReport, cbReport, hzReport, academyReport, pumpReport } from "./calcReport";
import { calcFileName, stampKST } from "./calcPdf";

const allText = (r) => JSON.stringify(r);

test("무창층 — 층별 판정·개구부 내역·근거", () => {
  expect(windowlessReport({ floors: [] })).toBeNull();
  const r = windowlessReport({ floors: [{ level: 2, area: "300", windows: [{ w: "1", h: "1", cnt: "2" }], doors: [], areas: [] }] });
  expect(r.result.value).toBe("무창층 1개 층");
  expect(r.result.tone).toBe("bad");
  expect(r.blocks[0].table.rows[0][0]).toBe("지상 2층");
  expect(allText(r)).toContain("제2조제1호");
});

test("수용인원 — 별표7 산정 내역과 반올림", () => {
  expect(occReport({})).toBeNull();
  const r = occReport({ type: "class", area: "100", excl: "5" });
  expect(r.result.value).toBe("50"); // 95 ÷ 1.9 = 50
  expect(r.result.unit).toBe("명");
  expect(r.blocks[1].steps.at(-1)).toContain("반올림");
});

test("특수가연물 — 품명별 배수와 공장 기준", () => {
  expect(cbReport({ use: "" })).toBeNull();
  const r = cbReport({ use: "factory", rows: [{ item: "rubber", amount: String(3000 * 600) }] });
  expect(r.result.value).toBe("600");
  expect(r.result.tone).toBe("bad");
  expect(r.blocks.find((b) => b && b.h.includes("소방시설 기준")).table.rows.length).toBeGreaterThan(0);
});

test("위험물 — 배수 합계와 판정", () => {
  expect(hzReport({ rows: [] })).toBeNull();
  const r = hzReport({ rows: [{ item: "4-1n", amount: "300" }] });
  expect(r.result.value).toBe("1.5");
  expect(r.result.note).toContain("지정수량 이상");
  expect(r.blocks[0].table.rows.at(-1)[0]).toBe("합계");
});

test("학원 — 학원별 판단", () => {
  expect(academyReport({})).toBeNull();
  const A = (name, area) => ({ kind: "academy", name, area: String(area), excl: "", sep: false });
  const r = academyReport({ floors: [{ name: "3층", fireFloor: false, units: [A("큰학원", 600)] }] });
  expect(r.result.value).toBe("다중이용업소 1곳");
  expect(r.blocks[1].table.rows[0]).toContain("다중이용업소");
});

test("소화펌프 — 양정·토출량·동력·수원", () => {
  const seg = { seg: { pipeType: "A", headCount: 10, diameter: 50, fittings: ["2", "", "", "", "", "", "", ""] }, tableVal: 15.3, pipeLen: 20, fittingEqLen: 4.2, totalEqLen: 24.2, frictionLoss: 3.7026 };
  const base = { dischargeHead: "", suctionMode: "direct", suctionHead: 2, H1: 32, H2: 3.7026, H_total: 45.7026, blocked: false, segResults: [seg], maxHeadCount: 10, flowRate: 800, eta: 0.65, etaOk: true, K: 1.1, motorPower: 10.1, powerOk: true, runMin: 20, waterVolL: 16000, waterVolM3: 16, roofTankM3: 5.333, useRoofTank: true, fittingNames: ["90° 엘보"], eqLen: () => 2.1 };
  expect(pumpReport(base)).toBeNull();
  expect(pumpReport({ ...base, dischargeHead: "30", blocked: true })).toBeNull();
  const r = pumpReport({ ...base, dischargeHead: "30" });
  expect(r.result.value).toBe("45.70");
  expect(r.kpis[0][1]).toBe("800Lpm");
  expect(r.kpis[3][1]).toBe("5.33m³");
  expect(r.blocks[2].table.rows[0][1]).toBe("90° 엘보");
  expect(allText(r)).toContain("식 1-3-3");
});

test("파일 이름·작성 일시(한국 시간)", () => {
  const at = new Date("2026-12-19T14:30:00Z");
  expect(calcFileName({ kind: "무창층 판정" }, at)).toBe("무창층 판정_20261219.pdf");
  expect(stampKST(at)).toBe("2026. 12. 19. 23:30");
});
