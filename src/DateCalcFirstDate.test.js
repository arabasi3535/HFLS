// (v2.38.41·42) 앱 전체에서 — 관리자 › 보조 계산기 › 민원 날짜계산기, 맨 처음 넣은 날짜가 바로 반영되는지(「초기화」 표시가 처음 생기는 순간 포함)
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
  const base = () => div.querySelector('input.di-in[aria-label="기준일"]');
  expect(base()).not.toBeNull();
  await typeDate(base(), "2026-12-01");
  await flush();
  expect(base().value).toBe("2026-12-01");
  expect(div.querySelector(".dcx-stages .dcx-panel")).not.toBeNull();
  expect(cell().textContent).toContain("초기화");
  // (v2.38.42) 휴대폰 기본 날짜 창 대신 앱 안 달력 — 첫 번째 누름에 바로 반영(확인 단추 없음)
  await click(base().parentNode.querySelector(".di-cal"));
  expect(document.querySelector(".di-pop")).not.toBeNull();
  await click(document.querySelector('.di-pop button[data-date="2026-12-03"]'));
  await flush();
  expect(document.querySelector(".di-pop")).toBeNull();
  expect(base().value).toBe("2026-12-03");
  // 숫자 8자리 직접 입력도 바로 반영
  const next = () => [...div.querySelectorAll(".dcx-dates input.di-in")][1];
  await typeDate(next(), "20261205");
  await flush();
  expect(next().value).toBe("2026-12-05");
  expect(div.querySelectorAll(".dcx-stages .dcx-panel").length).toBeGreaterThan(1);
  act(() => root.unmount());
});
