// (v2.61.0) 공무원용 로그인·사용 신청(api/auth.js) — 저장소(Redis)는 가짜로
describe("api/auth — 공무원용", () => {
  let api;
  let store;
  const fakeRedis = async (url, init) => {
    const cmds = JSON.parse(init.body);
    const out = cmds.map(([c, k, ...a]) => {
      if (c === "GET") return { result: store[k] == null ? null : store[k] };
      if (c === "SET") { store[k] = a[0]; return { result: "OK" }; }
      if (c === "INCR") return { result: (store[k] = (Number(store[k]) || 0) + 1) };
      if (c === "EXPIRE" || c === "LTRIM") return { result: 1 };
      if (c === "LPUSH") return { result: (store[k] = [a[0], ...(store[k] || [])]).length };
      if (c === "LRANGE") return { result: store[k] || [] };
      if (c === "LREM") { store[k] = (store[k] || []).filter((x) => x !== a[1]); return { result: 1 }; }
      if (c === "HGETALL") return { result: store[k] ? Object.entries(store[k]).flat() : [] };
      return { result: null };
    });
    return { ok: true, json: async () => out };
  };
  beforeEach(() => {
    store = {};
    process.env.KV_REST_API_URL = "https://redis.test";
    process.env.KV_REST_API_TOKEN = "T";
    process.env.ADMIN_PW = "admin!";
    process.env.BLD_KEY = "K";
    process.env.GOV_PW = "TEST-PW-1"; // (v2.63.1) 처음 비밀번호는 환경변수
    global.fetch = jest.fn(fakeRedis);
    jest.resetModules();
    api = require("../../api/auth.js");
  });
  afterEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.ADMIN_PW;
  });
  const call = async (method, body, query = {}, headers = {}) => {
    const res = { code: 200, j: null, headers: {}, status(c) { this.code = c; return this; }, json(b) { this.j = b; return this; }, end() { return this; }, setHeader(k, v) { this.headers[k] = v; } };
    await api({ method, body, query, headers: { "x-forwarded-for": "2.2.2.2", ...headers } }, res);
    return res;
  };

  test("처음 비밀번호(GOV_PW) TEST-PW-1 → 확인값, 관리자가 바꾸면 예전 비밀번호·확인값은 무효", async () => {
    const gov = require("../../api/_gov.js");
    const a = await call("POST", { gov: "TEST-PW-1" });
    expect(a.j).toEqual({ ok: true, token: gov.tokenOf("TEST-PW-1") });
    expect((await call("POST", { gov: "틀림" })).j.ok).toBe(false);
    expect((await call("POST", { setGov: "NEW1234" })).code).toBe(401); // 관리자 아님
    const s = await call("POST", { setGov: "NEW1234" }, {}, { "x-admin-pw": "admin!" });
    expect(s.j).toMatchObject({ ok: true, pw: "NEW1234", token: gov.tokenOf("NEW1234") });
    expect((await call("POST", { gov: "TEST-PW-1" })).j.ok).toBe(false);
    expect((await call("POST", { gov: "NEW1234" })).j.ok).toBe(true);
    expect(await gov.tokenOk(gov.tokenOf("TEST-PW-1"))).toBe(false);
    expect(await gov.tokenOk(gov.tokenOf("NEW1234"))).toBe(true);
    expect((await call("POST", { setGov: "a b" }, {}, { "x-admin-pw": "admin!" })).code).toBe(400);
  });
  test("사용 신청 — 휴대폰 번호·동의 확인, 목록은 관리자만, 삭제", async () => {
    expect((await call("POST", { apply: { name: "가나소방서 홍길동", phone: "010-12", agree: true } })).code).toBe(400);
    expect((await call("POST", { apply: { name: "가나소방서 홍길동", phone: "010-1234-5678" } })).code).toBe(400); // 동의 없음
    expect((await call("POST", { apply: { name: "가나소방서 홍길동", phone: "010-1234-5678", msg: "예방 업무", agree: true } })).j.ok).toBe(true);
    expect((await call("GET", undefined, { op: "gov" })).code).toBe(401);
    const l = await call("GET", undefined, { op: "gov" }, { "x-admin-pw": "admin!" });
    expect(l.j.pw).toBe("TEST-PW-1");
    expect(l.j.items).toEqual([expect.objectContaining({ name: "가나소방서 홍길동", phone: "010-1234-5678", msg: "예방 업무" })]);
    expect(l.j.usage).toHaveLength(7);
    const d = await call("DELETE", undefined, { id: l.j.items[0].id }, { "x-admin-pw": "admin!" });
    expect(d.j.ok).toBe(true);
    expect((await call("GET", undefined, { op: "gov" }, { "x-admin-pw": "admin!" })).j.items).toEqual([]);
  });
  test("공무원용 비밀번호 무작위 대입 — 1시간 10회 실패면 차단", async () => {
    for (let i = 0; i < 10; i += 1) await call("POST", { gov: `x${i}` });
    const r = await call("POST", { gov: "TEST-PW-1" });
    expect(r.code).toBe(429);
  });
  test("저장소를 못 읽으면(한도 초과·장애) 처음 비밀번호로 로그인되지 않음", async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: "max requests limit exceeded" }) }));
    const gov = require("../../api/_gov.js");
    expect(await gov.pwOk("TEST-PW-1")).toBe(false);
    expect(await gov.tokenOk(gov.tokenOf("TEST-PW-1"))).toBe(false);
  });
  test("관리자 로그인(기존) 유지", async () => {
    expect((await call("POST", { pw: "admin!" })).j.ok).toBe(true);
    expect((await call("POST", { pw: "x" })).j.ok).toBe(false);
  });
});
