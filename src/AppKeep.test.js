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

// (v2.38.27) 탭 「초기화」 뒤 앱을 닫았다 다시 열어도 「초기화」가 되살아나지 않음
// (점검 등은 다시 그려질 때 빈 서식을 기기에 저장 — 그 저장값을 「입력함」으로 보지 않음)
const resetVia = async (div, name) => {
  await click(cell(div, name).querySelector(".tab-rst"));
  const dlg = document.querySelector('[role="dialog"][aria-label="초기화 확인"]');
  await click([...dlg.querySelectorAll("button")].find((b) => b.textContent === "초기화"));
  await act(async () => {});
};
const SEED = {
  점검: ["hfls_report_v1", { name: "가나빌딩" }],
  건축물대장: ["hfls_bld_v1", { q: "안동시 강남로 3" }],
  "보조 계산기": ["hfls_tools_v1", { sub: "occ", occ: { kind: "etc", area: "300" } }],
};
for (const [name, [key, val]] of Object.entries(SEED)) {
  test(`「${name}」 초기화 → 그 탭을 다시 열고 앱을 닫았다 열어도 「초기화」 없음`, async () => {
    localStorage.setItem(key, JSON.stringify(val));
    let { div, root } = await mount();
    expect(cell(div, name).querySelector(".tab-rst")).not.toBeNull();
    await resetVia(div, name);
    expect(cell(div, name).querySelector(".tab-rst")).toBeNull();
    await click(cell(div, name).firstChild); // 다시 그려지며 빈 서식 저장
    await act(async () => {});
    act(() => root.unmount());
    sessionStorage.removeItem("hfls_dirty_v1"); // 앱을 닫았다 다시 엶
    ({ div, root } = await mount());
    expect(cell(div, name).querySelector(".tab-rst")).toBeNull();
    for (const k of ["신축 건축물", "기존 건축물", "건축물대장", "보조 계산기", "현장 확인", "기타 자료", "점검"]) {
      if (cell(div, k)) expect(cell(div, k).querySelector(".tab-rst")).toBeNull();
    }
    act(() => root.unmount());
  });
}

test("예전 판에서 넘어와 「입력함」 기록이 없으면 저장된 점검 자료로 「초기화」를 보여 줌", async () => {
  localStorage.setItem("hfls_report_v1", JSON.stringify({ name: "가나빌딩" }));
  const { div, root } = await mount();
  expect(cell(div, "점검").querySelector(".tab-rst")).not.toBeNull();
  act(() => root.unmount());
});
