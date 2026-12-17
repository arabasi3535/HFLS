/* (v2.38.25) 서비스워커 — 망 중간(보안 장비 등)의 안내·차단 화면을 앱 화면으로 보관하거나 「새 버전」으로 여기지 않음 */
const fs = require("fs");
const path = require("path");

const APP = (h) => `<!doctype html><html><head><script defer="defer" src="/static/js/main.${h}.js"></script><link href="/static/css/main.${h}.css" rel="stylesheet"></head><body><div id="root"></div></body></html>`;
const BLOCK = "<html><body>보안 정책에 따라 차단된 사이트입니다</body></html>";

function loadSw(net) {
  const listeners = {};
  const stores = {};
  const told = [];
  const mkRes = (body, type = "text/html; charset=utf-8", ok = true) => ({ ok, status: ok ? 200 : 503, body, headers: { get: () => type }, clone: () => mkRes(body, type, ok), text: async () => body });
  const keyOf = (k) => (typeof k === "string" ? k : k.url);
  const open = async (name) => {
    if (!stores[name]) stores[name] = new Map();
    const m = stores[name];
    return {
      match: async (k) => m.get(keyOf(k)) || undefined,
      put: async (k, v) => m.set(keyOf(k), v),
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (k) => m.delete(keyOf(k)),
      add: async () => {},
      addAll: async () => {},
    };
  };
  const env = {
    self: {
      addEventListener: (t, f) => (listeners[t] = f),
      location: { origin: "https://x.test" },
      clients: { matchAll: async () => [{ postMessage: (m) => told.push(m) }], claim: async () => {} },
      skipWaiting: async () => {},
    },
    caches: { open, keys: async () => Object.keys(stores), delete: async (n) => delete stores[n] },
    fetch: async (req) => mkRes(net(keyOf(req))),
  };
  const src = fs.readFileSync(path.join(__dirname, "../../public/sw.js"), "utf8");
  const ver = /const VER = "([^"]+)"/.exec(src)[1];
  // eslint-disable-next-line no-new-func
  new Function("self", "caches", "fetch", "URL", src)(env.self, env.caches, env.fetch, URL);
  return { listeners, stores, open, mkRes, told, page: `${ver}-page` };
}

async function nav(sw) {
  let resp;
  const waits = [];
  sw.listeners.fetch({ request: { method: "GET", url: "https://x.test/", mode: "navigate" }, respondWith: (p) => (resp = p), waitUntil: (p) => waits.push(p) });
  const r = await resp;
  await Promise.all(waits);
  return r.body;
}

test("서비스워커: 망 중간 안내 화면이 오면 보관해 둔 앱 화면으로 열고, 안내 화면은 보관하지 않음", async () => {
  const sw = loadSw(() => BLOCK);
  (await sw.open(sw.page)).put("/index.html", sw.mkRes(APP("aaa")));
  expect(await nav(sw)).toBe(APP("aaa"));
  expect((await (await sw.open(sw.page)).match("/index.html")).body).toBe(APP("aaa"));
  expect(sw.told).toEqual([]);
});

test("서비스워커: 같은 판인데 글자만 조금 다른 화면은 새 버전으로 알리지 않음", async () => {
  const sw = loadSw(() => APP("aaa").replace("</body>", "<script>/*proxy*/</script></body>"));
  (await sw.open(sw.page)).put("/index.html", sw.mkRes(APP("aaa")));
  await nav(sw);
  expect(sw.told).toEqual([]);
  expect((await (await sw.open(sw.page)).match("/index.html")).body).toBe(APP("aaa"));
});

test("서비스워커: 판이 바뀐 앱 화면은 바로 열고 보관함도 바꿈", async () => {
  const sw = loadSw(() => APP("bbb"));
  (await sw.open(sw.page)).put("/index.html", sw.mkRes(APP("aaa")));
  expect(await nav(sw)).toBe(APP("bbb"));
  expect((await (await sw.open(sw.page)).match("/index.html")).body).toBe(APP("bbb"));
});

test("서비스워커: 설치 때 앱 화면을 못 받으면 설치를 그만둠(지금 쓰던 판 유지)", async () => {
  const sw = loadSw(() => BLOCK);
  let done;
  sw.listeners.install({ waitUntil: (p) => (done = p) });
  await expect(done).rejects.toThrow();
  expect(sw.stores[sw.page] ? sw.stores[sw.page].size : 0).toBe(0);
});
