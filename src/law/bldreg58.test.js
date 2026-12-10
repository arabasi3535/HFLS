// (v2.58.0) 건축물대장 — 부속지번·허가 당시 층별개요·주택인허가·다중이용업 업소
import { fromPermit, toExisting, bizLevel } from "./bldreg";
import { EMPTY } from "../components/Wizard";

const T = (o) => ({ pk: "1", mainAtch: "주건축물", grnd: 2, ugrnd: 0, totArea: 900, pmsDay: "2015-03-02", useAprDay: "2016-01-10", hhld: 0, etcPurps: "", mainPurps: "업무시설", mainPurpsCd: "14000", ...o });

describe("허가 당시 층별개요로 넣기", () => {
  const data = {
    titles: [T()],
    floors: [
      { pk: "1", gb: "20", no: 1, mainAtch: "주건축물", mainPurps: "사무소", mainPurpsCd: "14202", area: 450 },
      { pk: "1", gb: "20", no: 2, mainAtch: "주건축물", mainPurps: "사무소", mainPurpsCd: "14202", area: 450 },
    ],
    pms: [],
  };
  const p = {
    pk: "P1",
    archGb: "신축",
    pmsDay: "2005-03-02",
    useAprDay: "2006-01-10",
    totArea: 300,
    mainPurps: "제1종근린생활시설",
    dongs: [],
    floors: [{ pmsPk: "P1", dongPk: "D1", gb: "20", no: 1, purps: "소매점", purpsCd: "03001", area: 300, archGb: "신축" }],
  };
  test("기준일·층·면적·용도가 허가 당시 값", () => {
    const now = toExisting(data, data.titles[0], EMPTY);
    expect(now.input.date).toBe("2015-03-02");
    expect(now.input.gf).toBe("2");
    const r = fromPermit(data, data.titles[0], p, "", EMPTY);
    expect(r.input.date).toBe("2005-03-02");
    expect(r.input.completed).toBe("2006-01-10");
    expect(r.input.gf).toBe("1");
    expect(r.input.area).toBe("300");
    expect(r.input.floors).toEqual([{ level: 1, area: "300", windowless: false }]);
    expect(r.use).toBe("neigh");
    expect(r.notes[0]).toMatch(/신축\(2005\.03\.02\.\) 당시/);
    expect(r.notes.some((n) => /^기준일은 대장의/.test(n))).toBe(false);
  });
  test("증축 허가는 부분·전체 확인 안내, 허가 안 여러 동이면 고른 동만", () => {
    const p2 = {
      ...p,
      archGb: "증축",
      dongs: [
        { dongPk: "D1", purps: "업무시설", totArea: 200 },
        { dongPk: "D2", purps: "창고시설", totArea: 100 },
      ],
      floors: [
        { dongPk: "D1", gb: "20", no: 1, purps: "사무소", purpsCd: "14202", area: 200 },
        { dongPk: "D2", gb: "20", no: 1, purps: "창고", purpsCd: "18001", area: 100 },
      ],
    };
    const r = fromPermit(data, data.titles[0], p2, "D1", EMPTY);
    expect(r.input.area).toBe("200");
    expect(r.notes.some((n) => /바뀐 부분만/.test(n))).toBe(true);
  });
});

