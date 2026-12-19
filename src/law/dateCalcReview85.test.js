// (v2.85.0) 주인 검토의견서(v2.83.1 검토 반영 요청) — 시험 T-01~T-05 · 고치지 말 것(F) 10건 · 데이터 반영 확인
import DATA from "./data/dateCalcData.json";
import HOL from "./data/holidaysKR.json";
import { makeCalendar, calcByCode, calcItem, calcFine } from "./dateCalc";
import { monthEnd, guideLines, curatedItems, taskList, GUIDE, ARRIVAL } from "./dateCalcView";

const cal = makeCalendar(HOL);
const item = (id) => DATA.items.find((i) => i.id === id);
const fine = (id) => DATA.fines.find((f) => f.id === id);
const ex = (id) => DATA.examples.find((e) => e.id === id);

describe("H. 시험 T-01~T-05", () => {
  test("T-01 실무교육 — 선임 2026-12-15 → 법정 기한 2027-06-15(화), 처분 기준일 2027-06-30(수)", () => {
    const r = calcItem(item("HW-088"), { base: "2026-12-15" }, cal);
    expect(r.deadlineK).toBe("2027-06-15(화)");
    expect(monthEnd(r.deadline)).toBe("2027-06-30");
    expect(new Date("2027-06-30T00:00:00Z").getUTCDay()).toBe(3); // 수요일
  });
  test("T-02 선임 연기기한 — 수료 2027-05-31 → 2027-06-03 → 선임신고 2027-06-17", () => {
    const r = calcItem(item("HW-065D"), { base: "2027-05-31" }, cal);
    expect(r.deadline).toBe("2027-06-03");
    expect(calcItem(item("HW-071"), { base: r.deadline }, cal).deadline).toBe("2027-06-17");
  });
  // (v2.85.2) 주인 결정(2026.12.17.) — 연기기한은 운영기준 예시대로 휴일 미연장 → 요청서 기대값(06-04)에서 06-03으로 변경
  test("T-03 선임 연기기한 — 2026-05-31 → 06-03 지방선거여도 연장 없이 2026-06-03 → 선임신고 06-17", () => {
    const r = calcItem(item("HW-065D"), { base: "2026-05-31" }, cal);
    expect(r.deadline).toBe("2026-06-03");
    expect(r.steps.join(" ")).toContain("전국동시지방선거");
    expect(r.steps.join(" ")).toContain("연장하지 않고");
    expect(calcItem(item("HW-071"), { base: r.deadline }, cal).deadline).toBe("2026-06-17");
  });
  test("T-04 이행계획 완료 — 2025-11-30 + 20일 → 12-20(토) → 2025-12-22(월), 확인필요 표시", () => {
    const r = calcByCode("MB", { base: "2025-11-30", amount: 20, unit: "D" }, cal);
    expect(r.deadlineK).toBe("2025-12-22(월)");
    expect(r.steps.join(" ")).toContain("2025-12-20(토)");
    for (const id of ["SB-046", "SB-047"]) {
      expect(item(id).code).toBe("MB"); // 계산 방식은 그대로
      expect(item(id).status).toBe("확인필요");
      expect(item(id).issues.map((x) => x.detail).join(" ")).toContain("12.20.");
    }
  });
  test("T-05 지연기간 — 기한 2022-03-04, 제출 2022-04-08 → 1개월 이상(1개월 이상 3개월 미만 구간)", () => {
    const a = calcFine(fine("F-HW-054"), { deadline: "2022-03-04", actual: "2022-04-08" });
    expect([a.delayDays, a.label]).toEqual([35, "1개월 이상 3개월 미만"]);
    const b = calcFine(fine("F-SB-037"), { deadline: "2022-03-04", actual: "2022-04-08" });
    expect(b.label).toBe("1개월 이상");
  });
});

