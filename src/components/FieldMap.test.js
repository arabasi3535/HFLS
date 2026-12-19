// (v2.38.37) 현장 확인 — 소재지를 지도에서 넣기 · 저장된 검사의 「📍」로 소재지 부근 지도
import fs from "fs";
import path from "path";
import { createRoot } from "react-dom/client";
import { act } from "react";
import FieldTab from "./FieldTab";

const mockDb = new Map();
jest.mock("../lib/fieldStore", () => ({
  newId: () => `id${Math.random().toString(36).slice(2, 8)}`,
  listInsp: async () => [...mockDb.values()].sort((a, b) => b.at - a.at),
  getInsp: async (id) => (mockDb.has(id) ? { ...mockDb.get(id) } : null),
  saveInsp: async (i) => mockDb.set(i.id, { ...i }),
  deleteInsp: async (i) => mockDb.delete(i.id),
  putPhoto: async () => {},
  getPhotoRec: async () => null,
  delPhotos: async () => {},
  getPhoto: async () => null,
  shrink: async (f) => f,
  exportAll: async () => new Blob([]),
  importAll: async () => 0,
}));
const mockShown = [];
jest.mock("./BldMap", () => ({
  __esModule: true,
  default: function FakeMap(p) {
    const React = require("react");
    const [ask, setAsk] = React.useState(null);
    mockShown.push({ center: p.center, askQ: p.askQ, goLabel: p.goLabel, pickable: !!p.onFind });
    return (
      <div className="fake-map">
        {p.onFind && (
          <button type="button" data-testid="fake-tap" onClick={async () => setAsk(await p.onFind(128.7294123, 36.5684456))}>
            지도
          </button>
        )}
        {ask && ask.pick && (
          <button type="button" data-testid="fake-go" onClick={() => p.onChoose(ask.pick, { lat: 36.568446, lng: 128.729412 })}>
            {p.goLabel}
          </button>
        )}
        <button type="button" data-testid="fake-close" onClick={p.onClose}>
          닫기
        </button>
      </div>
    );
  },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
let calls = [];
let pickBd = "";
let bldRes = {};
beforeEach(() => {
  pickBd = "";
  bldRes = {};
  mockDb.clear();
  mockShown.length = 0;
  calls = [];
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const u = new URL(String(url), "https://x");
    calls.push(u);
    const op = u.searchParams.get("op");
    const body =
      op === "vw"
        ? { ok: true, ready: true, tile: "https://api.vworld.kr/req/wmts/1.0.0/K/{layer}/{z}/{y}/{x}.{ext}" }
        : op === "pnu"
        ? { ok: true, pick: { road: "경상북도 안동시 옥동로 1", jibun: "경상북도 안동시 옥동 123-4", bdNm: pickBd, sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "0123", ji: "0004" } }
        : op === "bld"
        ? bldRes
        : op === "geo"
        ? { ok: true, at: { lat: 36.5, lng: 128.7 }, shape: null }
        : {};
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
});

async function mount() {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<FieldTab />));
  await settle();
  return { div, root };
}
const settle = async () => {
  for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
};
const click = async (el) => {
  await act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await settle();
};
const btn = (root, text) => [...root.querySelectorAll("button")].find((x) => x.textContent.trim().includes(text));
const type = async (el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  await act(async () => el.dispatchEvent(new Event("input", { bubbles: true })));
};
const addrInput = (div) => [...div.querySelectorAll(".fd-form label")].find((l) => l.textContent.trim().startsWith("소재지")).querySelector("input");

test("새 검사: 소재지 옆 「🗺 지도」 → 건물 → 「넣기」로 소재지가 채워지고, 위치는 검사 기록(이 휴대폰)에만 저장", async () => {
  const { div, root } = await mount();
  await click(btn(div, "+ 새 검사"));
  await click(btn(div, "🗺 지도"));
  expect(mockShown[mockShown.length - 1]).toMatchObject({ askQ: "이 주소를 소재지로 넣을까요?", goLabel: "넣기", pickable: true });
  await click(div.querySelector("[data-testid=fake-tap]"));
  await click(div.querySelector("[data-testid=fake-go]"));
  expect(div.querySelector(".fake-map")).toBeNull();
  expect(addrInput(div).value).toBe("경상북도 안동시 옥동로 1");
  await type(div.querySelector(".fd-form input[aria-required]"), "가나빌딩");
  await click(btn(div, "검사 시작"));
  const rec = [...mockDb.values()][0];
  expect(rec).toMatchObject({ name: "가나빌딩", addr: "경상북도 안동시 옥동로 1", pos: { lat: 36.568446, lng: 128.729412 }, posAddr: "경상북도 안동시 옥동로 1" });
  // 기록 화면 머리 「📍 지도」 → 저장한 위치로 보기 전용 지도(주소 찾기 호출 없음)
  await click(btn(div, "📍 지도"));
  expect(document.querySelector('[role="dialog"][aria-label="소재지 지도"]')).not.toBeNull();
  expect(mockShown[mockShown.length - 1]).toMatchObject({ center: { lat: 36.568446, lng: 128.729412 }, pickable: false });
  expect(calls.some((u) => u.searchParams.get("op") === "geo")).toBe(false);
  act(() => root.unmount());
});

test("주소만 적은 검사: 목록의 「📍」 → 주소로 위치를 찾아 지도, 찾은 위치는 기록에 저장 / 소재지 없으면 「📍」 없음", async () => {
  mockDb.set("a", { id: "a", kind: "comp", name: "다라상가", addr: "안동시 강남로 3", at: 2, items: [] });
  mockDb.set("b", { id: "b", kind: "comp", name: "주소없음", addr: "", at: 1, items: [] });
  const { div, root } = await mount();
  const rows = [...div.querySelectorAll(".fd-row")];
  expect(rows[0].querySelector(".fd-row-map")).not.toBeNull();
  expect(rows[1].querySelector(".fd-row-map")).toBeNull();
  await click(rows[0].querySelector(".fd-row-map"));
  const geo = calls.find((u) => u.searchParams.get("op") === "geo");
  expect(geo.searchParams.get("q")).toBe("안동시 강남로 3");
  expect(mockShown[mockShown.length - 1]).toMatchObject({ center: { lat: 36.5, lng: 128.7 }, pickable: false });
  expect(mockDb.get("a")).toMatchObject({ pos: { lat: 36.5, lng: 128.7 }, posAddr: "안동시 강남로 3" });
  await click(div.querySelector("[data-testid=fake-close]"));
  expect(document.querySelector('[role="dialog"][aria-label="소재지 지도"]')).toBeNull();
  act(() => root.unmount());
});

test("일반용(/open)에서는 소재지 지도 기능을 감춤 — 지도 서버 호출은 공무원용 로그인 필요", () => {
  const src = fs.readFileSync(path.join(__dirname, "FieldTab.js"), "utf8");
  expect(src).toContain("const MAP_ON = !IS_PUBLIC;");
  expect((src.match(/\{MAP_ON && /g) || []).length).toBe(3); // 소재지 「🗺 지도」·목록 「📍」·기록 화면 「📍 지도」
});

const nameInput = (div) => div.querySelector(".fd-form input[aria-required]");

test("대상물명이 비어 있으면 지도에서 고른 건물명(도로명주소 건물명)을 넣음", async () => {
  pickBd = "옥동타워";
  const { div, root } = await mount();
  await click(btn(div, "+ 새 검사"));
  await click(btn(div, "🗺 지도"));
  await click(div.querySelector("[data-testid=fake-tap]"));
  await click(div.querySelector("[data-testid=fake-go]"));
  expect(nameInput(div).value).toBe("옥동타워");
  expect(calls.some((u) => u.searchParams.get("op") === "bld")).toBe(false); // 도로명 건물명이 있으면 대장 조회 안 함
  act(() => root.unmount());
});

test("대상물명이 이미 있으면 덮어쓰지 않고 대장 건물명을 「대상물명으로 바꾸기」로 제안", async () => {
  bldRes = { ok: true, titles: [{ mainAtch: "주건축물", bldNm: "다라프라자" }, { mainAtch: "부속건축물", bldNm: "창고" }] };
  const { div, root } = await mount();
  await click(btn(div, "+ 새 검사"));
  await type(nameInput(div), "가나상가");
  await click(btn(div, "🗺 지도"));
  await click(div.querySelector("[data-testid=fake-tap]"));
  await click(div.querySelector("[data-testid=fake-go]"));
  expect(nameInput(div).value).toBe("가나상가");
  expect(div.querySelector(".fd-name-sug").textContent).toContain("다라프라자");
  await click(btn(div, "대상물명으로 바꾸기"));
  expect(nameInput(div).value).toBe("다라프라자");
  expect(div.querySelector(".fd-name-sug")).toBeNull();
  act(() => root.unmount());
});
