// 건축물대장 → 기존 건축물 입력(v2.56.0) + api/bld 응답 해석
import { mapUse, toExisting, isParking } from "./bldreg";
import { EMPTY } from "../components/Wizard";

const T = (o) => ({ pk: "1", mainAtch: "주건축물", grnd: 0, ugrnd: 0, totArea: 0, pmsDay: "", useAprDay: "", hhld: 0, etcPurps: "", ...o });
const F = (gb, no, mainPurps, etcPurps, area, o = {}) => ({ pk: "1", gb, no, noNm: "", mainAtch: "주건축물", mainPurps, etcPurps, area, exct: false, ...o });

test("대장 용도 → 소방 용도 대응", () => {
  expect(mapUse("제1종근린생활시설", "소매점").id).toBe("neigh");
  expect(mapUse("제2종근린생활시설", "일반음식점").id).toBe("neigh");
  expect(mapUse("제1종근린생활시설", "의원").id).toBe("clinic");
  expect(mapUse("제1종근린생활시설", "목욕장").id).toBe("bath");
  expect(mapUse("공동주택", "아파트").id).toBe("apt");
  expect(mapUse("공동주택", "다세대주택").id).toBe("multi");
  expect(mapUse("공동주택", "").sure).toBe(false);
  expect(mapUse("공동주택", "", "연립주택").id).toBe("row");
  expect(mapUse("단독주택", "다가구주택").id).toBe("house");
  expect(mapUse("교육연구시설", "유치원").id).toBe("kinder"); // 건축법은 교육연구, 소방은 노유자
  expect(mapUse("노유자시설", "노인요양시설").id).toBe("noyu_res");
  expect(mapUse("노유자시설", "어린이집").id).toBe("noyu");
  expect(mapUse("노유자시설", "").sure).toBe(false);
  expect(mapUse("의료시설", "요양병원").id).toBe("nursing");
  expect(mapUse("업무시설", "오피스텔").id).toBe("officetel");
  expect(mapUse("숙박시설", "관광호텔").id).toBe("hotel");
  expect(mapUse("동물및식물관련시설", "축사").id).toBe("cattle");
  expect(mapUse("자동차관련시설", "주차장").id).toBe("parking");
  expect(mapUse("위험물저장및처리시설", "주유소").id).toBe("hazmat");
  expect(mapUse("위험물저장및처리시설", "가스충전소").id).toBe("gas");
  expect(mapUse("교정및군사시설", "").sure).toBe(false);
  expect(mapUse("야영장시설", "").id).toBe(null);
  expect(isParking("공동주택", "지하주차장")).toBe(true);
});

test("단일 용도 — 층별 면적·주차장·허가일", () => {
  const data = {
    titles: [T({ mainPurps: "업무시설", etcPurps: "사무소", grnd: 3, ugrnd: 1, totArea: 1500, pmsDay: "2005-03-02", useAprDay: "2006-01-10" })],
    floors: [F("10", 1, "업무시설", "주차장", 300), F("20", 1, "업무시설", "사무소", 400), F("20", 2, "업무시설", "사무소", 400), F("20", 3, "업무시설", "사무소", 400), F("30", 1, "업무시설", "계단실", 20)],
    pms: [],
  };
  const r = toExisting(data, data.titles[0], EMPTY);
  expect(r.use).toBe("office");
  expect(r.input).toMatchObject({ grp: "12", use: "office", date: "2005-03-02", completed: "2006-01-10", area: "1500", gf: "3", bf: "1" });
  expect(r.input.floors.map((f) => [f.level, f.area])).toEqual([[-1, "300"], [1, "400"], [2, "400"], [3, "400"]]);
  expect(r.input.f).toEqual({ parkingInside: "300", ugParking: "300" });
  expect(r.notes.join(" ")).toMatch(/신청일/);
  expect(r.notes.join(" ")).toMatch(/옥탑 20㎡/);
});

