// (v2.76.0~v2.78.0) 민원 날짜계산기 화면 — 맨 위 경고, 정리 목록, 달력·과태료·벌금, 기간 계산 원칙·과태료 지연기간 산정
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {}; // jsdom에 없음

function mount(el) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(el));
  return { div, root };
}
const click = (el) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const setVal = (el, v) => {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
  act(() => el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })));
};

const btn = (div, text) => [...div.querySelectorAll("button")].find((x) => x.textContent.includes(text));

test("맨 위 경고 · 정리 목록(과태료·벌금 대상) · 선임신고 기한·달력·과태료", () => {
  const { div, root } = mount(<DateCalc />);
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  expect(div.querySelectorAll(".dc-list .dc-row").length).toBe(34);
  expect(div.textContent).not.toMatch(/HW-0\d\d|SB-0\d\d/); // ID 표시 없음
  setVal(div.querySelector(".dc-search"), "선임신고");
  click(btn(div, "소방안전관리자·보조자 선임신고"));
  expect(div.querySelector(".dc-in label").textContent).toContain("선임일");
  expect(div.querySelector('input[type="number"]')).toBeNull(); // 기간 입력 칸 없음
  setVal(div.querySelector('.dc-in input[type="date"]'), "2026-12-18");
  expect(div.querySelector(".dc-date b").textContent).toContain("2027-01-04(월)");
  expect(div.querySelectorAll(".dc-cell.count").length).toBe(14);
  expect(div.querySelectorAll(".dc-cell.ext").length).toBe(3);
  expect(div.querySelector(".dc-disc")).toBeNull(); // 항목마다 붙던 참고용 문구 상자 없음
  expect(div.querySelector(".dc-sum")).toBeNull(); // 「산입 ○일」 요약 없음
  expect(div.textContent.split("관련 해석례")[0]).not.toMatch(/\bP\d+\b|\bMB\b|§/); // 계산 기호·§ 표기 없음(해석례 원문은 그대로)
  expect(div.querySelector(".dc-sec .dc-b.fine").textContent).toBe("과태료");
  expect(div.querySelector('a[href*="law.go.kr"]')).not.toBeNull();
  const actual = div.querySelector('.dc-fine input[type="date"]');
  setVal(actual, "2027-04-04");
  expect(div.querySelector(".dc-fine-r").textContent).toContain("200만원");
  act(() => root.unmount());
});

test("벌금 대상은 벌금으로 — 소방안전관리자 선임(신규)", () => {
  const { div, root } = mount(<DateCalc />);
  click(btn(div, "소방안전관리자 선임(신규)"));
  expect(div.querySelector(".dc-in label").textContent).toContain("사용승인일");
  const sec = [...div.querySelectorAll(".dc-sec")].find((x) => x.querySelector(".dc-b.pen"));
  expect(sec.querySelector(".dc-b.pen").textContent).toBe("벌금");
  expect(sec.textContent).toContain("300만원 이하");
  expect(sec.textContent).toContain("미선임: 화재예방법 제50조제3항제3호");
  act(() => root.unmount());
});

test("기간 계산 원칙 — 방식별 개조식 원칙과 해당 기한, 누르면 산정 화면(상단 탭 유지)", () => {
  const { div, root } = mount(<DateCalc />);
  const tabs = () => [...div.querySelectorAll(".dc-tabs button")].map((x) => `${x.textContent}${x.className === "on" ? "*" : ""}`);
  expect(tabs()).toEqual(["기한 산정*", "기간 계산 원칙"]);
  click(btn(div, "기간 계산 원칙"));
  expect(tabs()).toEqual(["기한 산정", "기간 계산 원칙*"]);
  const cards = div.querySelectorAll(".dc-concept");
  expect(cards.length).toBe(5);
  expect(cards[1].textContent).toContain("토·일·공휴일 불산입");
  [...div.querySelectorAll(".dc-method li")].forEach((li) => expect(li.textContent).not.toMatch(/니다|요\.?$/)); // 개조식
  click([...cards[1].querySelectorAll(".dc-chips button")].find((x) => x.textContent.includes("관계인 → 소방서")));
  expect(tabs()).toEqual(["기한 산정*", "기간 계산 원칙"]); // 항목 화면에서도 탭 표시
  setVal(div.querySelector('.dc-in input[type="date"]'), "2027-01-15");
  expect(div.querySelector(".dc-date span").textContent).toBe("만료일");
  expect(div.querySelector(".dc-date b").textContent).toContain("2027-02-05");
  click(btn(div, "기간 계산 원칙")); // 항목 화면에서 탭 이동
  expect(div.querySelectorAll(".dc-concept").length).toBe(5);
  act(() => root.unmount());
});

