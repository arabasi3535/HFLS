// (v2.38.25) 앱 전체 — 입력한 탭만 이름 아래 「초기화」, 누르면 확인 창 → 그 탭만 비움 / 제목 → 새로고침·전체 초기화 고르기
import { createRoot } from "react-dom/client";
import { act } from "react";
import App from "./App";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("hfls_gov_v1", JSON.stringify({ pw: "x", token: "t" }));
  sessionStorage.setItem("hfls_gov_in", "1");
  global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) }));
});

async function mount() {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<App />));
  await act(async () => {});
  return { div, root };
}
const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const cell = (div, name) => [...div.querySelectorAll(".tabs .tab-cell")].find((c) => c.firstChild.textContent.trim() === name);

test("신축 건축물에 입력하면 그 탭 이름 아래에만 「초기화」, 확인 창에서 초기화하면 사라짐", async () => {
  localStorage.setItem("hfls_new_v3", JSON.stringify({ name: "가나빌딩" }));
  const { div, root } = await mount();
  expect(div.querySelector(".gov-gate")).toBeNull();
  expect(cell(div, "신축 건축물").querySelector(".tab-rst")).not.toBeNull();
  expect(cell(div, "기존 건축물").querySelector(".tab-rst")).toBeNull();
  await click(cell(div, "신축 건축물").querySelector(".tab-rst"));
  const dlg = document.querySelector('[role="dialog"][aria-label="초기화 확인"]');
  expect(dlg.textContent).toContain("「신축 건축물」 탭을 초기화할까요?");
  await click([...dlg.querySelectorAll("button")].find((b) => b.textContent === "초기화"));
  await act(async () => {});
  expect(document.querySelector('[role="dialog"][aria-label="초기화 확인"]')).toBeNull();
  expect(cell(div, "신축 건축물").querySelector(".tab-rst")).toBeNull();
  expect(JSON.parse(localStorage.getItem("hfls_new_v3")).name).toBe("");
  act(() => root.unmount());
});

test("제목을 누르면 「새로고침」·「전체 초기화」·「취소」 고르는 창", async () => {
  const { div, root } = await mount();
  await click(div.querySelector(".home-link"));
  const dlg = document.querySelector('[role="dialog"][aria-label="처음 화면으로"]');
  expect(dlg).not.toBeNull();
  const names = [...dlg.querySelectorAll("button")].map((b) => (b.querySelector("b") || b).textContent.trim());
  expect(names).toEqual(["새로고침", "전체 초기화", "취소"]);
  await click([...dlg.querySelectorAll("button")].find((b) => b.textContent === "취소"));
  expect(document.querySelector('[role="dialog"][aria-label="처음 화면으로"]')).toBeNull();
  act(() => root.unmount());
});

test("보조 계산기에 입력 → 다른 탭에 다녀와도 그대로, 이름 아래 「초기화」", async () => {
  const { div, root } = await mount();
  await click(cell(div, "보조 계산기").firstChild);
  for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 20)));
  const pane = () => div.querySelector(".tab-pane:not(.tab-pane-off) .tools");
  const inp = pane().querySelector("input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(inp, "123");
  await act(async () => inp.dispatchEvent(new Event("input", { bubbles: true })));
  expect(cell(div, "보조 계산기").querySelector(".tab-rst")).not.toBeNull();
  await click(cell(div, "신축 건축물").firstChild);
  expect(div.querySelector(".tab-pane:not(.tab-pane-off) .tools")).toBeNull();
  await click(cell(div, "보조 계산기").firstChild);
  expect(pane().querySelector("input").value).toBe("123");
  act(() => root.unmount());
});

// (v2.38.26) 맨 위 탭 줄은 머리글 밖 고정 줄(.tabs-wrap), 「초기화」는 그 줄에만
test("맨 위 탭 줄은 고정 줄로 분리되고, 화면 안에는 「초기화」 단추가 없음", async () => {
  localStorage.setItem("hfls_new_v3", JSON.stringify({ name: "가나빌딩" }));
  const { div, root } = await mount();
  const wrap = div.querySelector(".tabs-wrap");
  expect(wrap).not.toBeNull();
  expect(wrap.querySelector("nav.tabs")).not.toBeNull();
  expect(div.querySelector("header .tabs")).toBeNull();
  expect(document.documentElement.style.getPropertyValue("--nav-h")).toMatch(/px$/);
  const inner = (sel) => [...div.querySelectorAll(`${sel} button`)].filter((b) => /초기화/.test(b.textContent));
  expect(inner(".main")).toEqual([]);
  for (const name of ["기존 건축물", "건축물대장", "보조 계산기", "기타 자료"]) {
    await click(cell(div, name).firstChild);
    expect(inner(".main")).toEqual([]);
  }
  expect(wrap.querySelectorAll(".tab-rst").length).toBe(1);
  act(() => root.unmount());
});
