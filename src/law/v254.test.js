// v2.54.0 — 개구부 면적*개수, 특수가연물 배수 판정, 주요법령 목록
import { areaVal, windowlessFloor } from "./tools";
import { cbRow, cbTotal, cbPile } from "./combustible";
import { KEY_LAWS } from "./keyLaws";

test("개구부 면적 — 면적*개수(×·x 허용), 잘못된 값은 제외", () => {
  expect(areaVal("2.4*3")).toBeCloseTo(7.2);
  expect(areaVal("2.4 × 3")).toBeCloseTo(7.2);
  expect(areaVal("1.5x2")).toBe(3);
  expect(areaVal("4")).toBe(4);
  expect(areaVal("")).toBe(null);
  expect(areaVal("-3")).toBe(null);
  expect(areaVal("2*3*4")).toBe(null);
  const f = windowlessFloor({ level: 2, area: 300, windows: [], areas: ["2*3", "abc", "1"] });
  expect(f.sum).toBe(7);
});

test("특수가연물 — 품명별 배수, 단위 환산", () => {
  expect(cbRow({ item: "cotton", amount: "1000" }).times).toBe(5);
  expect(cbRow({ item: "coal", amount: "50", unit: "t" }).times).toBe(5);
  expect(cbRow({ item: "liquid", amount: "1000", unit: "L" }).times).toBe(0.5);
  expect(cbRow({ item: "rubber", amount: "-1" }).ok).toBe(false);
});

test("특수가연물 — 공장 최대 배수로 소방시설 기준(합산 안 함)", () => {
  const rows = [{ item: "rubber", amount: String(3000 * 600) }, { item: "cotton", amount: String(200 * 300) }];
  const t = cbTotal(rows, { use: "factory" });
  expect(t.max).toBe(600);
  expect(t.sum).toBe(900);
  expect(t.hits.map((h) => h.src)).toEqual(["소방시설법 시행령 별표4 제2호다목13)"]);
  expect(cbTotal(rows, { use: "factory", roofNC: true }).hits.length).toBe(2);
  expect(cbTotal([{ item: "rubber", amount: String(3000 * 1000) }], { use: "warehouse" }).hits.length).toBe(5);
  expect(cbTotal(rows, { use: "other" }).hits).toEqual([]);
  expect(cbTotal([{ item: "cotton", amount: "100" }], {}).level).toBe("under");
  expect(cbTotal([{ item: "cotton", amount: "100" }, { item: "bark", amount: "" }], {}).level).toBe("hold");
});

test("쌓는 기준(별표3 제1호나목)", () => {
  expect(cbPile(false, false)).toEqual({ h: 10, a: 50 });
  expect(cbPile(true, true)).toEqual({ h: 15, a: 300 });
});

test("주요법령 목록 — 매개변수 형식", () => {
  const items = KEY_LAWS.flatMap((g) => g.items);
  expect(items.length).toBe(37);
  for (const it of items) {
    const p = it.p;
    expect(!!(p.fam || p.std || p.adm)).toBe(true);
    if (p.fam) expect(["law", "dec", "rule"]).toContain(p.kind);
  }
});
