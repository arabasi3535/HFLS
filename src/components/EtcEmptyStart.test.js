// (v2.38.24) 기타 자료 — 위험물시설 기준·용어 정의·법령 연혁은 빈 칸, 법령 자료·해설서·매뉴얼·논문·관련 사이트는 접힌 채로 시작
import { createRoot } from "react-dom/client";
import { act } from "react";
import HazTab from "./HazTab";
import DefsTab from "./DefsTab";
import LawTab from "./LawTab";
import LawHistTab from "./LawHistTab";
import LawTimelineTab from "./LawTimelineTab";
import PaperTab from "./PaperTab";
import { GuideTab, SiteTab } from "./RefLinksTab";
import { LAW_GROUPS } from "../law/lawlinks";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

const HAZ = [{ no: 4, title: "제조소의 위치·구조 및 설비의 기준", rev: "2026. 12. 3.", c: [{ id: "b4-Ⅰ", m: "Ⅰ.", h: "안전거리", c: [] }] }];
let calls = [];
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  global.fetch = jest.fn((url) => {
    calls.push(String(url));
    const body = String(url).includes("/docs/haz/") ? HAZ : String(url).includes("list=1") ? { ok: true, versions: [{ eff: "20200101", pub: "20191231", name: "소방시설법", kind: "법률", no: "1", why: "일부개정" }, { eff: "20210101", pub: "20201231", name: "소방시설법", kind: "법률", no: "2", why: "일부개정" }] } : { ok: false };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
});

async function mount(el) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(el));
  await act(async () => {});
  return { div, root };
}
const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const btn = (root, text) => [...root.querySelectorAll("button")].find((x) => x.textContent.trim().startsWith(text));
const setSel = async (s, v) => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, v);
  await act(async () => s.dispatchEvent(new Event("change", { bubbles: true })));
};
const setVal = async (el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  await act(async () => el.dispatchEvent(new Event("input", { bubbles: true })));
};
const folds = (div) => [...div.querySelectorAll("details.pp-sec.lw-sec")];

test("위험물시설 기준 — 빈 칸으로 시작(예전에 저장된 선택은 지움), 고르면 별표 표시", async () => {
  localStorage.setItem("hfls_haz_no", "7");
  const { div, root } = await mount(<HazTab />);
  const sel = div.querySelector('select[aria-label="위험물시설 선택"]');
  expect(sel.value).toBe("");
  expect(div.querySelector(".hz-doc")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toContain("위험물시설");
  expect(localStorage.getItem("hfls_haz_no")).toBeNull();
  await setSel(sel, "4");
  expect(div.querySelector(".hz-doc")).not.toBeNull();
  expect(div.querySelector(".dcx-wait")).toBeNull();
  expect(sessionStorage.getItem("hfls_haz_no")).toBe("4");
  act(() => root.unmount());
});

test("용어 정의 — 「전체」도 고르지 않은 채 목록 숨김, 분류를 누르거나 검색하면 표시", async () => {
  localStorage.setItem("hfls_defs_v2", JSON.stringify({ at: Date.now(), date: "20261201", misses: [], list: [{ term: "무창층", text: "무창층이란 …", group: "소방시설법", fam: "소방시설법", src: "소방시설법 시행령 제2조" }] }));
  const { div, root } = await mount(<DefsTab />);
  expect(div.querySelector(".df-groups button.on")).toBeNull();
  expect(div.querySelectorAll(".df-it").length).toBe(0);
  expect(div.querySelector(".dcx-wait")).not.toBeNull();
  await click(btn(div, "전체"));
  expect(div.querySelectorAll(".df-it").length).toBeGreaterThan(0);
  await click(btn(div, "전체"));
  expect(div.querySelectorAll(".df-it").length).toBe(0);
  await setVal(div.querySelector('input[aria-label="용어 검색"]'), "무창층");
  expect(div.querySelectorAll(".df-it").length).toBeGreaterThan(0);
  act(() => root.unmount());
});

test("법령 자료 — 법령 묶음 모두 접힘, 검색하면 맞는 묶음 펼침", async () => {
  const { div, root } = await mount(<LawTab />);
  const d = folds(div);
  expect(d.length).toBeGreaterThanOrEqual(LAW_GROUPS.length);
  expect(d.every((x) => !x.open)).toBe(true);
  await setVal(div.querySelector('input[aria-label="법령 검색"]'), "방염");
  expect(folds(div).length).toBeGreaterThan(0);
  expect(folds(div).every((x) => x.open)).toBe(true);
  act(() => root.unmount());
});

test("해설서·매뉴얼·관련 사이트·논문 자료 — 같은 접는 모양, 처음엔 모두 접힘", async () => {
  for (const El of [GuideTab, SiteTab, PaperTab]) {
    const { div, root } = await mount(<El />);
    const d = folds(div);
    expect(d.length).toBeGreaterThan(0);
    expect(d.every((x) => !x.open)).toBe(true);
    expect(div.querySelector("section.pp-sec h4")).toBeNull();
    act(() => root.unmount());
  }
  const { div, root } = await mount(<PaperTab />);
  await setVal(div.querySelector('input[aria-label="논문 검색"]'), "소방");
  expect(folds(div).every((x) => x.open)).toBe(true);
  act(() => root.unmount());
});

test("연혁법 찾기 — 법령/화재안전기준·법령·종류 모두 빈 칸, 고른 만큼 다음 칸", async () => {
  const { div, root } = await mount(<LawHistTab />);
  expect(div.querySelector(".lh-mode button.on")).toBeNull();
  expect(div.querySelector('select[aria-label="법령"]')).toBeNull();
  expect(div.querySelector(".lh-date")).toBeNull();
  expect(div.querySelector(".dcx-wait")).not.toBeNull();
  await click(btn(div, "법령"));
  const fam = div.querySelector('select[aria-label="법령"]');
  expect(fam.value).toBe("");
  expect(div.querySelector('[aria-label="종류"] button.on')).toBeNull();
  expect(btn(div, "조회").disabled).toBe(true);
  await setSel(fam, "fire");
  await click(btn(div, "법률"));
  expect(btn(div, "조회").disabled).toBe(false);
  await click(btn(div, "초기화"));
  expect(div.querySelector(".lh-mode button.on")).toBeNull();
  expect(div.querySelector('select[aria-label="법령"]')).toBeNull();
  await click(btn(div, "화재안전기준"));
  expect(div.querySelector('select[aria-label="설비(화재안전기준)"]').value).toBe("");
  act(() => root.unmount());
});

test("개정 연혁 — 법률이 골라져 있지 않고 누를 때만 목록을 불러옴", async () => {
  const { div, root } = await mount(<LawTimelineTab />);
  expect(div.querySelector(".lt-kinds button.on")).toBeNull();
  expect(div.querySelector(".lt-list")).toBeNull();
  expect(calls.some((u) => u.includes("list=1"))).toBe(false);
  await click(btn(div.querySelector(".lt-kinds"), "법률"));
  await act(async () => {});
  expect(calls.some((u) => u.includes("kind=law"))).toBe(true);
  expect(div.querySelectorAll(".lt-row").length).toBeGreaterThan(0);
  await click(btn(div.querySelector(".lt-kinds"), "화재안전기준"));
  expect(div.querySelector('select[aria-label="화재안전기준 설비"]').value).toBe("");
  expect(div.querySelector(".lt-list")).toBeNull();
  act(() => root.unmount());
});
