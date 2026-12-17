// (v2.38.25) 탭을 옮겨도 입력 유지 · 탭별 초기화 · 전체 초기화
import { createRoot } from "react-dom/client";
import { act } from "react";
import EtcTab from "./EtcTab";
import { Pane, usePanelActive } from "../lib/panel";
import { clearTab, clearAll, hasInput, isEdit, loadDirty, saveDirty, DIRTY_KEY } from "../lib/tabReset";
import { EMPTY } from "./Wizard";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

const HAZ = [{ no: 4, title: "제조소의 위치·구조 및 설비의 기준", rev: "2026. 12. 3.", c: [{ id: "b4-Ⅰ", m: "Ⅰ.", h: "안전거리", c: [] }] }];
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  global.fetch = jest.fn((url) => {
    const body = String(url).includes("/docs/haz/") ? HAZ : { ok: false };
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
const tab = (div, text) => [...div.querySelectorAll(".grp-tabs button")].find((x) => x.textContent.trim() === text);
const setSel = async (s, v) => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, v);
  await act(async () => s.dispatchEvent(new Event("change", { bubbles: true })));
};
const visible = (div) => div.querySelector(".tab-pane:not(.tab-pane-off)");

test("기타 자료: 다른 하위 탭에 다녀와도 위험물시설 선택이 남고, 「위험물시설 선택」을 고르면 다시 빈 화면", async () => {
  localStorage.setItem("hfls_etc_sub", "haz");
  const { div, root } = await mount(<EtcTab onGo={() => {}} />);
  await setSel(div.querySelector('select[aria-label="위험물시설 선택"]'), "4");
  expect(div.querySelector(".hz-doc")).not.toBeNull();
  await click(tab(div, "용어 정의"));
  expect(visible(div).querySelector(".hz-doc")).toBeNull(); // 감춰짐
  await click(tab(div, "위험물시설 기준"));
  const sel = visible(div).querySelector('select[aria-label="위험물시설 선택"]');
  expect(sel.value).toBe("4"); // 그대로
  await setSel(sel, "");
  expect(visible(div).querySelector(".hz-doc")).toBeNull();
  expect(visible(div).querySelector(".dcx-wait")).not.toBeNull();
  act(() => root.unmount());
});

test("감춰진 틀 안은 「보이지 않음」으로 알림(뒤로가기·영상·카메라가 쓰는 값)", async () => {
  const seen = [];
  const Probe = ({ id }) => {
    seen.push([id, usePanelActive()]);
    return null;
  };
  const { root } = await mount(
    <>
      <Pane show>
        <Probe id="a" />
        <Pane show={false}>
          <Probe id="b" />
        </Pane>
      </Pane>
      <Pane show={false}>
        <Pane show>
          <Probe id="c" />
        </Pane>
      </Pane>
    </>
  );
  expect(Object.fromEntries(seen)).toEqual({ a: true, b: false, c: false });
  act(() => root.unmount());
});

test("탭별 초기화는 그 탭 저장값만, 전체 초기화는 입력만 지우고 로그인·기록 설정은 남김", () => {
  const keep = { hfls_gov_v1: "g", hfls_admin_keep_v1: "a", "hfls:notice": "n", "hfls:field:inspector": "i", hfls_defs_v2: "d" };
  const inputs = { hfls_new_v3: "1", hfls_exist_v3: "1", hfls_sel_v3: "1", hfls_bld_v1: "1", hfls_tools_v1: "1", hfls_etc_sub: "qa", hfls_qa_q: "q", hfls_mu_v1: "1", hfls_report_v1: "1", hfls_site_sub: "kfi" };
  Object.entries({ ...keep, ...inputs }).forEach(([k, v]) => localStorage.setItem(k, v));
  sessionStorage.setItem("hfls_haz_no", "4");
  clearTab("tools", localStorage, sessionStorage);
  expect(localStorage.getItem("hfls_tools_v1")).toBeNull();
  expect(localStorage.getItem("hfls_bld_v1")).toBe("1");
  clearTab("etc", localStorage, sessionStorage);
  expect(localStorage.getItem("hfls_qa_q")).toBeNull();
  expect(sessionStorage.getItem("hfls_haz_no")).toBeNull();
  clearAll(localStorage, sessionStorage);
  Object.keys(inputs).forEach((k) => expect(localStorage.getItem(k)).toBeNull());
  Object.entries(keep).forEach(([k, v]) => expect(localStorage.getItem(k)).toBe(v));
});

test("신축·기존 입력 여부 — 빈 서식과 같으면 입력 없음", () => {
  expect(hasInput(EMPTY, EMPTY)).toBe(false);
  expect(hasInput({ ...EMPTY, floors: [], f: {} }, EMPTY)).toBe(false);
  expect(hasInput({ ...EMPTY, use: "office" }, EMPTY)).toBe(true);
  expect(hasInput({ ...EMPTY, name: "가나빌딩" }, EMPTY)).toBe(true);
});

test("입력으로 보는 동작 — 글자·선택 칸, 켜고 끄는 단추 / 하위 탭 단추는 아님", () => {
  document.body.innerHTML = '<input id="i"><button id="t" role="tab">탭</button><button id="p" aria-pressed="false">법령</button>';
  const at = (id, type) => ({ type, target: document.getElementById(id) });
  expect(isEdit(at("i", "input"))).toBe(true);
  expect(isEdit(at("p", "click"))).toBe(true);
  expect(isEdit(at("t", "click"))).toBe(false);
});

test("입력한 흔적 — 기기에 남는 탭은 localStorage, 기타 자료·현장 확인은 이번에 연 동안만", () => {
  saveDirty({ tools: true, etc: true }, localStorage, sessionStorage);
  expect(JSON.parse(localStorage.getItem(DIRTY_KEY))).toEqual({ tools: true });
  expect(JSON.parse(sessionStorage.getItem(DIRTY_KEY))).toEqual({ etc: true });
  sessionStorage.clear(); // 앱을 새로 엶
  const d = loadDirty(localStorage, sessionStorage);
  expect(d.tools).toBe(true);
  expect(d.etc).toBe(false);
  localStorage.setItem("hfls_mu_v1", "{}"); // (v2.38.27) 「입력함」 기록이 있으면 저장된 빈 서식은 입력으로 보지 않음
  expect(loadDirty(localStorage, sessionStorage).inspect).toBe(false);
  localStorage.removeItem(DIRTY_KEY); // 기록이 없는 예전 판에서 넘어올 때만 저장된 점검표를 입력으로 봄
  expect(loadDirty(localStorage, sessionStorage).inspect).toBe(true);
});
