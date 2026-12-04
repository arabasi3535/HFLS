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
