// (v2.77.0) 정리 목록 — 과태료·벌금 대상, 「○일 전까지」 제외, 쉬운 이름·조항 표기
import DATA from "./data/dateCalcData.json";
import HOL from "./data/holidaysKR.json";
import { makeCalendar, calcItem } from "./dateCalc";
import { CURATED, TOPICS, curatedItems, sanctionInfo, prettyRef, METHODS, methodOf, plainText, delayFines, NO_SANCTION } from "./dateCalcView";

const cal = makeCalendar(HOL);
const LIST = curatedItems(DATA.items);

test("정리 목록 — 모든 ID가 데이터에 있고 중복 없음", () => {
  expect(LIST.length).toBe(CURATED.length);
  expect(new Set(CURATED.map((x) => x[0])).size).toBe(CURATED.length);
  LIST.forEach((i) => expect(TOPICS).toContain(i.topic));
});

test("정리 목록 — 과태료 또는 벌금 대상만, 「전까지」·역산·계산 불가 항목 없음", () => {
  LIST.forEach((i) => {
    expect(i.calculable).toBe(true);
    expect(["MB_R", "EV_PRE", "SP_B9", "CYC", "NA", "IMM", "HJ"]).not.toContain(i.code);
    const s = sanctionInfo(i, DATA.items, DATA.fines);
    // (v2.85.0) 검토의견으로 넣은 지침·질의회신 근거 항목 등은 제재 미기재(확인필요) — 그 밖은 과태료·벌금
    if (NO_SANCTION.has(i.id)) {
      expect(s.kind).toBeNull();
      // (v2.85.1) 원문 대조로 날짜 근거가 확정된 지침·질의회신 항목(HW-062Y·HW-073D)도 제재는 미기재
      expect(i.status === "확인필요" || ["SB-042", "HW-073", "HW-062Y", "HW-073D"].includes(i.id)).toBe(true);
      return;
    }
    expect(["과태료", "벌금"]).toContain(s.kind);
    if (s.kind === "과태료") expect(s.fines.length).toBeGreaterThan(0);
    if (s.kind === "벌금") expect(s.headline).toMatch(/벌금$/);
    const r = calcItem(i, { base: "2027-01-15" }, cal);
    expect(r.ok).toBe(true);
    expect(methodOf(i)).not.toBeNull();
  });
});

test("벌금 — 소방안전관리자 선임은 300만원 이하, 「위와 같음」은 앞 문구를 따름", () => {
  const by = Object.fromEntries(LIST.map((i) => [i.id, i]));
  const a = sanctionInfo(by["HW-058"], DATA.items, DATA.fines);
  expect(a.kind).toBe("벌금");
  expect(a.headline).toBe("300만원 이하 벌금");
  expect(a.lines[0]).toBe("미선임: 화재예방법 제50조제3항제3호 300만원 이하 벌금");
  for (const id of ["HW-059", "HW-062", "HW-067", "HW-069", "HW-061", "HW-063", "HW-064"]) expect(sanctionInfo(by[id], DATA.items, DATA.fines).headline).toBe("300만원 이하 벌금");
  expect(sanctionInfo(by["SB-030"], DATA.items, DATA.fines).headline).toBe("1년 이하 징역 또는 1천만원 이하 벌금");
  expect(sanctionInfo(by["WH-36"], DATA.items, DATA.fines).headline).toBe("1천500만원 이하 벌금");
  expect(sanctionInfo(by["HW-071"], DATA.items, DATA.fines).kind).toBe("과태료");
});

test("조항 표기 — § 기호를 제○조제○항제○호로", () => {
  expect(prettyRef("법 §50③3", "HW")).toBe("화재예방법 제50조제3항제3호");
  expect(prettyRef("규칙 §14①", "HW")).toBe("화재예방법 시행규칙 제14조제1항");
  expect(prettyRef("법 §36 6호(1천500만원 이하 벌금)", "WH")).toBe("위험물안전관리법 제36조제6호(1천500만원 이하 벌금)");
  expect(prettyRef("법 §40①8의2", "KS")).toBe("공사업법 제40조제1항제8호의2");
  expect(prettyRef("법 §39①7호의2", "WH")).toBe("위험물안전관리법 제39조제1항제7호의2");
  expect(prettyRef("민법 §157", "HW")).toBe("민법 제157조");
  expect(prettyRef("영 §5의2②", "SB")).toBe("소방시설법 시행령 제5조의2제2항");
});

test("셈 방식 정리 — 목록 항목은 모두 설명이 있는 방식, 설명에 계산 기호 없음", () => {
  LIST.forEach((i) => expect(methodOf(i)).not.toBeNull()); // (v2.85.0) MW_H(선임기간 지정 통보)는 민원 처리기간 설명
  METHODS.forEach((m) => {
    [m.title, m.who, m.short, ...m.rules].forEach((t) => expect(t).not.toMatch(/\b(MB|HJ|MW_|SP_|P\d)/));
    [m.short, ...m.rules].forEach((t) => expect(t).not.toMatch(/니다|요\.?$/)); // 개조식
    m.prins.forEach((p) => expect(DATA.principles.map((x) => x.id)).toContain(p));
  });
  DATA.principles.forEach((p) => expect(plainText(p.title)).not.toMatch(/\((MB|HJ|MB_R|SP_23③|EV_PRE)\)/));
});

test("과태료 지연기간 — 정리 목록에 연결된 구간형 과태료만, 구간·금액은 데이터 그대로", () => {
  const ds = delayFines(LIST, DATA.fines);
  expect(ds.length).toBe(12);
  ds.forEach((d) => {
    expect(d.fine.kind).toBe("과태료");
    expect(d.fine.scheme).toBe("delay");
    expect(d.items.length).toBeGreaterThan(0);
    expect(d.name).toMatch(/지연|미보수/);
    expect(DATA.fines.find((f) => f.id === d.fine.id)).toBe(d.fine);
  });
});