describe("F. 고치지 말 것 — 시험 10건 값 그대로", () => {
  const want = {
    "EX-01": { deadline: "2027-02-15" },
    "EX-02": { deadline: "2027-01-04" },
    "EX-03": { deadline: "2027-01-14" },
    "EX-04": { deadline: "2027-01-05" },
    "EX-D1": { deadline: "2027-03-02" },
    "EX-D2": { deadline: "2027-02-10" },
    "EX-11": { amount: 100 },
    "EX-D4": { amount: 200 },
    "EX-D7": { amount: 200 },
    "EX-12": { deadline: "2026-12-15", lastDayTier1: "2027-01-14" },
  };
  for (const [id, w] of Object.entries(want)) test(id, () => expect(ex(id).expect).toMatchObject(w));
});

describe("데이터 반영 확인", () => {
  test("A-1 보조자 실무교육 3개월 · 실무교육 과태료 연결", () => {
    expect([item("HW-090M").amount, item("HW-090M").unit, item("HW-090M").code]).toEqual([3, "M", "MB"]);
    expect(fine("F-HW-059").itemIds).toEqual(expect.arrayContaining(["HW-088", "HW-090M"]));
    expect(calcItem(item("HW-090M"), { base: "2026-12-15" }, cal).deadline).toBe("2027-03-15");
  });
  test("A-2 선임 기준일 — 새 3건은 30일·민법 방식, 원래 3건(권원·대행·자격)은 확정", () => {
    // (v2.85.1) 근거 원문 대조: HW-062Y·HW-073D 확정, HW-075R은 원문에 문구가 없어 확인필요
    for (const id of ["HW-062Y", "HW-073D", "HW-075R"]) expect([item(id).amount, item(id).code]).toEqual([30, "MB"]);
    for (const id of ["HW-061", "HW-063", "HW-064"]) expect(item(id).status).toBe("확정");
  });
  test("A-3 선임기간 지정 통보 — 계산 방식(근무시간) 그대로, 확인필요 표시", () => {
    expect(item("HW-066").code).toBe("MW_H");
    expect(item("HW-066").status).toBe("확인필요");
  });
  test("A7·B2·B3·B4 — SB-042 과태료 연결 해제, KS-37↔F-KS-013 해제, 위험물 구간 이름", () => {
    expect(item("SB-042").fineIds).toEqual([]);
    expect(fine("F-SB-036").itemIds).toEqual(["SB-041"]);
    expect(item("KS-37").fineIds).not.toContain("F-KS-013");
    expect(fine("F-KS-013").itemIds).toEqual(["KS-57"]);
    expect(fine("F-WH-097").tiers[0].label).toBe("승인기한 다음 날 기산 30일 이내");
    expect(fine("F-WH-107").tiers[0].label).toBe("제출기한 다음 날 기산 30일 이내");
  });
  test("G. 미확인 유지 — 과태료 금액·상태는 이번에 바꾸지 않음", () => {
    expect(fine("F-HW-059").amounts).toEqual({ single: 50 });
    expect(fine("F-SB-037").status).toBe("확인필요");
    expect(DATA.meta.counts.items).toBe(DATA.items.length);
  });
  test("안내 문구 — 처분 기준·서면 안내·도달주의", () => {
    const tasks = taskList(curatedItems(DATA.items));
    const cs = (key) => tasks.find((t) => t.key === key).cases;
    expect(guideLines(cs("fsm-edu").filter((c) => c.id === "HW-088"))[0]).toContain("이수기한이 속한 달의 말일");
    // (v2.38.30) 선임 안내 수령일 칸을 없애면서 그 안내 문구도 뺌
    expect(guideLines(cs("fsm").filter((c) => ["HW-058", "HW-060"].includes(c.id))).join(" ")).not.toContain("선임 안내");
    expect(guideLines(cs("fsm").filter((c) => c.id === "HW-071"))).toContain(ARRIVAL); // (v2.38.31) 선임신고는 「선임·선임신고」 화면의 둘째 단계
    expect(guideLines(cs("self-etc").filter((c) => c.id === "SB-043"))).not.toContain(ARRIVAL);
    Object.values(GUIDE)
      .flat()
      .forEach((g) => expect(g).not.toMatch(/§|\bP\d+\b|\bMB\b/));
  });
});
