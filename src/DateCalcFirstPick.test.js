// (v2.38.33) 앱 전체에서 — 관리자 › 보조 계산기 › 민원 날짜계산기, 맨 처음 분야를 고르면 바로 반영되는지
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
  localStorage.setItem("hfls_admin_keep_v1", JSON.stringify({ token: "at1.test", exp: 9e15 }));
  global.fetch = jest.fn(() => Promise.reject(new Error("offline")));
});

const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => {});
};

test("맨 처음 분야 선택이 바로 반영됨", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<App />));
  await flush();
  await click(div.querySelector(".admin-btn"));
  await flush();
  const cell = [...div.querySelectorAll(".tabs .tab-cell")].find((c) => c.firstChild.textContent.trim() === "보조 계산기");
  await click(cell.firstChild);
  await flush();
  await click([...div.querySelectorAll(".tl-tabs button")].find((b) => b.textContent === "민원 날짜계산기"));
  await flush();
  const dd = () => div.querySelector(".dcx-dd");
  expect(dd()).not.toBeNull();
  await click(dd().querySelector(".dcx-dd-btn"));
  await click([...dd().querySelectorAll(".dcx-dd-list button")].find((x) => x.textContent === "소방안전관리자"));
  await flush();
  expect(dd().querySelector(".dcx-dd-btn span").textContent).toBe("소방안전관리자");
  expect([...div.querySelectorAll(".dcx-step-k")].map((x) => x.textContent)).toContain("업무");
  // 처음 고른 것이 「보조 계산기」 입력 기록(초기화 단추)을 만들어도 그대로
  act(() => root.unmount());
});