describe("api/bld — v2.58.0", () => {
  let api;
  const ok = (items) => ({ response: { header: { resultCode: "00" }, body: { items: items.length ? { item: items } : "", totalCount: items.length } } });
  const fake = (url) => {
    const u = new URL(url);
    const op = u.pathname.split("/").slice(-1)[0];
    const svc = u.pathname.split("/").slice(-2)[0];
    const R = (status, body) => Promise.resolve({ status, text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)) });
    if (u.pathname.startsWith("/1741000/")) {
      const zipQ = u.searchParams.get("cond[ROAD_NM_ZIP::EQ]");
      if (zipQ) {
        expect(zipQ).toBe("36666");
        if (svc === "general_restaurants") return R(200, ok([{ MNG_NO: "A1", BPLC_NM: "가나식당", ROAD_NM_ADDR: "경상북도 안동시 가나로 1, 2층 (옥동)", LCTN_AREA: "132.5", LCPMT_YMD: "20190301" }, { MNG_NO: "A2", BPLC_NM: "우편번호같은옆집", ROAD_NM_ADDR: "경상북도 안동시 가나로 3", LCTN_AREA: "50" }]));
        return R(200, ok([]));
      }
      expect(u.searchParams.get("cond[ROAD_NM_ADDR::LIKE]")).toBe("가나로 1");
      if (process.env.LIKE_FAIL && svc === "general_restaurants") return R(503, "");
      expect(u.searchParams.get("cond[SALS_STTS_CD::EQ]")).toBe("01");
      if (svc === "general_restaurants")
        return R(200, ok([
          { BPLC_NM: "가나식당", ROAD_NM_ADDR: "경상북도 안동시 가나로 1, 2층 (옥동)", LCTN_AREA: "132.5", SALS_STTS_NM: "영업/정상", DTL_SALS_STTS_NM: "영업", LCPMT_YMD: "20190301", MLT_UTZTN_BSNSSP_YN: "Y", TELNO: "054-000-0000" },
          { BPLC_NM: "옆집", ROAD_NM_ADDR: "경상북도 안동시 가나로 10", LCTN_AREA: "50" },
          { BPLC_NM: "다른시", ROAD_NM_ADDR: "경상북도 영주시 가나로 1", LCTN_AREA: "50" },
        ]));
      if (svc === "karaoke_rooms") return R(200, ok([]));
      if (svc === "hospitals") return R(200, ok([{ BPLC_NM: "가나요양병원", ROAD_NM_ADDR: "경상북도 안동시 가나로 1, 3~5층", GFA: "1500", SCKBD_CNT: "99", MDLCR_INST_BTP_NM: "요양병원", SALS_STTS_NM: "영업/정상", LCPMT_YMD: "20180102" }]));
      if (svc === "oil_retailers") return R(200, ok([{ BPLC_NM: "가나주유소", ROAD_NM_ADDR: "경상북도 안동시 가나로 1", TPBIZ_SE_NM: "주유소", SALS_STTS_NM: "영업/정상", LCPMT_YMD: "20100505" }]));
      return R(403, "Forbidden");
    }
    if (svc === "HsPmsHubService") {
      if (process.env.HP_OFF) return R(200, "<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_ACCESS_DENIED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>");
      if (op === "getHpActOulnInfo") return R(200, ok([{ mgmHsrgstPk: "H1", actGbCdNm: "사업계획승인", cmplxNm: "가나단지", actBefPurpsCdNm: "", actAftPurpsCdNm: "" }, { mgmHsrgstPk: "H9", actGbCdNm: "행위허가" }]));
      return R(200, ok([{ mgmHsrgstPk: "H1", apprvDay: "20030505", totHhldCnt: "300", mainBldCnt: "4", totArea: "40000", useInsptDay: "20060101" }]));
    }
    if (op === "getBrTitleInfo") return R(200, ok(process.env.NO_TITLE ? [] : [{ mgmBldrgstPk: "1", mainPurpsCdNm: "업무시설", totArea: "900", grndFlrCnt: "2", pmsDay: "20150302", bun: "0012", ji: "0003" }]));
    if (op === "getBrAtchJibunInfo") {
      if (u.searchParams.has("bun")) return R(200, ok([{ mgmBldrgstPk: "1", sigunguCd: "47170", bjdongCd: "10300", bun: "0012", ji: "0003", atchSigunguCd: "47170", atchBjdongCd: "10300", atchPlatGbCd: "0", atchBun: "12", atchJi: "4" }]));
      // 법정동 전체 — 12-3을 부속지번으로 둔 대장(대표 12-1)
      return R(200, ok([
        { mgmBldrgstPk: "9", sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0001", bldNm: "본관", platPlc: "경상북도 안동시 옥동 12-1번지", atchBjdongCd: "10300", atchPlatGbCd: "0", atchBun: "0012", atchJi: "0003" },
        { mgmBldrgstPk: "8", sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0020", ji: "0000", atchBun: "0021", atchJi: "0000" },
      ]));
    }
    if (op === "getApBasisOulnInfo") return R(200, ok([{ mgmPmsrgstPk: "P1", archGbCdNm: "신축", archPmsDay: "20050302", totArea: "300" }]));
    if (op === "getApFlrOulnInfo") return R(200, ok([{ mgmPmsrgstPk: "P1", mgmDongOulnPk: "D1", flrGbCd: "20", flrNo: "1", mainPurpsCdNm: "소매점", mainPurpsCd: "03001", flrArea: "300", archGbCd: "0100" }, { mgmPmsrgstPk: "PX", flrGbCd: "20", flrNo: "1", flrArea: "10" }]));
    if (op === "getApDongOulnInfo") return R(200, ok([{ mgmPmsrgstPk: "P1", mgmDongOulnPk: "D1", mainPurpsCdNm: "제1종근린생활시설", totArea: "300" }]));
    return R(200, ok([]));
  };
  beforeEach(() => {
    process.env.BLD_KEY = "K";
    delete process.env.NO_TITLE;
    delete process.env.HP_OFF;
    delete process.env.LIKE_FAIL;
    delete process.env.KV_REST_API_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    global.fetch = jest.fn(fake);
    jest.resetModules();
    api = require("../../api/bld.js");
  });
  const call = async (query) => {
    const res = { code: 200, body: "", headers: {}, status(c) { this.code = c; return this; }, send(b) { this.body = b; return this; }, setHeader(k, v) { this.headers[k] = v; } };
    // (v2.61.0) 공무원용 확인값 — 저장소가 없으면 처음 비밀번호
    process.env.GOV_PW = "TEST-PW-1"; // (v2.63.1) 저장소가 없으면 환경변수 GOV_PW
    const k = require("../../api/_gov.js").tokenOf("TEST-PW-1");
    await api({ method: "GET", query: { k, ...query }, headers: { "x-forwarded-for": "1.1.1.2" } }, res);
    return { code: res.code, j: JSON.parse(res.body), headers: res.headers };
  };
  const LOC = { op: "bld", sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0003" };

  test("부속지번·허가별 층·주택인허가", async () => {
    const { j } = await call(LOC);
    expect(j.atch).toEqual([{ pk: "1", loc: { sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0004" }, etc: "", regstr: "" }]);
    expect(j.pms[0].floors).toHaveLength(1);
    expect(j.pms[0].floors[0]).toMatchObject({ archGb: "신축", area: 300, purps: "소매점" });
    expect(j.pms[0].dongs[0]).toMatchObject({ dongPk: "D1", totArea: 300 });
    expect(j.hp[0]).toMatchObject({ apprvDay: "2003-05-05", hhld: 300, dongCnt: 4 });
    expect(j.hp[0].acts).toEqual([expect.objectContaining({ gb: "사업계획승인", name: "가나단지" })]); // 다른 인허가(H9)의 행위는 붙지 않음
    expect(j.hpErr).toBe("");
    expect(j.hosts).toEqual([]);
  });
  test("표제부가 없으면 이 지번을 부속지번으로 둔 대장을 찾음, 주택인허가 미신청 표시", async () => {
    process.env.NO_TITLE = "1";
    process.env.HP_OFF = "1";
    const { j } = await call(LOC);
    expect(j.titles).toEqual([]);
    expect(j.hosts).toHaveLength(1);
    expect(j.hosts[0]).toMatchObject({ pk: "9", bldNm: "본관", loc: { bun: "0012", ji: "0001" } });
    expect(j.hpErr).toBe("미신청");
  });
  test("다중이용업 업소 — 같은 도로명주소·시군구만, 미신청 업종 표시, 전화번호 없음", async () => {
    const { j, headers } = await call({ op: "biz", grp: "food", rn: "가나로", mn: "1", sn: "", sgg: "안동시" });
    expect(j.list).toHaveLength(1);
    expect(j.list[0]).toMatchObject({ kind: "일반음식점", name: "가나식당", permit: "2019-03-01", multi: "Y", areas: [["소재지면적", 132.5]] });
    expect(JSON.stringify(j)).not.toMatch(/054-000/);
    expect(j.kinds.map((x) => x.slug)).toEqual(["general_restaurants"]);
    expect(headers["Cache-Control"]).toBe("public, s-maxage=43200");
    // (v2.61.0) 업종만으로 해당 9종 · 판단 참고 10종으로 나뉨
    const m = (await call({ op: "biz", rn: "가나로", mn: "1", sn: "", sgg: "안동시" })).j;
    expect(m.kinds).toHaveLength(9);
    expect(Object.fromEntries(m.kinds.map((x) => [x.slug, x.state])).karaoke_rooms).toBe("ok");
    const r = await call({ op: "biz", grp: "ref", rn: "가나로", mn: "1", sn: "", sgg: "안동시" });
    expect(r.j.kinds).toHaveLength(10);
    expect(Object.fromEntries(r.j.kinds.map((x) => [x.slug, x.state])).pc_bangs).toBe("미신청");
    expect(r.headers["Cache-Control"]).toBe("public, s-maxage=300"); // 미신청 업종이 있으면 짧게
    const all = require("../../api/bld.js")._t.BIZ;
    expect(all.filter((b) => ["multi", "ref", "food"].includes(b.grp))).toHaveLength(20); // 업종 빠짐 없음
  });
  test("16자리 넘는 관리 PK는 문자열로(허가끼리 섞이지 않게), 업소 층은 주소 상세에서", () => {
    const t = api._t;
    const j = t.parseHub('{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":[{"mgmPmsrgstPk":1000000000000001234567,"flrArea":12.5},{"mgmPmsrgstPk":1000000000000001234568}]},"totalCount":2}}}');
    expect(j.items.map((x) => x.mgmPmsrgstPk)).toEqual(["1000000000000001234567", "1000000000000001234568"]);
    expect(j.items[0].flrArea).toBe(12.5);
    const b = t.BIZ[0];
    expect(t.bizOf({ ROAD_NM_ADDR: "서울특별시 강남구 테헤란로 152, 강남파이낸스센터 지하2층 S14호 (역삼동)" }, b).floors).toBe("지하 2층");
    expect(t.bizOf({ ROAD_NM_ADDR: "서울특별시 강남구 테헤란로 152 (역삼동,B1-F)" }, b).floors).toBe("지하 1층");
    expect(t.bizOf({ ROAD_NM_ADDR: "서울특별시 강남구 테헤란로 152 (역삼동,스타타워지1층)" }, b).floors).toBe("지하 1층");
    expect(t.bizOf({ ROAD_NM_ADDR: "서울특별시 강남구 테헤란로 152, 지상39층 (역삼동)" }, b).floors).toBe("39층");
    expect(t.bizOf({ ROAD_NM_ADDR: "서울특별시 강남구 테헤란로 152 (역삼동, 강남파이낸스센터)" }, b).floors).toBe("");
  });
  test("업소 묶음 — 용도 판정 참고 13종(병상수·의료기관 종별), 위험물·가스 4종", async () => {
    const u = (await call({ op: "biz", grp: "use", rn: "가나로", mn: "1", sgg: "안동시" })).j;
    expect(u.grp).toBe("use");
    expect(u.kinds).toHaveLength(13);
    expect(u.list).toEqual([expect.objectContaining({ kind: "병원", name: "가나요양병원", type: "요양병원", grp: "use", extras: [["병상", "99"]], areas: [["총면적", 1500]] })]);
    const h = (await call({ op: "biz", grp: "haz", rn: "가나로", mn: "1", sgg: "안동시" })).j;
    expect(h.kinds.map((k) => k.slug)).toEqual(["oil_retailers", "petroleum_alt_fuel_retailers", "high_pressure_gas", "specific_high_pressure_gas"]);
    expect(h.list[0]).toMatchObject({ kind: "석유판매업", type: "주유소" });
    const m = (await call({ op: "biz", grp: "x", rn: "가나로", mn: "1", sgg: "안동시" })).j;
    expect(m.grp).toBe("multi");
  });
  test("일반음식점 — 주소 조회가 늦거나 실패해도 우편번호 조회로 찾고(일부 표시), 한 업종만 다시 조회", async () => {
    process.env.LIKE_FAIL = "1";
    const { j } = await call({ op: "biz", grp: "food", rn: "가나로", mn: "1", sgg: "안동시", zip: "36666" });
    const g = j.kinds.find((k) => k.slug === "general_restaurants");
    expect(g).toMatchObject({ state: "ok", n: 1, partial: true });
    expect(j.list.filter((x) => x.slug === "general_restaurants").map((x) => x.name)).toEqual(["가나식당"]); // 우편번호만 같은 옆 건물은 걸러짐
    delete process.env.LIKE_FAIL;
    const o = (await call({ op: "biz", grp: "food", rn: "가나로", mn: "1", sgg: "안동시", zip: "36666", only: "general_restaurants" })).j;
    expect(o.kinds).toHaveLength(1);
    expect(o.list.map((x) => x.name)).toEqual(["가나식당"]); // 주소·우편번호 결과 중복 없이
    expect((await call({ op: "biz", rn: "가나로", mn: "1", only: "nope" })).code).toBe(400);
  });
  test("저장소 캐시 — 같은 조회는 공공데이터를 다시 부르지 않고, 호출 수를 날짜별로 셈", async () => {
    const store = {};
    process.env.KV_REST_API_URL = "https://redis.test";
    process.env.KV_REST_API_TOKEN = "T";
    global.fetch = jest.fn(async (url, init) => {
      if (!String(url).startsWith("https://redis.test")) return fake(url, init);
      const out = JSON.parse(init.body).map(([c, k, ...a]) => {
        if (c === "GET") return { result: store[k] == null ? null : store[k] };
        if (c === "SET") { store[k] = a[0]; return { result: "OK" }; }
        if (c === "INCR") return { result: (store[k] = (Number(store[k]) || 0) + 1) };
        if (c === "HINCRBY") { store[k] = { ...(store[k] || {}), [a[0]]: ((store[k] || {})[a[0]] || 0) + a[1] }; return { result: 1 }; }
        return { result: 1 };
      });
      return { ok: true, json: async () => out };
    });
    jest.resetModules();
    api = require("../../api/bld.js");
    const a = await call(LOC);
    const up = () => global.fetch.mock.calls.filter(([u]) => !String(u).startsWith("https://redis.test")).length;
    const n1 = up();
    expect(n1).toBeGreaterThan(5);
    const day = Object.keys(store).find((k) => k.startsWith("hfls:api:"));
    expect(store[day].data).toBe(n1);
    const b = await call({ ...LOC, ji: "0003" }); // 같은 조건(순서·확인값 무관)
    expect(up()).toBe(n1);
    expect(b.j).toEqual(a.j);
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  });
  test("공무원용 확인값이 없거나 틀리면 401(공공데이터를 부르지 않음)", async () => {
    const res = { code: 200, body: "", headers: {}, status(c) { this.code = c; return this; }, send(b) { this.body = b; return this; }, setHeader(k, v) { this.headers[k] = v; } };
    await api({ method: "GET", query: { ...LOC }, headers: {} }, res);
    expect(res.code).toBe(401);
    expect(JSON.parse(res.body).gov).toBe(true);
    await api({ method: "GET", query: { ...LOC, k: "wrong" }, headers: {} }, res);
    expect(res.code).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
  test("다중이용업 — 도로명 없으면 400", async () => {
    const { code } = await call({ op: "biz", rn: "", mn: "" });
    expect(code).toBe(400);
  });
});

test("다중이용업소 해당 여부 — 해당·확인 필요·해당 안 될 가능성", () => {
  const B = (slug, o = {}) => ({ slug, areas: [], floors: "", multi: "", ...o });
  expect(bizLevel(B("rest_cafes", { multi: "Y", areas: [["소재지면적", 50]] })).lv).toBe(2);
  expect(bizLevel(B("karaoke_rooms")).lv).toBe(2);
  expect(bizLevel(B("singing_bars")).lv).toBe(2);
  expect(bizLevel(B("general_restaurants", { multi: "N", areas: [["소재지면적", 132.5]] })).lv).toBe(1);
  expect(bizLevel(B("general_restaurants", { areas: [["소재지면적", 70]], floors: "지하 1층" })).lv).toBe(1);
  expect(bizLevel(B("general_restaurants", { areas: [["소재지면적", 70]], floors: "2층" })).lv).toBe(0);
  expect(bizLevel(B("pc_bangs", { floors: "2층" })).lv).toBe(2);
  expect(bizLevel(B("pc_bangs", { floors: "지하 1층" })).lv).toBe(2);
  expect(bizLevel(B("pc_bangs", { floors: "1층" })).lv).toBe(1);
  expect(bizLevel(B("pc_bangs")).lv).toBe(1);
  expect(bizLevel(B("public_baths")).lv).toBe(1);
  expect(bizLevel(B("golf_practice_ranges")).lv).toBe(1);
});
