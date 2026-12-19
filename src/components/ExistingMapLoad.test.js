// (v2.38.38) 기존 건축물 — 지도에서 건축물대장 불러오기
import { createRoot } from "react-dom/client";
import { act } from "react";
import ExistingMapLoad from "./ExistingMapLoad";

jest.mock("./BldMap", () => ({
  __esModule: true,
  default: function FakeMap(p) {
    const React = require("react");
    const [ask, setAsk] = React.useState(null);
    return (
      <div className="fake-map" data-ask={p.askQ} data-go={p.goLabel}>
        <button type="button" data-testid="fake-tap" onClick={async () => setAsk(await p.onFind(128.72, 36.56))}>
          지도
        </button>
        {ask && ask.pick && (
          <button type="button" data-testid="fake-go" onClick={() => p.onChoose(ask.pick, { lat: 36.56, lng: 128.72 })}>
            {p.goLabel}
          </button>
        )}
      </div>
    );
  },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
const PICK = { road: "경상북도 안동시 옥동로 1", jibun: "경상북도 안동시 옥동 123-4", bdNm: "", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "0123", ji: "0004" };
const T = (n, nm) => ({ pk: n, mainAtch: "주건축물", bldNm: nm, dongNm: "", mainPurps: "업무시설", mainPurpsCd: "14000", etcPurps: "", totArea: 300, archArea: 150, platArea: 400, grnd: 2, ugrnd: 0, pmsDay: "2009-03-02", useAprDay: "2010-01-05", platPlc: PICK.jibun, newPlatPlc: PICK.road });
let bld;
beforeEach(() => {
  global.fetch = jest.fn((url) => {
    const op = new URL(String(url), "https://x").searchParams.get("op");
    const body = op === "vw" ? { ok: true, ready: true, tile: "t/{layer}/{z}/{y}/{x}.{ext}" } : op === "pnu" ? { ok: true, pick: PICK } : op === "bld" ? bld : {};
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
});
const settle = async () => {
  for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
};
const click = async (el) => {
  await act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await settle();
};
async function run(props) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<ExistingMapLoad hasExisting={false} {...props} />));
  await click([...div.querySelectorAll("button")].find((b) => b.textContent.includes("지도에서 건축물대장 불러오기")));
  expect(div.querySelector(".fake-map").dataset.ask).toBe("이 건물의 건축물대장을 불러올까요?");
  await click(div.querySelector("[data-testid=fake-tap]"));
  await click(div.querySelector("[data-testid=fake-go]"));
  return { div, root };
}

test("주건축물이 하나면 대장 내용을 바로 「기존 건축물」 입력으로 넣음", async () => {
  bld = { ok: true, titles: [T("1", "가나빌딩")], floors: [], pms: [], atch: [], hosts: [], hp: [] };
  const onApply = jest.fn();
  const onPickDong = jest.fn();
  const { div, root } = await run({ onApply, onPickDong });
  expect(onPickDong).not.toHaveBeenCalled();
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply.mock.calls[0][0]).toMatchObject({ date: expect.stringMatching(/^2009/) });
  expect(div.textContent).toContain("건축물대장 내용을 넣었습니다");
  act(() => root.unmount());
});

test("여러 동이거나 표제부가 없으면 「건축물대장」 탭으로 넘겨 동을 고르게 함", async () => {
  bld = { ok: true, titles: [T("1", "가동"), T("2", "나동")], floors: [], pms: [], atch: [], hosts: [], hp: [] };
  const onApply = jest.fn();
  const onPickDong = jest.fn();
  const { root } = await run({ onApply, onPickDong });
  expect(onApply).not.toHaveBeenCalled();
  expect(onPickDong).toHaveBeenCalledWith(expect.objectContaining({ sigunguCd: "47170", bun: "0123" }));
  act(() => root.unmount());
});
