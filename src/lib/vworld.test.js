/* (v2.38.35) 건축물대장 「지도에서 건물 찾기」 — 브이월드 필지 → 건축물대장 조회값 */
import fs from "fs";
import path from "path";

const vw = () => require("../../api/_vworld");

describe("브이월드 필지 조회(api/_vworld.js)", () => {
  const OLD = process.env.VWORLD_KEY;
  afterEach(() => {
    if (OLD === undefined) delete process.env.VWORLD_KEY;
    else process.env.VWORLD_KEY = OLD;
  });

  test("PNU 19자리 → 시군구·법정동·대지/산·본번·부번", () => {
    const { fromPnu } = vw()._t;
    expect(fromPnu("4717010600112340005")).toEqual({ sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "1234", ji: "0005" });
    expect(fromPnu("4717010600200120000")).toEqual({ sigunguCd: "47170", bjdongCd: "10600", platGbCd: "1", bun: "0012", ji: "0000" });
    expect(fromPnu("123")).toBeNull();
  });

  test("키가 없으면 준비 중(ready:false), 있으면 배경지도 주소만", () => {
    delete process.env.VWORLD_KEY;
    expect(vw().config()).toEqual({ ok: true, ready: false });
    process.env.VWORLD_KEY = "ABC-123";
    const c = vw().config();
    expect(c.ready).toBe(true);
    expect(c.tile).toBe("https://api.vworld.kr/req/wmts/1.0.0/ABC-123/{layer}/{z}/{y}/{x}.{ext}");
  });

  test("누른 위치 → 필지 → 주소검색 결과와 같은 지번이면 도로명주소까지 채움", async () => {
    process.env.VWORLD_KEY = "K";
    const urls = [];
    const getText = async (u) => {
      urls.push(u);
      return {
        status: 200,
        text: JSON.stringify({
          response: {
            status: "OK",
            result: { featureCollection: { features: [{ properties: { pnu: "4717010600112340005", addr: "경상북도 안동시 옥동 1234-5" }, geometry: { type: "MultiPolygon", coordinates: [[[[128.7, 36.5], [128.71, 36.5], [128.71, 36.51], [128.7, 36.5]]]] } }] } },
          },
        }),
      };
    };
    const findAddr = async () => ({ ok: true, list: [{ road: "경상북도 안동시 옥동로 1", jibun: "경상북도 안동시 옥동 1234-5", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "1234", ji: "0005", rn: "옥동로", mn: "1" }] });
    const r = await vw().pnuAt(getText, "128.705", "36.505", findAddr);
    expect(r.ok).toBe(true);
    expect(r.pick).toMatchObject({ road: "경상북도 안동시 옥동로 1", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "0", bun: "1234", ji: "0005", rn: "옥동로" });
    expect(r.lot).toBe("1234-5");
    expect(r.shape[0][0]).toEqual([36.5, 128.7]); // [위도, 경도]
    expect(urls[0]).toContain("data=LP_PA_CBND_BUBUN");
    expect(urls[0]).toContain("domain=hfls.vercel.app");
  });

  test("필지가 없거나 범위 밖이면 안내", async () => {
    process.env.VWORLD_KEY = "K";
    const none = async () => ({ status: 200, text: JSON.stringify({ response: { status: "NOT_FOUND" } }) });
    expect((await vw().pnuAt(none, "128.7", "36.5", null)).ok).toBe(false);
    expect((await vw().pnuAt(none, "0", "0", null)).code).toBe(400);
    const bad = async () => ({ status: 200, text: JSON.stringify({ response: { status: "ERROR", error: { code: "INCORRECT_KEY", text: "등록되지 않은 인증키입니다." } } }) });
    await expect(vw().pnuAt(bad, "128.7", "36.5", null)).rejects.toThrow("등록되지 않은 인증키");
  });
});

test("건축물대장 탭: 기존 검색창 아래 「지도에서 건물 찾기」, 지도는 누를 때만 받음, 위치는 저장하지 않음", () => {
  const tab = fs.readFileSync(path.join(__dirname, "../components/BldRegTab.js"), "utf8");
  expect(tab).toContain("🗺 지도에서 건물 찾기");
  expect(tab).toMatch(/lazy\(\(\) =>\s*import\("\.\/BldMap"\)/);
  expect(tab.indexOf("br-mapbtn")).toBeGreaterThan(tab.indexOf('className="br-search"'));
  const map = fs.readFileSync(path.join(__dirname, "../components/BldMap.js"), "utf8");
  expect(map).not.toMatch(/localStorage|sessionStorage/);
  expect(map).toContain("이 주소로 건축물대장을 조회할까요?");
  expect(map).toContain("useState(true)"); // 기본 위성 지도
  expect(map).toMatch(/className="go" data-edit/); // 「조회」는 입력으로 기록(탭 「초기화」 표시)
});

test("지도 설정 점검(ping): 키 값은 결과에 없고, 필드 이름·그림 응답만", async () => {
  process.env.VWORLD_KEY = "SECRET-KEY-123";
  const getText = async () => ({ status: 200, text: JSON.stringify({ response: { status: "OK", result: { featureCollection: { features: [{ properties: { pnu: ["4717010600", "1", "1234", "0005"].join(""), addr: "x", jibun: "1234-5" } }] } } } }) });
  const head = async (u) => (u.includes("/Base/") ? { status: 200, type: "image/png", text: "" } : { status: 200, type: "text/xml", text: "<err>SECRET-KEY-123 not allowed</err>" });
  const r = await vw().ping(getText, head);
  expect(r.data).toMatchObject({ ok: true, found: 1, pnuOk: true, fields: ["addr", "jibun", "pnu"] });
  expect(r.Base.ok).toBe(true);
  expect(r.Satellite.ok).toBe(false);
  expect(JSON.stringify(r)).not.toContain("SECRET-KEY-123");
  delete process.env.VWORLD_KEY;
});

test("적어 둔 주소 → 주소검색 → PNU → 필지 모양 가운데(geoAddr)", async () => {
  process.env.VWORLD_KEY = "K";
  const urls = [];
  const getText = async (u) => {
    urls.push(u);
    return { status: 200, text: JSON.stringify({ response: { status: "OK", result: { featureCollection: { features: [{ properties: {}, geometry: { type: "Polygon", coordinates: [[[128.7, 36.5], [128.702, 36.5], [128.702, 36.502], [128.7, 36.502]]] } }] } } } }) };
  };
  const findAddr = async () => ({ ok: true, list: [{ road: "r", jibun: "j", sigunguCd: "47170", bjdongCd: "10600", platGbCd: "1", bun: "0012", ji: "0000" }] });
  const r = await vw().geoAddr(getText, "안동시 강남로 3", findAddr);
  expect(r.ok).toBe(true);
  expect(r.at).toEqual({ lat: 36.501, lng: 128.701 });
  expect(decodeURIComponent(urls[0])).toContain("attrFilter=pnu:=:4717010600200120000");
  const none = await vw().geoAddr(getText, "없는 주소", async () => ({ ok: true, list: [] }));
  expect(none.ok).toBe(false);
  delete process.env.VWORLD_KEY;
});