test("근생 + 업무 → 복합건축물, 층별 용도(한 층 두 용도는 용도별 면적)", () => {
  const data = {
    titles: [T({ mainPurps: "제2종근린생활시설", grnd: 3, totArea: 900, pmsDay: "2012-05-01" })],
    floors: [F("20", 1, "제1종근린생활시설", "소매점", 200), F("20", 1, "업무시설", "사무소", 100), F("20", 2, "제2종근린생활시설", "일반음식점", 300), F("20", 3, "업무시설", "사무소", 300)],
    pms: [{ archGb: "증축", pmsDay: "2015-01-01" }],
  };
  const r = toExisting(data, data.titles[0], EMPTY);
  expect(r.use).toBe("mixed");
  expect(r.input.grp).toBe("30");
  const f1 = r.input.floors.find((f) => f.level === 1);
  expect(f1.area).toBe("300");
  expect(f1.mix).toEqual([{ use: "neigh", area: "200" }, { use: "office", area: "100" }]);
  expect(r.input.floors.find((f) => f.level === 2).mix).toEqual([{ use: "neigh", area: "" }]);
  expect(r.notes.join(" ")).toMatch(/제30호가목/);
  expect(r.notes.join(" ")).toMatch(/증축·용도변경 등 인허가 1건/);
  expect(r.notes.join(" ")).toMatch(/동 구분 없음/);
});

test("근생 + 다가구주택 → 주택 겸용 복합건축물(제30호나목), 층별 용도 칸은 쓰지 않음", () => {
  const data = {
    titles: [T({ mainPurps: "단독주택", etcPurps: "다가구주택", grnd: 3, totArea: 450, pmsDay: "2010-01-01", hhld: 0 })],
    floors: [F("20", 1, "제1종근린생활시설", "소매점", 150), F("20", 2, "단독주택", "다가구주택", 150), F("20", 3, "단독주택", "다가구주택", 150)],
    pms: [],
  };
  const r = toExisting(data, data.titles[0], EMPTY);
  expect(r.use).toBe("mixed_res");
  expect(r.input.floors.every((f) => !f.mix)).toBe(true);
});

test("아파트(지하 주차장)·세대수, 여러 동이면 고른 동의 층만", () => {
  const data = {
    titles: [T({ pk: "A", dongNm: "101동", mainPurps: "공동주택", etcPurps: "아파트", grnd: 15, ugrnd: 1, totArea: 9000, hhld: 60, pmsDay: "2001-06-01" }), T({ pk: "B", dongNm: "102동", mainPurps: "공동주택", etcPurps: "아파트", grnd: 10 })],
    floors: [F("10", 1, "공동주택", "주차장", 1000, { pk: "A" }), F("20", 1, "공동주택", "아파트", 500, { pk: "A" }), F("20", 1, "공동주택", "아파트", 999, { pk: "B" })],
    pms: [],
  };
  const r = toExisting(data, data.titles[0], EMPTY);
  expect(r.use).toBe("apt");
  expect(r.input.f.households).toBe("60");
  expect(r.input.f.ugParking).toBe("1000");
  expect(r.input.floors.find((f) => f.level === 1).area).toBe("500");
  expect(r.input.floors).toHaveLength(16);
});

test("층별개요가 없으면 표제부 주용도로, 허가일 없으면 안내", () => {
  const data = { titles: [T({ mainPurps: "노유자시설", etcPurps: "", grnd: 1, totArea: 200 })], floors: [], pms: [] };
  const r = toExisting(data, data.titles[0], EMPTY);
  expect(r.use).toBe("noyu");
  expect(r.unsure.join(" ")).toMatch(/생활시설·이용시설/);
  expect(r.notes.join(" ")).toMatch(/허가일이 없습니다/);
});

