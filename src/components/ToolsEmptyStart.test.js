// (v2.86.2) 보조 계산기 — 수용인원·특수가연물은 고르지 않은 채 시작, 날짜계산기 탭은 소화펌프 앞, 방식 비교 도구는 회색 예시
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";
import CombustibleCalc from "./CombustibleCalc";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};

function mount(el) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(el));
  return { div, root };
}
const click = (el) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const btn = (root, text) => [...root.querySelectorAll("button")].find((x) => x.textContent.includes(text));
const setSel = (s, v) => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, v);
  act(() => s.dispatchEvent(new Event("change", { bubbles: true })));
};
const setVal = (el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  act(() => el.dispatchEvent(new Event("input", { bubbles: true })));
};
beforeEach(() => localStorage.clear());

test("탭 순서 — 민원 날짜계산기가 소화펌프 용량 산정 바로 앞(관리자 모드), 일반 모드엔 없음", () => {
  const a = mount(<Tools adminMode />);
  const tabs = [...a.div.querySelectorAll(".tl-tabs button")].map((x) => x.textContent);
  expect(tabs.slice(-2)).toEqual(["민원 날짜계산기", "소화펌프 용량 산정"]);
  act(() => a.root.unmount());
  const b = mount(<Tools />);
  expect([...b.div.querySelectorAll(".tl-tabs button")].map((x) => x.textContent)).not.toContain("민원 날짜계산기");
  act(() => b.root.unmount());
});

test("수용인원 산정 — 산정 구분 없이 시작, 고르면 입력칸·결과", () => {
  const { div, root } = mount(<Tools />);
  click(btn(div.querySelector(".tl-tabs"), "수용인원 산정"));
  const s = div.querySelector(".tl-body select");
  expect(s.value).toBe("");
  expect(div.querySelector(".dcx-wait").textContent).toBe("산정 구분 선택 시 다음 단계 표시");
  expect(div.querySelector(".tl-result")).toBeNull();
  setSel(s, "etc");
  expect(div.querySelector(".dcx-wait")).toBeNull();
  setVal(div.querySelector(".w-grid2 input"), "300");
  expect(div.querySelector(".tl-big b").textContent).toBe("100");
  expect([...div.querySelectorAll("button")].some((x) => /초기화/.test(x.textContent))).toBe(false); // (v2.38.26) 화면 안 「초기화」 없음 — 맨 위 탭 줄에서만
  act(() => root.unmount());
});

test("특수가연물 — 용도 없이 시작, 고르면 품명 입력(화면 안 초기화 없음)", () => {
  let st = {};
  const setSt = (v) => {
    st = v;
    act(() => r.root.render(<CombustibleCalc st={st} setSt={setSt} />));
  };
  const r = mount(<CombustibleCalc st={st} setSt={setSt} />);
  const s = r.div.querySelector(".cb-opt select");
  expect(s.value).toBe("");
  expect(r.div.querySelector(".dcx-wait").textContent).toBe("용도 선택 시 다음 단계 표시");
  expect(r.div.querySelector(".hz-row")).toBeNull();
  setSel(s, "factory");
  expect(r.div.querySelector(".hz-row")).not.toBeNull();
  expect([...r.div.querySelectorAll("button")].some((x) => /초기화/.test(x.textContent))).toBe(false); // (v2.38.26) 화면 안 「초기화」 없음 — 맨 위 탭 줄에서만
  act(() => r.root.unmount());
});

test("방식 비교 도구 — 빈 칸 + 회색 예시, 예시 값으로 흐리게, 입력하면 실제 값", () => {
  const { div, root } = mount(<DateCalc />);
  click(btn(div.querySelector(".dc-tabs"), "계산 원칙"));
  const card = div.querySelector(".dcx-cmp-card");
  const [dateIn, nIn] = card.querySelectorAll(".dcx-cmp-in input");
  expect(dateIn.value).toBe("");
  expect(nIn.value).toBe("");
  expect(nIn.placeholder).toBe("10");
  expect(card.querySelector(".dcx-ph").textContent).toBe("2027. 1. 29.");
  expect(card.className).toContain("ex");
  expect(card.querySelector(".dcx-ex-note")).not.toBeNull();
  expect(card.querySelector(".dcx-cmp tr").textContent).toContain("2027. 2. 10.");
  setVal(dateIn, "2027-03-02");
  setVal(nIn, "3");
  expect(card.className).not.toContain(" ex");
  expect(card.querySelector(".dcx-ph")).toBeNull();
  expect(card.querySelector(".dcx-cmp tr").textContent).toContain("2027. 3. 5.");
  act(() => root.unmount());
});

// (v2.38.20) 예전 판이 저장해 둔 「공장」·「그 밖의」 선택이 앱을 새로 열 때 다시 채워지지 않음
test("앱을 새로 열면 저장된 특수가연물 용도·수용인원 산정 구분을 비우고 시작, 같은 창에서는 그대로", () => {
  sessionStorage.clear();
  localStorage.setItem("hfls_tools_v1", JSON.stringify({ sub: "cb", cb: { use: "factory" }, occ: { type: "etc" } }));
  const a = mount(<Tools />);
  expect(a.div.querySelector(".cb-opt select").value).toBe("");
  act(() => a.root.unmount());
  // 같은 창에서 다시 고르고 탭을 옮겼다 오면 고른 값 유지
  localStorage.setItem("hfls_tools_v1", JSON.stringify({ sub: "cb", cb: { use: "warehouse" } }));
  const b = mount(<Tools />);
  expect(b.div.querySelector(".cb-opt select").value).toBe("warehouse");
  act(() => b.root.unmount());
});

test("방식 비교 도구 — 기준일 칸이 앱 공통 점선 상자(.empty) 안에 들어가지 않음", async () => {
  const { div, root } = mount(<DateCalc />);
  const btns = [...div.querySelectorAll("button")];
  const tab = btns.find((x) => x.textContent.trim() === "계산 원칙");
  if (tab) click(tab);
  const wrap = div.querySelector(".dcx-ph-wrap");
  expect(wrap).not.toBeNull();
  expect(wrap.classList.contains("empty")).toBe(false);
  expect(wrap.classList.contains("is-blank")).toBe(true);
  expect(div.querySelector(".dcx-cmp-in .empty")).toBeNull();
  act(() => root.unmount());
});
