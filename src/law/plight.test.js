// (v2.63.1) 휴대용비상조명등·공기호흡기 — 「수용인원 100명 이상」은 영화상영관에만 걸림
import { evaluateAt, STATUS } from "./engine";
const T = "2026-12-10";
const st = (use, occ, fac, d = T) =>
  evaluateAt({ action: "new", date: d, grp: "", use, area: "3000", gf: "1", bf: "0", occ: String(occ), useArea: "", floors: [{ level: 1, area: "3000" }], completed: "", extExceptions: {}, f: {} }, d).byKey[fac].status;

test.each([
  ["bigstore", 50, STATUS.REQ],
  ["station", 30, STATUS.REQ],
  ["ugmall", 10, STATUS.REQ],
  ["lodging", 5, STATUS.REQ],
  ["cinema", 99, STATUS.NONE],
  ["cinema", 100, STATUS.REQ],
])("휴대용비상조명등 %s 수용인원 %i명 → %s", (use, occ, exp) => {
  expect(st(use, occ, "plight")).toBe(exp);
});

test("공기호흡기 — 대규모점포는 규모 무관, 영화상영관은 100명 이상(2014.10.8.~)", () => {
  expect(st("bigstore", 50, "rescue")).toBe(STATUS.REQ);
  expect(st("cinema", 99, "rescue")).toBe(STATUS.NONE);
  expect(st("cinema", 100, "rescue")).toBe(STATUS.REQ);
});
