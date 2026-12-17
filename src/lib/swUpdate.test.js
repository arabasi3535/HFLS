// (v2.38.21) 새 버전 적용 흐름 — 옛 화면에 머물지 않게
import fs from "fs";
import path from "path";
import { installUpdateFlow, canAutoReload, RELOAD_KEY, BAR_ID } from "./swUpdate";

function fakeEnv({ controller = {}, version = "2.38.21" } = {}) {
  const swListeners = {};
  const posted = [];
  const sw = {
    controller,
    addEventListener: (t, f) => ((swListeners[t] = swListeners[t] || []).push(f)),
    regAsked: 0,
    getRegistration() {
      sw.regAsked += 1;
      return Promise.resolve({ update: () => {} });
    },
  };
  if (controller) controller.postMessage = (m) => posted.push(m);
  const reload = jest.fn();
  const store = {};
  const win = {
    location: { reload },
    sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)) },
  };
  let t = 1_000_000;
  const flow = installUpdateFlow({ win, doc: document, sw, version, now: () => t });
  const emit = (type, data) => (swListeners[type] || []).forEach((f) => f({ data }));
  return { flow, emit, reload, store, posted, sw, advance: (ms) => (t += ms) };
}

afterEach(() => {
  const b = document.getElementById(BAR_ID);
  if (b) b.remove();
});

test("손대기 전에 새 버전 알림이 오면 바로 새로고침", () => {
  const env = fakeEnv();
  env.emit("message", { type: "hfls-new" });
  expect(env.reload).toHaveBeenCalledTimes(1);
  expect(env.store[RELOAD_KEY]).toBeTruthy();
});

test("쓰는 중이면 새로고침하지 않고 위쪽 띠로 알림 → 누르면 적용", () => {
  const env = fakeEnv();
  document.dispatchEvent(new Event("pointerdown"));
  env.emit("message", { type: "hfls-new" });
  expect(env.reload).not.toHaveBeenCalled();
  const bar = document.getElementById(BAR_ID);
  expect(bar).not.toBeNull();
  expect(bar.textContent).toContain("새 버전");
  bar.click();
  expect(env.reload).toHaveBeenCalledTimes(1);
});

test("쓰는 중에 받은 새 버전은 앱으로 돌아올 때 자동 적용", () => {
  const env = fakeEnv();
  document.dispatchEvent(new Event("keydown"));
  env.emit("message", { type: "hfls-new" });
  expect(env.reload).not.toHaveBeenCalled();
  document.dispatchEvent(new Event("visibilitychange")); // jsdom visibilityState = visible
  expect(env.reload).toHaveBeenCalledTimes(1);
});

test("새로고침 직후(30초 안)에는 되풀이하지 않음", () => {
  const store = { [RELOAD_KEY]: "1000" };
  const s = { getItem: (k) => store[k] || null };
  expect(canAutoReload(s, 1000 + 5000)).toBe(false);
  expect(canAutoReload(s, 1000 + 31000)).toBe(true);
  expect(canAutoReload({ getItem: () => null }, 5)).toBe(true);
});

test("새 서비스워커가 넘겨받으면 버전을 물어보고, 다를 때만 적용", () => {
  const env = fakeEnv({ version: "2.38.21" });
  env.emit("controllerchange");
  expect(env.posted).toEqual([{ type: "hfls-ver" }]);
  env.emit("message", { type: "hfls-ver", ver: "hfls-v2.38.21" }); // 이미 새 화면
  expect(env.reload).not.toHaveBeenCalled();
  env.emit("message", { type: "hfls-ver", ver: "hfls-v2.38.22" });
  expect(env.reload).toHaveBeenCalledTimes(1);
});

test("첫 설치(넘겨받기 전 서비스워커 없음)는 새 버전으로 보지 않음", () => {
  const env = fakeEnv({ controller: null });
  env.emit("controllerchange");
  expect(env.reload).not.toHaveBeenCalled();
});

test("앱으로 돌아오면 서비스워커 새 판 확인", async () => {
  const env = fakeEnv();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(env.sw.regAsked).toBeGreaterThan(0);
});

// ── 서비스워커(public/sw.js): 네트워크가 빠르면 새 화면, 늦으면 보관본 ──
// (v2.38.25) 서비스워커는 앱 화면(id="root"와 main.js가 있는 화면)만 쓰므로 시험용 화면도 그렇게 만듦
const OLD = '<html><script src="/static/js/main.old.js"></script><div id="root"></div></html>';
const NEW = '<html><script src="/static/js/main.new.js"></script><div id="root"></div></html>';

function loadSw({ netDelay, netHtml = NEW }) {
  const listeners = {};
  const store = new Map();
  const mkRes = (body, type = "text/html") => {
    const r = {
      ok: true,
      status: 200,
      body,
      headers: { get: (k) => (k.toLowerCase() === "content-type" ? type : null) },
      clone: () => mkRes(body, type),
      text: async () => body,
    };
    return r;
  };
  store.set("/index.html", mkRes(OLD));
  const cache = {
    match: async (k) => store.get(typeof k === "string" ? k : k.url) || null,
    put: async (k, v) => store.set(typeof k === "string" ? k : k.url, v),
    keys: async () => [],
    delete: async () => true,
    add: async () => {},
    addAll: async () => {},
  };
  const env = {
    self: {
      addEventListener: (t, f) => (listeners[t] = f),
      location: { origin: "https://x.test" },
      clients: { matchAll: async () => [], claim: async () => {} },
      skipWaiting: async () => {},
    },
    caches: { open: async () => cache, keys: async () => [] },
    fetch: () => new Promise((r) => setTimeout(() => r(mkRes(netHtml)), netDelay)),
  };
  const src = fs.readFileSync(path.join(__dirname, "../../public/sw.js"), "utf8");
  // eslint-disable-next-line no-new-func
  new Function("self", "caches", "fetch", "URL", src)(env.self, env.caches, env.fetch, URL);
  return { listeners };
}

async function navigate(listeners) {
  let resp;
  const waits = [];
  listeners.fetch({
    request: { method: "GET", url: "https://x.test/", mode: "navigate" },
    respondWith: (p) => (resp = p),
    waitUntil: (p) => waits.push(p),
  });
  const r = await resp;
  return r.body;
}

test("서비스워커: 네트워크가 빨리 답하면 보관본 대신 새 화면으로 엶", async () => {
  const { listeners } = loadSw({ netDelay: 20 });
  expect(await navigate(listeners)).toBe(NEW);
});

test("서비스워커: 네트워크가 늦으면(행정망 등) 보관본으로 먼저 엶", async () => {
  const { listeners } = loadSw({ netDelay: 3000 });
  expect(await navigate(listeners)).toBe(OLD);
}, 8000);
