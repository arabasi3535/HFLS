// 소방시설법 시행규칙 개정(행정안전부령 제656호, 2026.12.4.) 반영 확인
import { ST_CLASSES, guessClass } from "./staffing";
import { CONTRACT_FROM } from "./report";
import { RULE_NOTES } from "./lawNotes";

test("별표4 제6호가목 가감계수 — 지하상가·터널(1류), 국가유산(3류)", () => {
  expect(ST_CLASSES[1].uses).toMatch(/지하상가, 터널/);
  expect(ST_CLASSES[1].uses).not.toMatch(/지하가/);
  expect(ST_CLASSES[3].uses).toMatch(/국가유산/);
  expect(ST_CLASSES[3].uses).not.toMatch(/문화재/);
  expect(guessClass("지하가 — 지하상가")).toBe("1");
  expect(guessClass("지하가 — 터널")).toBe("1");
  expect(guessClass("국가유산")).toBe("3");
});

test("자체점검 계약서 첨부는 공포 후 3개월(2027.3.5.) 이후 점검부터, 개정 연혁에 기록", () => {
  expect(CONTRACT_FROM).toBe("2027-03-05");
  expect(RULE_NOTES[0]).toMatchObject({ eff: "2026-12-04", no: "656" });
});

test("법령 개정 알림 — 제656호 주요내용 표시, 반영 기준선 갱신", () => {
  const { noteOf } = require("../components/LawWatch");
  const { LAW_BASE } = require("./lawBase");
  expect(noteOf({ n: "소방시설 설치 및 관리에 관한 법률 시행규칙", no: "00656" })).toMatch(/자체점검 계약서/);
  expect(noteOf({ n: "소방기본법 시행규칙", no: "00641" })).toBe("");
  expect(LAW_BASE["소방시설설치및관리에관한법률시행규칙"]).toBe("2026-12-04");
});
