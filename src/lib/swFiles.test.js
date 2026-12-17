/* (v2.38.22) 서비스워커 — 이름이 고정된 파일(/icons·/kfi·/ocr)은 보관본을 쓰되 뒤에서 새로 받아 둠 */
const fs = require("fs");
const path = require("path");

function loadSw({ net = (url) => `new:${url}` } = {}) {
  const listeners = {};
  const stores = {};
  const mkRes = (body) => ({ ok: true, status: 200, body, headers: { get: () => "image/png" }, clone: () => mkRes(body), text: async () => body });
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
  const fetches = [];
  const env = {
    self: {
      addEventListener: (t, f) => (listeners[t] = f),
      location: { origin: "https://x.test" },
      clients: { matchAll: async () => [], claim: async () => {} },
      skipWaiting: async () => {},
    },
    caches: { open, keys: async () => Object.keys(stores), delete: async (n) => delete stores[n] },
    fetch: async (req, opt) => {
      fetches.push({ url: keyOf(req), opt });
      return mkRes(net(keyOf(req)));
    },
  };
  const src = fs.readFileSync(path.join(__dirname, "../../public/sw.js"), "utf8");
  // eslint-disable-next-line no-new-func
  new Function("self", "caches", "fetch", "URL", src)(env.self, env.caches, env.fetch, URL);
  return { listeners, stores, open, fetches, mkRes };
}

async function get(listeners, url) {
  let resp;
  const waits = [];
  listeners.fetch({ request: { method: "GET", url, mode: "no-cors" }, respondWith: (p) => (resp = p), waitUntil: (p) => waits.push(p) });
  const r = await resp;
  await Promise.all(waits);
  return r.body;
}

test("서비스워커: 고정 이름 파일은 보관본을 바로 쓰고, 뒤에서 받은 새 파일로 바꿔 둠", async () => {
  const sw = loadSw();
  const u = "https://x.test/kfi/mark-kfi.png";
  (await sw.open("hfls-files")).put(u, sw.mkRes("old"));
  expect(await get(sw.listeners, u)).toBe("old"); // 이번엔 보관본
  expect(sw.fetches.find((f) => f.url === u).opt).toEqual({ cache: "no-cache" }); // 서버에 다시 확인
  expect(await get(sw.listeners, u)).toBe(`new:${u}`); // 다음 번엔 새 파일
});

test("서비스워커: 보관본이 없으면 받아서 쓰고 보관", async () => {
  const sw = loadSw();
  const u = "https://x.test/ocr/worker.min.js";
  expect(await get(sw.listeners, u)).toBe(`new:${u}`);
  expect((await (await sw.open("hfls-files")).match(u)).body).toBe(`new:${u}`);
});

test("서비스워커: /static 파일은 예전처럼 한 번 받으면 보관본만 씀(이름에 해시가 있음)", async () => {
  const sw = loadSw();
  const u = "https://x.test/static/js/main.abc123.js";
  (await sw.open("hfls-static")).put(u, sw.mkRes("kept"));
  expect(await get(sw.listeners, u)).toBe("kept");
  expect(sw.fetches.length).toBe(0);
});

test("서비스워커: 새 판이 켜지면 옛 화면 보관함과 정적 보관함 속 고정 이름 파일만 비움", async () => {
  const sw = loadSw();
  (await sw.open("hfls-v2.38.21-page")).put("/index.html", sw.mkRes("x"));
  const st = await sw.open("hfls-static");
  st.put("https://x.test/static/js/main.abc.js", sw.mkRes("js"));
  st.put("https://x.test/icons/icon-192.png", sw.mkRes("icon"));
  (await sw.open("hfls-files")).put("https://x.test/ocr/a.js", sw.mkRes("a"));
  let done;
  sw.listeners.activate({ waitUntil: (p) => (done = p) });
  await done;
  expect(sw.stores["hfls-v2.38.21-page"]).toBeUndefined();
  expect([...sw.stores["hfls-static"].keys()]).toEqual(["https://x.test/static/js/main.abc.js"]);
  expect(sw.stores["hfls-files"].size).toBe(1);
});
