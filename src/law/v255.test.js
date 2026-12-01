// v2.55.0 — 특수가연물 세부 계산·입력 연결, 개구부 면적 입력 중 값
import { cbDetail, cbRow } from "./combustible";
import { areaVal } from "./tools";
import { linkedPart } from "../components/Tools";

test("특수가연물 세부 계산 — ㎥는 면적×높이×개수, kg은 질량×개수, 줄끼리 더함", () => {
  expect(cbDetail([{ a: "10", h: "2", n: "3" }, { a: "5", h: "1", n: "" }], "m3").total).toBe(65);
  expect(cbDetail([{ w: "500", n: "4" }, { w: "250", n: "2" }], "kg").total).toBe(2500);
  expect(cbDetail([{ a: "10", h: "", n: "1" }], "m3").ok).toBe(false);
  const r = cbRow({ item: "foam", detail: { on: true, lines: [{ a: "20", h: "3", n: "2" }] } }); // 120㎥ ÷ 20㎥
  expect(r.times).toBe(6);
  expect(r.text).toContain("[세부]");
});

test("입력 화면 → 특수가연물 판정기 연결 — 품명 유지, 용도 맞춤", () => {
  const prev = { rows: [{ key: "a", item: "cotton", amount: "400" }], use: "other" };
  const n = linkedPart(prev, { kind: "cb", mode: "new", at: 5, use: "warehouse" });
  expect(n.rows).toBe(prev.rows);
  expect(n.use).toBe("warehouse");
  expect(n.link).toEqual({ mode: "new", at: 5 });
  expect(linkedPart({ ...n }, { kind: "cb", mode: "new", at: 5, use: "factory" }).use).toBe("warehouse"); // 같은 연결은 그대로
});

test("개구부 면적 — 입력 중인 「10.」도 숫자", () => {
  expect(areaVal("10.")).toBe(10);
  expect(areaVal("2.*3")).toBe(6);
  expect(areaVal(".5")).toBe(0.5);
});
