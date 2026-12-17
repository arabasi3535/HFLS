// (v2.76.0) 민원 날짜계산기 — 근거자료 engine/verify.mjs를 옮긴 시험 + 경계 시험 + 달력 표시 시험
import DATA from "./data/dateCalcData.json";
import HOL from "./data/holidaysKR.json";
import { makeCalendar, calcByCode, calcFine, calcItem, toD, addDays, fmt } from "./dateCalc";
import { effective, dayMarks, countSummary, workSplit, monthsToShow, relatedPrinciples, relatedInterps, searchItems } from "./dateCalcView";

const cal = makeCalendar(HOL);
const findFine = (m) =>
  DATA.fines.find(
    (f) =>
      f.law === m.law &&
      (m.annexItem ? f.annexItem === m.annexItem && f.kind === "과태료" : true) &&
      (m.annexItemStartsWith ? (f.annexItem || "").startsWith(m.annexItemStartsWith) : true) &&
      (m.violationIncludes ? (f.violation || "").includes(m.violationIncludes) : true)
  );

describe("시험 사례(기대값 포함) 전부 일치", () => {
  test("26건", () => expect(DATA.examples.length).toBe(26));
  for (const ex of DATA.examples) {
    test(`${ex.id} ${ex.title}`, () => {
      let got = {};
      if (ex.kind === "period") {
        const r = calcByCode(ex.code, ex.input, cal);
        got = { deadline: r.deadline, time: r.time, guidance: r.guidance, recommend: r.recommend };
      } else if (ex.kind === "item") {
        const r = calcItem(
          DATA.items.find((i) => i.id === ex.itemId),
          ex.input,
          cal
        );
        got = { deadline: r.deadline, time: r.time, guidance: r.guidance, recommend: r.recommend };
      } else if (ex.kind === "fine") {
        const r = calcFine(findFine(ex.fineMatch), ex.input);
        got = { delayDays: r.delayDays, amount: r.amount, label: r.label };
      } else if (ex.kind === "b9") {
        const r = calcByCode("SP_B9", ex.input, cal);
        const fr = calcFine(findFine(ex.fineMatch), { deadline: r.deadline, actual: ex.input.actual });
        got = { deadline: r.deadline, lastDayTier1: fmt(addDays(toD(r.deadline), 30)), amount: fr.amount };
      }
      for (const [k, v] of Object.entries(ex.expect)) expect([k, got[k] ?? null]).toEqual([k, v]);
    });
  }
});

describe("전 항목 스모크", () => {
  const runs = [];
  for (const it of DATA.items.filter((i) => i.calculable)) for (const k of it.options ? it.options.map((_, j) => j) : [undefined]) runs.push([it, k]);
  test("계산 가능 334건(v2.85.0 검토의견 5건 추가), 선택지 포함 363회", () => {
    expect(DATA.items.filter((i) => i.calculable).length).toBe(334);
    expect(runs.length).toBe(363);
  });
  test("기준일 2026-12-15 10:00·실제검사기간 3일 — 오류 없음, 달력 표시도 오류 없음", () => {
    const bad = [];
    for (const [it, k] of runs) {
      try {
        const r = calcItem(it, { base: "2026-12-15", time: "10:00", optionIndex: k, actualInspectDays: 3 }, cal);
        if (!r.ok || !/^\d{4}-\d{2}-\d{2}$/.test(r.deadline)) throw new Error(r.reason || "날짜 형식");
        const eff = effective(it, k);
        const n = eff.addInput ? 3 + eff.amount : eff.amount;
        dayMarks(eff, { base: "2026-12-15", time: "10:00", amount: n, unit: eff.unit, direction: it.b9Direction, mbrMode: it.mbrMode }, r, cal);
      } catch (e) {
        bad.push(`${it.id}#${k}: ${e.message}`);
      }
    }
    expect(bad).toEqual([]);
  });
  test("과태료 116행 전부 예외 없이 끝남", () => {
    expect(DATA.fines.length).toBe(116);
    for (const f of DATA.fines) expect(() => calcFine(f, { deadline: "2027-01-05", actual: "2027-02-20", start: "2027-01-05", N: 20, count: 2, optionIndex: 0 })).not.toThrow();
  });
  test("항목의 과태료 연결이 모두 있는 행", () => {
    const ids = new Set(DATA.fines.map((f) => f.id));
    expect(DATA.items.flatMap((i) => i.fineIds.filter((x) => !ids.has(x)))).toEqual([]);
  });
});

