// (v2.76.0) 민원 날짜계산기 화면 — 맨 위 경고, 항목 열기, 달력·과태료·근거 표시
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

test("맨 위 참고용 경고 · 항목 열면 만료일·달력·과태료·원문 보기", () => {
  const { div, root } = mount(<DateCalc />);
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  setVal(div.querySelector(".dc-search"), "HW-071");
  const rows = div.querySelectorAll(".dc-row");
  expect(rows.length).toBe(1);
  click(rows[0]);
  setVal(div.querySelector('.dc-in input[type="date"]'), "2026-12-18");
  expect(div.querySelector(".dc-date b").textContent).toContain("2027-01-04(월)");
  expect(div.querySelectorAll(".dc-cell.count").length).toBe(14);
  expect(div.querySelectorAll(".dc-cell.ext").length).toBe(3);
  expect(div.querySelector(".dc-disc").textContent).toContain("업무 참고용");
  expect(div.querySelectorAll(".dc-fine").length).toBeGreaterThan(0);
  expect(div.querySelector('a[href*="law.go.kr"]')).not.toBeNull();
  // 과태료 — 기한 2027-01-04, 2027-04-04 이행 → 3개월 이상
  const actual = div.querySelector('.dc-fine input[type="date"]');
  setVal(actual, "2027-04-04");
  expect(div.querySelector(".dc-fine-r").textContent).toContain("200만원");
  act(() => root.unmount());
});

test("시간 단위 항목은 접수 시각 칸과 날마다 근무시간", () => {
  const { div, root } = mount(<DateCalc />);
  setVal(div.querySelector(".dc-search"), "WH-15");
  click(div.querySelector(".dc-row"));
  expect(div.querySelector('input[type="time"]')).not.toBeNull();
  setVal(div.querySelector('.dc-in input[type="date"]'), "2027-02-05");
  setVal(div.querySelector('input[type="time"]'), "10:00");
  expect(div.querySelector(".dc-date b").textContent).toContain("2027-02-15(월) 10:00");
  expect(div.querySelector(".dc-sum").textContent).toContain("근무시간 32시간");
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