describe("api/bld", () => {
  let api;
  const hubItems = {
    getBrTitleInfo: [{ mgmBldrgstPk: "1", mainPurpsCdNm: "업무시설", etcPurps: "사무소", totArea: "1200.5", grndFlrCnt: "3", ugrndFlrCnt: "1", pmsDay: "20050302", useAprDay: "20060110", crtnDay: "20261120", bldNm: "가나빌딩" }],
    getBrRecapTitleInfo: [],
    getBrFlrOulnInfo: [{ mgmBldrgstPk: "1", flrGbCd: "20", flrNo: "1", flrNoNm: "1층", mainPurpsCdNm: "업무시설", etcPurps: "사무소", area: "400" }],
    getApBasisOulnInfo: [{ mgmPmsrgstPk: "9", archGbCdNm: "증축", archPmsDay: "20100505", totArea: "1200.5", mainPurpsCdNm: "업무시설" }, { mgmPmsrgstPk: "8", archGbCdNm: "신축", archPmsDay: "20050302" }],
  };
  const fakeFetch = (url) => {
    const u = new URL(url);
    let body;
    if (u.hostname === "business.juso.go.kr") {
      expect(u.searchParams.get("confmKey")).toBe("JK");
      body = { results: { common: { errorCode: "0", totalCount: "1" }, juso: [{ roadAddrPart1: "경상북도 안동시 가나로 1", jibunAddr: "경상북도 안동시 옥동 12-3", admCd: "4717010300", mtYn: "0", lnbrMnnm: "12", lnbrSlno: "3", bdNm: "가나빌딩" }] } };
    } else {
      expect(u.searchParams.get("serviceKey")).toBe("A+B/C==");
      const op = u.pathname.split("/").pop();
      if (process.env.HUB_FAIL === op) return Promise.resolve({ status: 200, text: () => Promise.resolve("<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>") });
      let items = hubItems[op] || [];
      if (process.env.HUB_SHORT && op === "getBrRecapTitleInfo") items = [{ mgmBldrgstPk: "R", mainBldCnt: "2", atchBldCnt: "0", totArea: "5000" }];
      if (process.env.HUB_SHORT && op === "getBrTitleInfo" && !u.searchParams.has("ji")) items = [...items, { mgmBldrgstPk: "2", mainPurpsCdNm: "업무시설", totArea: "3800", bun: "0012", ji: "0004", sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0" }];
      if (op === "getApBasisOulnInfo" && process.env.HUB_SHORT) items = [...items, { mgmPmsrgstPk: "7", archGbCd: "3000", archPmsDay: "20200101" }];
      body = { response: { header: { resultCode: "00", resultMsg: "NORMAL SERVICE." }, body: { items: items.length ? { item: items.length === 1 ? items[0] : items } : "", totalCount: items.length } } };
    }
    return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify(body)) });
  };
  beforeEach(() => {
    process.env.BLD_KEY = "A%2BB%2FC%3D%3D"; // Encoding 키를 넣어도 한 번만 인코딩
    process.env.JUSO_KEY = "JK";
    delete process.env.HUB_FAIL;
    delete process.env.HUB_SHORT;
    delete process.env.KV_REST_API_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    global.fetch = jest.fn(fakeFetch);
    jest.resetModules();
    api = require("../../api/bld.js");
  });
  const call = async (query) => {
    const res = { code: 200, body: "", headers: {}, status(c) { this.code = c; return this; }, send(b) { this.body = b; return this; }, setHeader(k, v) { this.headers[k] = v; } };
    // (v2.61.0) 공무원용 확인값 — 저장소가 없으면 처음 비밀번호
    process.env.GOV_PW = "TEST-PW-1"; // (v2.63.1) 저장소가 없으면 환경변수 GOV_PW
    const k = require("../../api/_gov.js").tokenOf("TEST-PW-1");
    await api({ method: "GET", query: { k, ...query }, headers: { "x-forwarded-for": "1.1.1.1" } }, res);
    return { code: res.code, j: JSON.parse(res.body) };
  };

  test("주소검색 → 법정동코드·지번(4자리)", async () => {
    const { j } = await call({ op: "addr", q: "안동 가나로 1" });
    expect(j.list[0]).toMatchObject({ sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0003", bdNm: "가나빌딩" });
  });

  test("대장 조회 — 개요·층·이력(날짜순), 키·개인정보 없음", async () => {
    const { code, j } = await call({ op: "bld", sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0003" });
    expect(code).toBe(200);
    expect(j.titles[0]).toMatchObject({ mainPurps: "업무시설", totArea: 1200.5, grnd: 3, pmsDay: "2005-03-02", useAprDay: "2006-01-10" });
    expect(j.floors[0]).toMatchObject({ gb: "20", no: 1, area: 400 });
    expect(j.pms.map((p) => p.archGb)).toEqual(["신축", "증축"]);
    expect(j.crtnDay).toBe("2026-11-20");
    expect(JSON.stringify(j)).not.toMatch(/A\+B|serviceKey/);
  });

  test("포털 오류 코드 전달, 인허가만 실패하면 대장은 보여 줌", async () => {
    process.env.HUB_FAIL = "getApBasisOulnInfo";
    let r = await call({ op: "bld", sigunguCd: "47170", bjdongCd: "10300", bun: "12", ji: "3" });
    expect(r.code).toBe(200);
    expect(r.j.pmsErr).toMatch(/SERVICE_KEY_IS_NOT_REGISTERED/);
    process.env.HUB_FAIL = "getBrTitleInfo";
    r = await call({ op: "bld", sigunguCd: "47170", bjdongCd: "10300", bun: "12", ji: "3" });
    expect(r.code).toBe(502);
    expect(r.j.error).toMatch(/SERVICE_KEY_IS_NOT_REGISTERED/);
  });

  test("총괄표제부 주건축물 수보다 적으면 같은 번지의 다른 지번 건축물을 찾아 줌, 건축구분은 코드로도", async () => {
    process.env.HUB_SHORT = "1";
    const { j } = await call({ op: "bld", sigunguCd: "47170", bjdongCd: "10300", bun: "12", ji: "3" });
    expect(j.recap.mainBldCnt).toBe(2);
    expect(j.titles).toHaveLength(1);
    expect(j.others).toHaveLength(1);
    expect(j.others[0].loc).toEqual({ sigunguCd: "47170", bjdongCd: "10300", platGbCd: "0", bun: "0012", ji: "0004" });
    expect(j.pms.find((p) => p.pk === "7").archGb).toBe("가설건축물 축조");
  });

  test("키 미설정·잘못된 입력", async () => {
    delete process.env.BLD_KEY;
    expect((await call({ op: "bld", sigunguCd: "47170", bjdongCd: "10300", bun: "12" })).code).toBe(503);
    process.env.BLD_KEY = "x";
    expect((await call({ op: "bld", sigunguCd: "4717", bjdongCd: "10300", bun: "12" })).code).toBe(400);
    expect((await call({ op: "addr", q: "a" })).code).toBe(400);
    expect((await call({ op: "zzz" })).code).toBe(400);
  });
});

test("실제 응답 형식(2026.12.4. 확인) — 층별개요는 세부 용도명, 코드 앞 2자리로 분류", () => {
  // 개포동 12 대치아파트 214동·노유자 건물 일부
  const data = {
    titles: [
      T({ pk: "10241918", dongNm: "214", mainPurps: "공동주택", mainPurpsCd: "02000", etcPurps: "아파트", grnd: 2, ugrnd: 1, totArea: 1058.66, hhld: 149, pmsDay: "1990-08-18" }),
      T({ pk: "102417005", mainPurps: "노유자시설", mainPurpsCd: "11000", etcPurps: "노유자시설", grnd: 2, totArea: 600 }),
    ],
    floors: [
      F("10", 1, "부대시설", "지하실", 208.28, { pk: "10241918", mainPurpsCd: "02009" }),
      F("20", 1, "아파트", "아파트", 425.19, { pk: "10241918", mainPurpsCd: "02001" }),
      F("20", 2, "아파트", "아파트", 425.19, { pk: "10241918", mainPurpsCd: "02001" }),
      F("20", 1, "영유아보육시설", "유아원,유희실", 291.93, { pk: "102417005", mainPurpsCd: "11101" }),
      F("20", 1, "기타노유자시설", "관리사무소", 131.84, { pk: "102417005", mainPurpsCd: "11999" }),
      F("20", 2, "기타노유자시설", "복도계단,화장실", 122.48, { pk: "102417005", mainPurpsCd: "11999" }),
      F("20", 2, "이(미)용원", "미용실", 33.57, { pk: "102417005", mainPurpsCd: "03007" }),
    ],
    pms: [],
  };
  const a = toExisting(data, data.titles[0], EMPTY);
  expect(a.use).toBe("apt");
  expect(a.unsure).toEqual([]);
  expect(a.input.floors.map((f) => f.area)).toEqual(["208.28", "425.19", "425.19"]);
  const b = toExisting(data, data.titles[1], EMPTY);
  expect(b.use).toBe("mixed"); // 노유자 + 근생(미용실)
  expect(b.unsure).toEqual([]); // 영유아보육시설(이용시설)이 확인돼 기타노유자시설은 따로 묻지 않음
  const c = toExisting({ ...data, floors: data.floors.filter((f) => f.mainPurps === "기타노유자시설") }, data.titles[1], EMPTY);
  expect(c.unsure).toEqual(["1층·2층 기타노유자시설: 노유자시설 종류(생활시설·이용시설) 확인"]); // 같은 사유는 한 줄
});