describe("경계", () => {
  test("월말 — 2027-01-31 다음 날부터 1개월: 2-28(일)·3-1(공휴일) → 3-2", () => {
    expect(calcByCode("MB", { base: "2027-01-31", amount: 1, unit: "M" }, cal).deadline).toBe("2027-03-02");
  });
  test("월말 — 1-30부터 1개월(초일 산입, 2월에 30일 없음 → 2월 말일)", () => {
    expect(calcByCode("HJ", { base: "2027-01-30", amount: 1, unit: "M" }, cal).deadline).toBe("2027-02-28");
  });
  test("대체공휴일 — 2026-10-05(개천절 대체)는 쉬는 날", () => {
    expect(cal.isOff(toD("2026-10-05"))).toBe(true);
    expect(calcByCode("MW_D", { base: "2026-10-02", amount: 2, unit: "D" }, cal).deadline).toBe("2026-10-06");
  });
  test("공휴일 자료 없는 연도 → 경고", () => {
    const r = calcByCode("MB", { base: "2036-03-03", amount: 10, unit: "D" }, cal);
    expect(r.warnings.some((w) => w.includes("2036년 공휴일 자료가 없어"))).toBe(true);
  });
  test("(v2.83.0) 공휴일 2026~2035년 — 2028년부터는 규칙 산정 예정일", () => {
    expect(HOL.coveredYears).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035]);
    expect(HOL.confirmedYears).toEqual([2026, 2027]);
    expect(HOL.days.filter((d) => d.date >= "2028").every((d) => d.status === "예정")).toBe(true);
    expect(HOL.days.filter((d) => d.date < "2028").every((d) => d.status === "확정")).toBe(true);
    const name = (s) => (cal.holiday(toD(s)) || {}).name;
    expect(name("2028-01-27")).toBe("설날");
    expect(name("2028-10-03")).toBe("개천절·추석");
    expect(name("2028-10-05")).toBe("대체공휴일(추석)");
    expect(name("2030-06-12")).toBe("전국동시지방선거"); // 6.5.은 다음 날이 현충일 → 다음 주 수요일(공직선거법 §34②)
    expect(name("2035-09-16")).toBe("추석");
    const r = calcByCode("MB", { base: "2028-03-02", amount: 10, unit: "D" }, cal);
    expect(r.warnings.some((w) => w.includes("공휴일 자료가 없어"))).toBe(false);
  });
  test("근무시간 밖 접수(18:30) → 다음 근무일 09시부터", () => {
    const r = calcByCode("MW_H", { base: "2026-12-15", time: "18:30", amount: 1, unit: "D" }, cal);
    expect([r.deadline, r.time]).toEqual(["2026-12-16", "18:00"]);
  });
  test("점심시간 접수(12:30) → 13시부터 셈(첫날 5시간 + 다음 날 3시간)", () => {
    const r = calcByCode("MW_H", { base: "2026-12-15", time: "12:30", amount: 1, unit: "D" }, cal);
    expect([r.deadline, r.time]).toEqual(["2026-12-16", "12:00"]);
  });
  test("실제검사기간 없이는 계산하지 않음(WH-15 ②)", () => {
    const it = DATA.items.find((i) => i.id === "WH-15");
    expect(calcItem(it, { base: "2027-02-03", optionIndex: 1 }, cal).ok).toBe(false);
  });
});

