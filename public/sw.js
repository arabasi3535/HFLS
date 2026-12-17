/* 서비스워커 — 오프라인·느린 망(행정망 등) 대비
 * (v2.69.3) 행정망에서 「느려짐 · 예전 버전으로 열리며 멈춤」 대응
 *  · 화면(HTML): 네트워크 우선이되 3초 안에 답이 없으면 보관본으로 먼저 열고, 뒤에서 받은 새 화면은 다음에 쓰도록 보관
 *    → 새 화면을 받으면 열린 창에 「새 버전」 알림(누르면 새로고침)
 *  · 정적 파일(/static): 버전과 상관없이 한 보관함(hfls-static)에 계속 보관 — 예전 화면이 열려도 그 화면의 파일이 남아 있어 멈추지 않음
 *  · 설치 때 그 버전 화면이 처음 쓰는 파일(main.js·main.css)을 미리 받아 둠
 * (v2.74.1) 행정망에서 「한참 걸려 열림」 대응 — 화면(HTML)은 보관본이 있으면 기다리지 않고 바로 열고,
 *  새 화면은 뒤에서 받아 보관(다음 방문 반영) · 바뀌었으면 열린 창에 「새 버전」 알림(누르면 새로고침)
 *  · 보관본이 없을 때(첫 방문)만 네트워크를 기다림
 * (v2.38.22) 아이콘·마크 그림·글자 인식(/icons·/kfi·/ocr)은 파일 이름이 버전마다 같아 한 번 보관하면 바뀌어도 옛것이 계속 쓰였음
 *  → 따로 보관(hfls-files)하고, 보관본으로 바로 보여 주되 뒤에서 새로 받아 바뀌었으면 다음 번부터 새 파일(재검증은 ETag로 가볍게)
 * (v2.38.21) 「배포했는데 옛 화면」 대응 — 네트워크가 1.2초 안에 답하면 새 화면으로 바로 열고, 늦을 때만 보관본으로 먼저 엶
 *  · 보관본으로 열린 뒤 새 화면을 받으면 앱(src/lib/swUpdate.js)이 알아서 적용(아직 손대지 않았으면 바로, 아니면 다음에 앱으로 돌아올 때)
 */
const VER = "hfls-v2.38.24";
const PAGE = `${VER}-page`;
const STATIC = "hfls-static";
const FILES = "hfls-files"; // (v2.38.22) 이름이 고정된 파일(/icons·/kfi·/ocr) — 보관본을 쓰고 뒤에서 새로 받아 둠
const FIXED = ["/icons/", "/kfi/", "/ocr/"];
const isFixed = (path) => FIXED.some((p) => path.startsWith(p));
const KEEP = 160; // 정적 보관함 최대 개수(오래된 것부터 지움)
const QUICK_MS = 1200; // (v2.38.21) 화면(HTML)을 네트워크에서 기다리는 최대 시간 — 넘으면 보관본으로 먼저 엶

const assetsOf = (html) => [...new Set([...String(html).matchAll(/(?:src|href)="(\/static\/[^"]+)"/g)].map((m) => m[1]))];

async function trim() {
  const c = await caches.open(STATIC);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - KEEP; i++) await c.delete(keys[i]);
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const page = await caches.open(PAGE);
      const res = await fetch("/", { cache: "no-store" });
      const html = await res.clone().text();
      await page.put("/index.html", res);
      await page.addAll(["/manifest.json"]).catch(() => {});
      const files = await caches.open(FILES);
      await files.addAll(["/icons/icon-192.png", "/icons/icon-512.png"]).catch(() => {});
      const st = await caches.open(STATIC);
      await Promise.all(assetsOf(html).map((u) => st.match(u).then((hit) => hit || st.add(u)).catch(() => {})));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // 예전 버전의 화면 보관함만 지움(정적 보관함 hfls-static·고정 이름 보관함 hfls-files는 남김)
      await Promise.all(keys.filter((k) => k !== PAGE && k !== STATIC && k !== FILES).map((k) => caches.delete(k)));
      // (v2.38.22) 예전 판이 정적 보관함에 넣어 둔 고정 이름 파일은 비움(다음에 hfls-files로 새로 받음)
      const st = await caches.open(STATIC);
      const old = (await st.keys()).filter((r) => isFixed(new URL(r.url).pathname));
      await Promise.all(old.map((r) => st.delete(r)));
      await trim();
      await self.clients.claim();
    })()
  );
});

