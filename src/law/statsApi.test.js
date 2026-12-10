// (v2.64.0) 방문 통계 — 판별(공무원용·일반용) 기록과 관리자 조회
describe("api/stats — 판별 방문 통계", () => {
  let api;
  let store;
  const hll = {};
  const fakeRedis = async (url, init) => {
    const cmds = JSON.parse(init.body);
    const out = cmds.map(([c, k, ...a]) => {
      if (c === "GET") return { result: store[k] == null ? null : String(store[k]) };
      if (c === "INCR") return { result: (store[k] = (Number(store[k]) || 0) + 1) };
      if (c === "SETNX") { if (store[k] == null) store[k] = a[0]; return { result: 1 }; }
      if (c === "PFADD") { (hll[k] = hll[k] || new Set()).add(a[0]); return { result: 1 }; }
      if (c === "PFCOUNT") return { result: hll[k] ? hll[k].size : 0 };
      return { result: 1 };
    });
    return { ok: true, json: async () => out };
  };
  beforeEach(() => {
    store = {};
    Object.keys(hll).forEach((k) => delete hll[k]);
    process.env.KV_REST_API_URL = "https://redis.test";
    process.env.KV_REST_API_TOKEN = "T";
    process.env.ADMIN_PW = "admin!";
    global.fetch = jest.fn(fakeRedis);
    jest.resetModules();
    api = require("../../api/stats.js");
  });
  afterEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.ADMIN_PW;
  });
  const call = async (method, query = {}, headers = {}, ip = "1.1.1.1") => {
    const res = { code: 200, j: null, status(c) { this.code = c; return this; }, json(b) { this.j = b; return this; }, end() { return this; }, setHeader() {} };
    await api({ method, query, headers: { "x-forwarded-for": ip, ...headers } }, res);
    return res;
  };

  test("판별 방문·방문자(같은 IP 하루 1명)·전체", async () => {
    await call("POST", { ed: "gov" }, {}, "1.1.1.1");
    await call("POST", { ed: "gov" }, {}, "1.1.1.1");
    await call("POST", { ed: "gov" }, {}, "2.2.2.2");
    await call("POST", { ed: "open" }, {}, "3.3.3.3");
    await call("POST", {}, {}, "4.4.4.4"); // 옛 화면 — 전체에만
    const r = await call("GET", { op: "detail", days: "7" }, { "x-admin-pw": "admin!" });
    expect(r.code).toBe(200);
    expect(r.j.total).toBe(5);
    expect(r.j.totals).toEqual({ gov: 3, open: 1 });
    const t = r.j.rows[0];
    expect(t.all).toBe(5);
    expect(t.gov).toMatchObject({ visits: 3, visitors: 2 });
    expect(t.open).toMatchObject({ visits: 1, visitors: 1 });
    expect(r.j.rows).toHaveLength(7);
    expect(r.j.since).toBe(t.day);
  });
  test("관리자만 — 비밀번호 없거나 틀리면 401, 공개 조회는 전체 숫자만", async () => {
    expect((await call("GET", { op: "detail" })).code).toBe(401);
    expect((await call("GET", { op: "detail" }, { "x-admin-pw": "x" })).code).toBe(401);
    const pub = await call("GET");
    expect(Object.keys(pub.j).sort()).toEqual(["configured", "date", "today", "total"]);
  });
});
