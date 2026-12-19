// (v2.38.35) 건축물대장 「지도에서 건물 찾기」 — 키 없음 안내 / 건물을 누르면 지번 입력·기존 조회
import { createRoot } from "react-dom/client";
import { act } from "react";
import BldRegTab from "./BldRegTab";

jest.mock("./BldMap", () => ({
  __esModule: true,
  default: function FakeMap({ onFind, onChoose }) {
    const React = require("react");
    const [ask, setAsk] = React.useState(null);
    return (
      <div>
        <button type="button" data-testid="fake-map" onClick={async () => setAsk(await onFind(128.7294123, 36.5684456))}>
          지도
        </button>
        {ask && ask.pick && (
          <button type="button" data-testid="fake-go" onClick={() => onChoose(ask.pick)}>
            조회
          </button>
        )}
      </div>
    );
  },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
let calls = [];
let ready = false;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  global.fetch = jest.fn((url) => {
    const u = new URL(String(url), "https://x");
    calls.push(u);
    const op = u.searchParams.get("op");
    const body =
      op === "vw"
        ? ready
          ? { ok: true, ready: true, tile: "https://api.vworld.kr/req/wmts/1.0.0/K/{layer}/{z}/{y}/{x}.{ext}" }
          : { ok: true, ready: false }
        : op === "pnu"
        ? { ok: true, lot: "123-4", shape: null, pick: { road: "", jibun: "경상북도 안동시 옥동 123-4", bdNm: "", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "0123", ji: "0004" } }
        : { ok: true, titles: [], pms: [], hosts: [], hp: [] };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
});

async function mount() {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<BldRegTab hasExisting={false} onApply={() => {}} />));
  return div;
}
const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const btn = (root, text) => [...root.querySelectorAll("button")].find((x) => x.textContent.includes(text));
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => {});
};

test("인증키 설정 전: 지도 대신 「준비 중」 안내, 주소 검색은 그대로", async () => {
  ready = false;
  const div = await mount();
  expect(div.querySelector(".br-search input")).toBeTruthy();
  await click(btn(div, "지도에서 건물 찾기"));
  await flush();
  expect(div.textContent).toContain("지도 검색은 준비 중입니다");
  expect(div.querySelector("[data-testid=fake-map]")).toBeNull();
});

test("건물을 누르고 확인 창에서 「조회」를 누르면 지번을 검색창에 넣고 그 지번으로 건축물대장 조회, 지도는 접힘", async () => {
  ready = true;
  const div = await mount();
  await click(btn(div, "지도에서 건물 찾기"));
  await flush();
  const map = div.querySelector("[data-testid=fake-map]");
  expect(map).toBeTruthy();
  await click(map);
  await flush();
  // 누르기만 해서는 조회하지 않음 — 확인 창 「조회」를 눌러야
  expect(calls.find((u) => u.searchParams.get("op") === "bld")).toBeUndefined();
  await click(div.querySelector("[data-testid=fake-go]"));
  await flush();
  const pnu = calls.find((u) => u.searchParams.get("op") === "pnu");
  expect(pnu.searchParams.get("x")).toBe("128.7294123");
  expect(pnu.searchParams.get("y")).toBe("36.5684456");
  const bld = calls.find((u) => u.searchParams.get("op") === "bld");
  expect(Object.fromEntries(["sigunguCd", "bjdongCd", "platGbCd", "bun", "ji"].map((k) => [k, bld.searchParams.get(k)]))).toEqual({ sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "0123", ji: "0004" });
  expect(div.querySelector(".br-search input").value).toBe("경상북도 안동시 옥동 123-4");
  expect(div.querySelector("[data-testid=fake-map]")).toBeNull();
  expect(btn(div, "지도에서 다시 찾기")).toBeTruthy();
});
