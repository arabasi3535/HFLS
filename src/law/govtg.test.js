// (v2.38.28) 공무원용 사용 신청 → 텔레그램 알림(api/auth.js, api/_telegram.js) — 저장소·텔레그램은 가짜로
const TOKEN = "123456789:AAFakeTokenForTestsOnly_abcdefghijk";
describe("api/auth — 사용 신청 텔레그램 알림", () => {
  let api;
  let store;
  let sent;
  let tgMode;
  const fakeRedis = (init) => {
    const cmds = JSON.parse(init.body);
    const out = cmds.map(([c, k, ...a]) => {
      if (c === "GET") return { result: store[k] == null ? null : store[k] };
      if (c === "INCR") return { result: (store[k] = (Number(store[k]) || 0) + 1) };
      if (c === "LPUSH") return { result: (store[k] = [a[0], ...(store[k] || [])]).length };
      if (c === "LRANGE") return { result: store[k] || [] };
      return { result: 1 };
    });
    return { ok: true, status: 200, json: async () => out };
  };
  const fakeFetch = async (url, init) => {
    if (String(url).startsWith("https://api.telegram.org/")) {
      const method = String(url).split("/").pop();
      const body = JSON.parse(init.body);
      if (tgMode === "hang") return new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(Object.assign(new Error("abort"), { name: "AbortError" }))));
      if (tgMode === "down") throw new Error("network");
      if (tgMode === "bad") return { ok: false, status: 401, json: async () => ({ ok: false, description: `Unauthorized ${TOKEN}` }) };
      if (method === "sendMessage") {
        sent.push(body);
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
      }
      if (method === "getUpdates") return { ok: true, status: 200, json: async () => ({ ok: true, result: [{ update_id: 1, message: { chat: { id: 555111, type: "private", first_name: "주인" } } }] }) };
    }
    return fakeRedis(init);
  };
  beforeEach(() => {
    store = {};
    sent = [];
    tgMode = "ok";
    process.env.KV_REST_API_URL = "https://redis.test";
    process.env.KV_REST_API_TOKEN = "T";
    process.env.ADMIN_PW = "admin!";
    process.env.GOV_PW = "TEST-PW-1";
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.TELEGRAM_CHAT_ID = "555111";
    global.fetch = jest.fn(fakeFetch);
    jest.resetModules();
    api = require("../../api/auth.js");
  });
  afterEach(() => {
    ["KV_REST_API_URL", "KV_REST_API_TOKEN", "ADMIN_PW", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"].forEach((k) => delete process.env[k]);
  });
  const call = async (method, body, query = {}, headers = {}) => {
    const res = { code: 200, j: null, status(c) { this.code = c; return this; }, json(b) { this.j = b; return this; }, end() { return this; }, setHeader() {} };
    await api({ method, body, query, headers: { "x-forwarded-for": "3.3.3.3", ...headers } }, res);
    return res;
  };
  const apply = () => call("POST", { apply: { name: "가나소방서 홍길동", phone: "010-1234-5678", msg: "예방 업무 비밀 내용", agree: true } });
  const items = () => (store["hfls:gov:req"] || []).map((x) => JSON.parse(x));

  test("신청 저장 뒤 알림 — 이름만, 연락처·내용·토큰 없음", async () => {
    expect((await apply()).j).toEqual({ ok: true });
    expect(items()).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].chat_id).toBe("555111");
    expect(sent[0].text).toContain("새 공무원용 사용신청 1건 (가나소방서 홍길동)");
    expect(sent[0].text).not.toContain("010");
    expect(sent[0].text).not.toContain("비밀 내용");
  });
  test("환경변수가 하나라도 없으면 보내지 않고 신청은 성공", async () => {
    delete process.env.TELEGRAM_CHAT_ID;
    expect((await apply()).j).toEqual({ ok: true });
    delete process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_CHAT_ID = "555111";
    expect((await apply()).j).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    expect(items()).toHaveLength(2);
    expect(global.fetch.mock.calls.some(([u]) => String(u).includes("telegram"))).toBe(false);
  });
  test("텔레그램 장애·응답 없음·토큰 오류여도 신청은 성공", async () => {
    for (const m of ["down", "bad", "hang"]) {
      tgMode = m;
      expect((await apply()).j).toEqual({ ok: true });
    }
    expect(items()).toHaveLength(3);
  }, 15000);
  test("관리자 설정 확인 — 관리자만, 받는 사람 번호 목록, 시험 알림, 토큰은 응답에 없음", async () => {
    expect((await call("GET", undefined, { op: "tg" })).code).toBe(401);
    const r = await call("GET", undefined, { op: "tg" }, { "x-admin-pw": "admin!" });
    expect(r.j).toMatchObject({ token: true, chat: true, chats: [{ id: "555111", name: "주인", type: "private" }] });
    expect(sent).toHaveLength(0);
    const t = await call("GET", undefined, { op: "tg", test: "1" }, { "x-admin-pw": "admin!" });
    expect(t.j.test).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    tgMode = "bad";
    const b = await call("GET", undefined, { op: "tg", test: "1" }, { "x-admin-pw": "admin!" });
    expect(b.j.test.ok).toBe(false);
    for (const x of [r, t, b]) expect(JSON.stringify(x.j)).not.toContain("AAFakeToken");
  });
  test("토큰 없으면 상태만", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    const r = await call("GET", undefined, { op: "tg", test: "1" }, { "x-admin-pw": "admin!" });
    expect(r.j).toMatchObject({ token: false, chat: true, test: { ok: false } });
    expect(r.j.chats).toBeUndefined();
  });
});