test("과태료 지연기간 산정 — 구간표·지연일수·금액(데이터 구간 그대로)", () => {
  const { div, root } = mount(<DateCalc />);
  click(btn(div, "과태료 지연기간 산정"));
  expect(div.querySelector(".dc-tabs button.on").textContent).toBe("기간 계산 원칙");
  const opts = [...div.querySelectorAll(".dc-dlist .dc-dopt")];
  expect(opts.length).toBe(12);
  expect(div.querySelector(".dc-dcard")).toBeNull(); // (v2.80.0) 처음엔 접힘
  const selfOpt = opts.find((x) => x.textContent.includes("자체점검 결과 보고 지연"));
  click(selfOpt);
  const card = () => div.querySelector(".dc-dcard");
  expect(selfOpt.nextElementSibling).toBe(card()); // 누른 유형 바로 아래에 펼침
  const [from, actual] = card().querySelectorAll('input[type="date"]');
  setVal(from, "2027-02-05");
  setVal(actual, "2027-02-20");
  expect(card().textContent).toContain("15일");
  expect(card().querySelector(".dc-tier tr.on").textContent).toContain("10일 이상 1개월 미만");
  expect(card().querySelector(".dc-kpi.amt b").textContent).toBe("100만원");
  setVal(actual, "2027-03-05"); // 1개월 경과
  expect(card().querySelector(".dc-kpi.amt b").textContent).toBe("200만원");
  click([...div.querySelectorAll(".dc-dlist .dc-dopt")].find((x) => x.textContent.includes("위험물안전관리자 선임신고 지연")));
  expect(div.querySelectorAll(".dc-dcard").length).toBe(1);
  const [f2, a2] = card().querySelectorAll('input[type="date"]');
  setVal(f2, "2027-01-10");
  setVal(a2, "2027-02-10");
  expect(card().textContent).toContain("31일");
  expect(card().querySelector(".dc-kpi.amt b").textContent).toBe("350만원");
  click([...card().querySelectorAll(".dc-chips button")].find((x) => x.textContent.includes("위험물안전관리자 선임신고")));
  expect(div.querySelector(".dc-title b").textContent).toBe("위험물안전관리자 선임신고");
  act(() => root.unmount());
});

test("34개 항목 모두 — 기한이 나오고 화면에 계산 기호·§ 표기 없음", () => {
  const { div, root } = mount(<DateCalc />);
  const names = [...div.querySelectorAll(".dc-list .dc-row b")].map((x) => x.textContent);
  expect(names.length).toBe(34);
  for (const n of names) {
    click([...div.querySelectorAll(".dc-list .dc-row")].find((x) => x.querySelector("b").textContent === n));
    setVal(div.querySelector('.dc-in input[type="date"]'), "2027-03-02");
    expect(div.querySelector(".dc-date b")).not.toBeNull();
    const txt = div.textContent.split("관련 해석례")[0];
    if (/\bP\d+\b|\bMB\b|§/.test(txt)) throw new Error(`${n}: ${txt.match(/.{0,40}(\bP\d+\b|\bMB\b|§).{0,40}/)[0]}`);
    expect(div.querySelector(".dc-sec .dc-b").textContent).toMatch(/^(과태료|벌금)$/);
    expect(div.querySelector(".dc-date span").textContent).toBe("만료일");
    expect(div.querySelector(".dc-detail").textContent.split("근거 조문")[0]).not.toMatch(/니다/); // 개조식(조문·해석례 원문 제외)
    click(btn(div, "← 목록"));
  }
  act(() => root.unmount());
});

test("보조 계산기 — 관리자 모드에서만 민원 날짜계산기 하위 탭", () => {
  const a = mount(<Tools />);
  expect(a.div.textContent).not.toContain("민원 날짜계산기");
  act(() => a.root.unmount());
  const b = mount(<Tools adminMode />);
  expect(b.div.textContent).toContain("민원 날짜계산기");
  act(() => b.root.unmount());
});
