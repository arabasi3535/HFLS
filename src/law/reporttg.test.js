// (v2.38.40) 오류 신고·의견 → 텔레그램 알림(api/report.js, api/_telegram.js) — 저장소·텔레그램은 가짜로
const TOKEN = "123456789:AAFakeTokenForTestsOnly_abcdefghijk";
describe("api/report — 오류 신고·의견 텔레그램 알림", () => {
  let api;
  let store;
  let sent;
  let tgMode;
  const fakeRedis = (init) => {
    const cmds = JSON.parse(init.body);
    const out = cmds.map(([c, k, ...a]) => {
      if (c === "INCR") return { result: (store[k] = (Number(store[k]) || 0) + 1) };
      if (c === "LPUSH") return { result: (store[k] = [a[0], ...(store[k] || [])]).length };
      if (c === "LRANGE") return { result: store[k] || [] };
      return { result: 1 };
    });
    return { ok: true, status: 200, json: async () => out };
  };
  const fakeFetch = async (url, init) => {
    if (String(url).startsWith("https://api.telegram.org/")) {
      if (tgMode === "hang") return new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(Object.assign(new Error("abort"), { name: "AbortError" }))));
      if (tgMode === "down") throw new Error("network");
      if (tgMode === "bad") return { ok: false, status: 401, json: async () => ({ ok: false, description: "Unauthorized" }) };
      sent.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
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
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.TELEGRAM_CHAT_ID = "555111";
    global.fetch = jest.fn(fakeFetch);
    jest.resetModules();
    api = require("../../api/report.js");
  });
  afterEach(() => {
    ["KV_REST_API_URL", "KV_REST_API_TOKEN", "ADMIN_PW", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"].forEach((k) => delete process.env[k]);
  });
  const post = async (body) => {
    const res = { code: 200, j: null, status(c) { this.code = c; return this; }, json(b) { this.j = b; return this; }, end() { return this; }, setHeader() {} };
    await api({ method: "POST", body, query: {}, headers: { "x-forwarded-for": "4.4.4.4" } }, res);
    return res;
  };
  const items = () => (store["hfls:reports"] || []).map((x) => JSON.parse(x));
  const body = (o) => ({ type: "판정 오류", message: "스프링클러 판정이 이상합니다 비밀본문", email: "hong@korea.kr", contact: "010-9999-8888", page: "new", snapshot: { env: { tab: "신축 건축물" } }, ...o });

  test("오류 신고 저장 뒤 알림 — 종류·화면만, 본문·이메일·연락처·첨부 없음", async () => {
    const r = await post(body());
    expect(r.j.ok).toBe(true);
    expect(items()).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].chat_id).toBe("555111");
    expect(sent[0].text).toContain("새 오류 신고 1건 (판정 오류 · 신축 건축물 화면)");
    for (const x of ["비밀본문", "hong@", "010-9999", "AAFakeToken"]) expect(sent[0].text).not.toContain(x);
  });
  test("개선 제안·기타는 「의견」, 탭 이름은 그대로", async () => {
    await post(body({ type: "개선 제안", page: "보조 계산기" }));
    await post(body({ type: "엉뚱한 값", page: "" }));
    expect(sent[0].text).toContain("새 의견 1건 (개선 제안 · 보조 계산기 화면)");
    expect(sent[1].text).toContain("새 의견 1건 (기타)");
  });
  test("내용이 짧아 거절되면 알림 없음", async () => {
    expect((await post(body({ message: "짧" }))).code).toBe(400);
    expect(sent).toHaveLength(0);
  });
  test("환경변수가 없거나 텔레그램 장애여도 접수는 성공", async () => {
    delete process.env.TELEGRAM_CHAT_ID;
    expect((await post(body())).j.ok).toBe(true);
    process.env.TELEGRAM_CHAT_ID = "555111";
    for (const m of ["down", "bad", "hang"]) {
      tgMode = m;
      expect((await post(body())).j.ok).toBe(true);
    }
    expect(items()).toHaveLength(4);
    expect(sent).toHaveLength(0);
  }, 15000);
});