describe("달력 표시(산입·불산입)", () => {
  const marks = (code, inp) => {
    const r = calcByCode(code, inp, cal);
    return { r, m: dayMarks({ code }, inp, r, cal) };
  };
  test("MB 14일 — 기산일 불산입, 산입 14일, 1-1 공휴일 뒤 1-2·1-3·1-4 연장", () => {
    const { r, m } = marks("MB", { base: "2026-12-18", amount: 14, unit: "D" });
    expect(r.deadline).toBe("2027-01-04");
    expect(m.get("2026-12-18").k).toBe("base");
    expect(countSummary(m).count).toBe(14);
    expect(["2027-01-02", "2027-01-03", "2027-01-04"].map((d) => m.get(d).k)).toEqual(["ext", "ext", "ext"]);
  });
  test("MW_D 7일 — 설 연휴 4일 산입 안 됨", () => {
    const { m } = marks("MW_D", { base: "2027-02-03", amount: 7, unit: "D" });
    const s = countSummary(m);
    expect([s.count, s.skip]).toEqual([7, 6]); // 2-6~2-9(4일) + 2-13·2-14 주말
  });
  test("SP_23③ 15일 — 끝난 날 불산입, 근무일 15일 산입", () => {
    const { r, m } = marks("SP_23③", { base: "2026-12-11", amount: 15, unit: "D" });
    expect(r.deadline).toBe("2027-01-05");
    expect(countSummary(m).count).toBe(15);
  });
  test("MW_H — 날마다 근무시간 합 = 24시간, 마지막 날 = 엔진 만료일", () => {
    const inp = { base: "2026-12-15", time: "14:00", amount: 3, unit: "D" };
    const { r, m } = marks("MW_H", inp);
    expect(countSummary(m).hours).toBe(24);
    expect([...workSplit("2026-12-15", "14:00", 24, cal).keys()].pop()).toBe(r.deadline);
  });
  test("MW_H 모든 항목 — 날마다 나눈 시간의 마지막 날이 엔진 만료일과 같음", () => {
    for (const it of DATA.items.filter((i) => i.calculable)) {
      for (const k of it.options ? it.options.map((_, j) => j) : [undefined]) {
        const eff = effective(it, k);
        if (eff.code !== "MW_H" && eff.code !== "MW_I") continue;
        for (const t of ["09:00", "11:30", "17:50"]) {
          const r = calcItem(it, { base: "2027-02-05", time: t, optionIndex: k }, cal);
          const split = workSplit("2027-02-05", t, eff.code === "MW_I" ? 3 : eff.amount * 8, cal);
          expect([it.id, [...split.keys()].pop()]).toEqual([it.id, r.deadline]);
        }
      }
    }
  });
  test("MB_R 역산 — 기준일 불산입, 거꾸로 N일 산입", () => {
    const { r, m } = marks("MB_R", { base: "2027-01-12", amount: 10, unit: "D", mbrMode: "notice" });
    expect(r.deadline).toBe("2027-01-01");
    expect(m.get("2027-01-12").k).toBe("base");
    expect(countSummary(m).count).toBe(10);
  });
  test("긴 기간(2년)은 처음 한 달 + 끝 두 달만", () => {
    const x = monthsToShow(["2026-12-15", "2028-12-14"]);
    expect([x.months.length, x.gap]).toEqual([3, 22]);
  });
});

describe("근거 연결", () => {
  test("역산 항목에 P11과 해석례 21-0074", () => {
    const it = DATA.items.find((i) => i.code === "MB_R");
    const prins = relatedPrinciples(it, effective(it, null), DATA.principles);
    expect(prins.map((p) => p.id)).toContain("P11");
    expect(relatedInterps(it, prins, DATA.interpretations).some((x) => x.ref.includes("21-0074"))).toBe(true);
  });
  test("(v2.85.0 D4) P14는 지연기간형 과태료 항목에만, (D5) 자체점검 보고 2건은 P12만·I-051 숨김", () => {
    const F = new Map(DATA.fines.map((f) => [f.id, f]));
    const pr = (id) => {
      const it = DATA.items.find((i) => i.id === id);
      return relatedPrinciples(it, effective(it, null), DATA.principles, DATA.fines).map((p) => p.id);
    };
    expect(F.get("F-HW-054").scheme).toBe("delay");
    expect(pr("HW-071")).toContain("P14");
    expect(F.get("F-HW-059").scheme).toBe("single");
    expect(pr("HW-088")).not.toContain("P14");
    expect(pr("SB-044")).toEqual(["P12"]);
    expect(pr("SB-043")).toEqual(["P12"]);
    expect(relatedInterps({}, DATA.principles, DATA.interpretations).map((x) => x.id)).not.toContain("I-051");
  });
  test("검색 — ID·민원명", () => {
    expect(searchItems(DATA.items, "", "HW-071").map((i) => i.id)).toEqual(["HW-071"]);
    expect(searchItems(DATA.items, "HW", "선임신고").length).toBeGreaterThan(0);
  });
});
