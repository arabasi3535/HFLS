// (v2.38.36) 건축물대장 지도에서 고른 주소로 조회해도 탭 이름 아래 「초기화」가 나타남(주인 지적 재현)
import { createRoot } from "react-dom/client";
import { act } from "react";
import App from "./App";

jest.mock("./components/BldMap", () => ({
  __esModule: true,
  default: function FakeMap({ onFind, onChoose }) {
    const React = require("react");
    const [ask, setAsk] = React.useState(null);
    return (
      <div className="fake-map" data-ask={arguments[0].askQ}>
        <div data-testid="fake-map" onClick={async () => setAsk(await onFind(128.7294123, 36.5684456))}>
          지도
        </div>
        {ask && ask.pick && (
          <button type="button" className="go" data-edit data-testid="fake-go" onClick={() => onChoose(ask.pick)}>
            조회
          </button>
        )}
      </div>
    );
  },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("hfls_gov_v1", JSON.stringify({ pw: "x", token: "t" }));
  sessionStorage.setItem("hfls_gov_in", "1");
  global.fetch = jest.fn((url) => {
    const u = new URL(String(url), "https://x");
    const op = u.pathname === "/api/bld" ? u.searchParams.get("op") : "";
    const body =
      op === "vw"
        ? { ok: true, ready: true, tile: "https://api.vworld.kr/req/wmts/1.0.0/K/{layer}/{z}/{y}/{x}.{ext}" }
        : op === "pnu"
        ? { ok: true, pick: { road: "", jibun: "경상북도 안동시 옥동 123-4", bdNm: "", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "0123", ji: "0004" } }
        : op === "bld"
        ? { ok: true, titles: [], pms: [], hosts: [], hp: [] }
        : {};
    return Promise.resolve({ ok: !!op, status: op ? 200 : 404, json: () => Promise.resolve(body) });
  });
});

const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const cell = (div, name) => [...div.querySelectorAll(".tabs .tab-cell")].find((c) => c.firstChild.textContent.trim() === name);
const settle = async () => {
  for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 15)));
};

test("지도에서 건물 → 「조회」로 주소가 들어가면 「건축물대장」 이름 아래 「초기화」", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<App />));
  await click(cell(div, "건축물대장").firstChild);
  await settle();
  expect(cell(div, "건축물대장").querySelector(".tab-rst")).toBeNull();
  const pane = div.querySelector(".tab-pane:not(.tab-pane-off) .br");
  await click([...pane.querySelectorAll("button")].find((b) => b.textContent.includes("지도에서 건물 찾기")));
  await settle();
  // 지도를 열고 누르기만 해서는 입력으로 보지 않음
  await click(pane.querySelector("[data-testid=fake-map]"));
  await settle();
  expect(cell(div, "건축물대장").querySelector(".tab-rst")).toBeNull();
  await click(pane.querySelector("[data-testid=fake-go]"));
  await settle();
  expect(pane.querySelector(".br-search input").value).toBe("경상북도 안동시 옥동 123-4");
  expect(cell(div, "건축물대장").querySelector(".tab-rst")).not.toBeNull();
  act(() => root.unmount());
});

// (v2.38.38) 기존 건축물 지도 — 여러 동·표제부 없음이면 「건축물대장」 탭으로 넘겨 그 지번을 바로 조회
test("「기존 건축물」 「🗺 지도에서 건축물대장 불러오기」 → 동을 고를 수 없으면 「건축물대장」 탭에서 그 지번 조회", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<App />));
  await click(cell(div, "기존 건축물").firstChild);
  await settle();
  await click([...div.querySelectorAll("button")].find((b) => b.textContent.includes("지도에서 건축물대장 불러오기")));
  await settle();
  expect(div.querySelector(".fake-map").dataset.ask).toBe("이 건물의 건축물대장을 불러올까요?");
  await click(div.querySelector("[data-testid=fake-map]"));
  await settle();
  await click(div.querySelector("[data-testid=fake-go]"));
  await settle();
  await settle();
  const pane = div.querySelector(".tab-pane:not(.tab-pane-off) .br");
  expect(pane).not.toBeNull(); // 건축물대장 탭으로 옮김
  expect(pane.querySelector(".br-search input").value).toBe("경상북도 안동시 옥동 123-4");
  const blds = global.fetch.mock.calls.map(([u]) => new URL(String(u), "https://x")).filter((u) => u.searchParams.get("op") === "bld");
  expect(blds.length).toBe(2); // 기존 건축물에서 한 번 + 건축물대장 탭에서 한 번
  expect(cell(div, "건축물대장").querySelector(".tab-rst")).not.toBeNull();
  act(() => root.unmount());
});
