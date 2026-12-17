// (v2.85.1) 근거 원문(검토반영요청서 2부) 대조 결과 — 상태·근거 문서명·안내 문구
import DATA from "./data/dateCalcData.json";
import HOL from "./data/holidaysKR.json";
import { GUIDE, guideLines, curatedItems, taskList, MONTH_END, optName } from "./dateCalcView";
import { calcItem, makeCalendar } from "./dateCalc";

const item = (id) => DATA.items.find((i) => i.id === id);
const cal = makeCalendar(HOL);

test("원문이 뒷받침한 항목은 확정 — 선임 유예 후 사용개시, 감독자 교육 미이수 선임명령, 보조자 실무교육 3개월", () => {
  for (const id of ["HW-062Y", "HW-073D", "HW-090M"]) {
    expect(item(id).status).toBe("확정");
    expect(JSON.stringify(item(id))).not.toContain("원문 미대조");
  }
  expect(item("HW-062Y").basis).toContain("예방정책과-2458");
  expect(item("HW-073D").basis).toContain("2024년 소방시설법령 질의회신집");
  expect(item("HW-090M").note).toContain("업무경력(2년 이상)");
  expect(MONTH_END.has("HW-090M")).toBe(true);
});

test("원문에 문구가 없거나 서로 다른 항목은 확인필요 유지 — 건설현장 해임 재선임, 연기기한 휴일, 통보 3일", () => {
  expect(item("HW-075R").status).toBe("확인필요");
  expect(item("HW-075R").issues[0].detail).toContain("문구는 없음");
  expect(item("HW-065D").status).toBe("확인필요");
  expect(item("HW-065D").issues[0].detail).toContain("민법 §161");
  expect([item("HW-066").status, item("HW-066").code]).toEqual(["확인필요", "MW_H"]);
  expect(item("HW-066").issues[0].detail).toContain("처리기간 3일");
});

test("계산 결과 — 사용개시 30일, 감독자 교육 종료 30일, 연기기한 3일(v2.85.2 휴일 미연장)", () => {
  expect(calcItem(item("HW-062Y"), { base: "2027-03-02" }, cal).deadline).toBe("2027-04-01");
  expect(calcItem(item("HW-073D"), { base: "2027-03-15" }, cal).deadline).toBe("2027-04-14");
  expect(calcItem(item("HW-065D"), { base: "2026-05-31" }, cal).deadline).toBe("2026-06-03");
  // 운영기준 <예시2>: 2026.4.16. 수료 → 2026.4.19.(일) 그대로
  expect(calcItem(item("HW-065D"), { base: "2026-04-16" }, cal).deadline).toBe("2026-04-19");
  // 휴일 미연장은 연기기한만 — 다른 민법 방식 항목은 그대로 연장
  expect(item("HW-071").noHolidayExt).toBeUndefined();
  expect(DATA.items.filter((i) => i.noHolidayExt).map((i) => i.id)).toEqual(["HW-065D"]);
});

test("근거 문서명 — 주인 제공 검토의견 표기 대신 문서명, 진단 결과 제출 의무자는 안전원 또는 진단기관", () => {
  const s = JSON.stringify(DATA);
  expect(s).not.toContain("주인 제공 검토의견");
  expect(item("HW-054").note).toContain("안전원 또는 진단기관");
  expect(GUIDE["HW-054"][0]).toBe("제출 의무자: 안전원 또는 진단기관(관계인 아님)");
  expect(item("HW-088").note).toContain("화재예방총괄과-2534");
  const tasks = taskList(curatedItems(DATA.items));
  const fsm = tasks.find((t) => t.key === "fsm").cases;
  expect(guideLines(fsm.filter((c) => c.id === "HW-062Y"))[0]).toContain("유예기간 종료일 다음 날");
});

test("(v2.86.0) 카드 짧은 이름 — 한 건은 이름, 두 건이 짧으면 구분까지, 길거나 많으면 이름 2개 + 외 N", () => {
  const c = (label, sub) => ({ label, sub });
  expect(optName([c("해임일", "건설현장 → 재선임")])).toBe("해임일");
  expect(optName([c("이행계획 완료", "수리·정비"), c("이행완료 보고")])).toBe("이행계획 완료(수리·정비) · 이행완료 보고");
  expect(optName([c("사용개시일", "선임 유예 후"), c("감독자 교육기한 만료일", "감독자 교육 미이수")])).toBe("사용개시일 · 감독자 교육기한 만료일");
  expect(optName([c("사용승인일", "신축"), c("사용승인일", "증축"), c("권리 취득일"), c("근무 종료일")])).toBe("사용승인일 · 권리 취득일 외 1");
});
