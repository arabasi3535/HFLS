// (v2.38.41) 앱 전체에서 — 관리자 › 보조 계산기 › 민원 날짜계산기, 맨 처음 넣은 날짜가 바로 반영되는지(「초기화」 표시가 처음 생기는 순간 포함)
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
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
const typeDate = async (el, v) =>
  act(async () => {
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });

test("맨 처음 넣은 기준일이 바로 반영됨(초기화 표시가 처음 생겨도)", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<App />));
  await flush();
  await click(div.querySelector(".admin-btn"));
  await flush();
  const cell = () => [...div.querySelectorAll(".tabs .tab-cell")].find((c) => c.firstChild.textContent.trim() === "보조 계산기");
  await click(cell().firstChild);
  await flush();
  await click([...div.querySelectorAll(".tl-tabs button")].find((b) => b.textContent === "민원 날짜계산기"));
  await flush();
  const dds = () => [...div.querySelectorAll(".dcx-dd")];
  await click(dds()[0].querySelector(".dcx-dd-btn"));
  await click([...dds()[0].querySelectorAll(".dcx-dd-list button")].find((x) => x.textContent === "소방안전관리자"));
  await flush();
  const step = (k) => [...div.querySelectorAll(".dcx-step")].find((x) => x.querySelector(".dcx-step-k").textContent === k);
  const work = step("업무");
  if (work.querySelector(".dcx-dd-btn")) {
    await click(work.querySelector(".dcx-dd-btn"));
    await click(step("업무").querySelector(".dcx-dd-list button"));
  } else await click(work.querySelector('[role="radio"]'));
  await flush();
  const radios = div.querySelectorAll('.dcx-opts [role="radio"]');
  if (radios.length) await click(radios[0]);
  await flush();
  expect(cell().textContent).not.toContain("초기화");
  const base = () => div.querySelector('input[data-date][aria-label="기준일"]');
  expect(base()).not.toBeNull();
  await typeDate(base(), "2026-12-01");
  await flush();
  expect(base().value).toBe("2026-12-01");
  expect(div.querySelector(".dcx-stages .dcx-panel")).not.toBeNull();
  expect(cell().textContent).toContain("초기화");
  // (v2.38.42) 앱 안 달력 — 📅을 눌러 날짜를 누르면 처음부터 바로 반영
  const next = () => [...div.querySelectorAll(".dcx-dates .di")][1];
  await click(next().querySelector(".di-btn"));
  const day = [...div.querySelectorAll(".di-cal .di-day")].find((b) => b.textContent === "5");
  await click(day);
  await flush();
  expect(next().querySelector("input").value).toMatch(/^\d{4}-\d{2}-05$/);
  expect(div.querySelector(".di-cal")).toBeNull();
  expect(div.querySelectorAll(".dcx-stages .dcx-panel").length).toBeGreaterThan(1);
  act(() => root.unmount());
});
