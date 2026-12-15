// (v2.73.0) 현장 검사 — 말한 문장 나누기·파일 이름
import { splitLoc, fileName, fmtWhen } from "../lib/fieldText";

test("층·장소를 위치로 나눔", () => {
  expect(splitLoc("3층 주방 감지기 정온식으로 변경")).toEqual({ loc: "3층 주방", text: "감지기 정온식으로 변경" });
  expect(splitLoc("지하 1층 전기실 비상조명등 점등 불량")).toEqual({ loc: "지하1층 전기실", text: "비상조명등 점등 불량" });
  expect(splitLoc("2층 유도등 점등 불량")).toEqual({ loc: "2층", text: "유도등 점등 불량" });
  expect(splitLoc("옥상 피난통로 물건 적치")).toEqual({ loc: "옥상", text: "피난통로 물건 적치" });
  expect(splitLoc("주차장 SP헤드 살수 장애")).toEqual({ loc: "주차장", text: "SP헤드 살수 장애" });
  expect(splitLoc("101동 계단 소화기 압력 미달")).toEqual({ loc: "101동 계단", text: "소화기 압력 미달" });
  expect(splitLoc("3층 객실, 감지기 미설치")).toEqual({ loc: "3층 객실", text: "감지기 미설치" });
});
test("위치가 없으면 그대로", () => {
  expect(splitLoc("감지기 정온식으로 변경")).toEqual({ loc: "", text: "감지기 정온식으로 변경" });
  expect(splitLoc("3층")).toEqual({ loc: "", text: "3층" });
  expect(splitLoc("")).toEqual({ loc: "", text: "" });
});
test("파일 이름은 대상물명으로 시작", () => {
  const at = new Date(2026, 11, 15, 14, 5).getTime();
  expect(fileName({ name: "○○근린생활시설", kind: "comp", at })).toBe("○○근린생활시설_완공검사_지적사항_20261215.pdf");
  expect(fileName({ name: 'A/B:"상가"', kind: "fsi", at }, "조치확인", new Date(2026, 11, 22))).toBe("AB상가_화재안전조사_조치확인_20261222.pdf");
  expect(fmtWhen(at)).toBe("2026. 12. 15.(화) 14:05");
});
