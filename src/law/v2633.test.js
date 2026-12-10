// (v2.63.3) 전수 검증 후속
import { evaluateAt, STATUS } from "./engine";
const T = "2026-12-10";
const ev = (i) => evaluateAt({ action: "new", date: T, occ: "", useArea: "", completed: "", extExceptions: {}, f: {}, ...i }, T);

test("지상 1층·지하 없음 — 층별 면적을 비워도 1·2층 합계 = 연면적(옥외소화전 9,000㎡)", () => {
  const r = ev({ grp: "15", use: "factory", area: "9500", gf: "1", bf: "0", floors: [{ level: 1, area: "" }] });
  expect(r.byKey.outhyd.hits.map((h) => h.id)).toContain("out-9000");
});
test("지상 2층·지하 1층 — 지하층 면적을 알면 1·2층 합계 = 연면적 − 지하", () => {
  const r = ev({ grp: "15", use: "factory", area: "10000", gf: "2", bf: "1", floors: [{ level: -1, area: "1500" }, { level: 1, area: "" }, { level: 2, area: "" }] });
  expect(r.byKey.outhyd.hits.map((h) => h.id)).not.toContain("out-9000"); // 8,500㎡
  const r2 = ev({ grp: "15", use: "factory", area: "10000", gf: "2", bf: "1", floors: [{ level: -1, area: "500" }, { level: 1, area: "" }, { level: 2, area: "" }] });
  expect(r2.byKey.outhyd.hits.map((h) => h.id)).toContain("out-9000"); // 9,500㎡
});
test("지상 3층 이상이면 추정하지 않음(확인 필요 유지)", () => {
  const r = ev({ grp: "15", use: "factory", area: "9500", gf: "3", bf: "0", floors: [{ level: 1, area: "" }, { level: 2, area: "" }, { level: 3, area: "" }] });
  expect(r.byKey.outhyd.hits.map((h) => h.id)).not.toContain("out-9000");
  expect(r.byKey.outhyd.status).not.toBe(STATUS.NONE);
});
test("서버 — 잘못된 JSON 본문은 빈 값, 비밀번호 비교는 같을 때만 참", () => {
  const { bodyOf, sameText } = require("../../api/_redis.js");
  expect(bodyOf({ body: "{bad" })).toEqual({});
  expect(bodyOf({ body: '{"a":1}' })).toEqual({ a: 1 });
  expect(bodyOf({ body: { b: 2 } })).toEqual({ b: 2 });
  expect(sameText("abc", "abc")).toBe(true);
  expect(sameText("abc", "abcd")).toBe(false);
  expect(sameText("", "x")).toBe(false);
});