let pendingNew = false; // (v2.74.1) 보관본으로 연 뒤 새 화면을 받았는지 — 늦게 뜬 창이 물어보면 알려 줌

async function tell() {
  const list = await self.clients.matchAll({ type: "window" });
  list.forEach((c) => c.postMessage({ type: "hfls-new" }));
}

// (v2.74.1) 창이 뜨자마자 「새 버전 있나요?」(hfls-hello)를 물으면 답함 — 새 화면을 창보다 먼저 받은 경우에도 알림이 뜨게
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "hfls-hello" && pendingNew && e.source) e.source.postMessage({ type: "hfls-new" });
  // (v2.38.21) 창이 이 서비스워커의 버전을 물으면 답함 — 창보다 새 버전이면 창이 새 화면을 적용
  if (e.data && e.data.type === "hfls-ver" && e.source) e.source.postMessage({ type: "hfls-ver", ver: VER });
});

/** 받은 새 화면을 보관하고, 그 화면이 쓰는 정적 파일도 미리 받아 둠 */
async function keepPage(res, servedOld) {
  if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return;
  const html = await res.clone().text();
  const page = await caches.open(PAGE);
  const old = await page.match("/index.html");
  const oldHtml = old ? await old.text() : "";
  await page.put("/index.html", res);
  const st = await caches.open(STATIC);
  await Promise.all(assetsOf(html).map((u) => st.match(u).then((hit) => hit || st.add(u)).catch(() => {})));
  if (servedOld && oldHtml && oldHtml !== html) {
    pendingNew = true;
    await tell();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // 조회·통계·신고는 항상 네트워크
  if (url.pathname.startsWith("/docs/")) return; // 실무 자료 PDF 등은 브라우저에 맡김
  if (url.pathname === "/sw.js") return;

  if (req.mode === "navigate") {
    e.respondWith(
      (async () => {
        const page = await caches.open(PAGE);
        const cached = await page.match("/index.html");
        const net = fetch(req);
        if (!cached) {
          const res = await net;
          e.waitUntil(keepPage(res.clone(), false).catch(() => {}));
          return res;
        }
        pendingNew = false; // 지금 여는 보관본이 가장 최근에 받은 화면
        // (v2.38.21) 네트워크가 짧은 시간(QUICK_MS) 안에 답하면 새 화면으로 바로 열기 — 배포 직후에도 옛 화면에 머물지 않음
        const quick = await Promise.race([net.catch(() => null), new Promise((r) => setTimeout(() => r(null), QUICK_MS))]);
        if (quick && quick.ok && (quick.headers.get("content-type") || "").includes("text/html")) {
          e.waitUntil(keepPage(quick.clone(), false).catch(() => {}));
          return quick;
        }
        // 늦으면(행정망 등) 보관본으로 바로 열고, 새 화면은 뒤에서 받아 보관(바뀌었으면 「새 버전」 알림 → 앱이 자동 적용)
        e.waitUntil(
          net
            .then((res) => (res.status < 500 ? keepPage(res, true) : null))
            .catch(() => {})
        );
        return cached;
      })()
    );
    return;
  }

  if (isFixed(url.pathname)) {
    // (v2.38.22) 보관본이 있으면 바로 쓰고, 뒤에서 새로 받아 바뀐 파일로 바꿔 둠(다음 번 반영)
    e.respondWith(
      (async () => {
        const fc = await caches.open(FILES);
        const hit = await fc.match(req);
        const fresh = fetch(req, { cache: "no-cache" }).then((res) => (res.ok ? fc.put(req, res.clone()).then(() => res) : res));
        if (hit) {
          e.waitUntil(fresh.catch(() => {}));
          return hit;
        }
        return fresh;
      })()
    );
    return;
  }

  if (url.pathname.startsWith("/static/")) {
    e.respondWith(
      (async () => {
        const st = await caches.open(STATIC);
        const hit = await st.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) e.waitUntil(st.put(req, res.clone()).then(trim).catch(() => {}));
        return res;
      })()
    );
    return;
  }

  e.respondWith(
    (async () => {
      const page = await caches.open(PAGE);
      try {
        return await fetch(req);
      } catch (err) {
        const hit = await page.match(req);
        if (hit) return hit;
        throw err;
      }
    })()
  );
});
