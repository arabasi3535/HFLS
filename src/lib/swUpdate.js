// (v2.38.21) 새 버전 적용 — 「배포했는데 옛 화면이 보임」 대응
//  · 서비스워커가 새 화면을 받았다고 알리면(hfls-new) 또는 이 창을 넘겨받은 새 서비스워커가 지금 화면과 다른 버전이면(hfls-ver):
//    - 아직 화면을 누르거나 입력하지 않았으면 → 바로 새로고침
//    - 이미 쓰는 중이면 → 위쪽 띠로 알리고(누르면 적용), 다른 앱에 갔다가 돌아올 때 자동 새로고침
//  · 앱으로 돌아올 때마다 서비스워커 새 판을 확인(홈 화면 앱은 다시 열지 않고 이어 쓰는 경우가 많음)
//  · 새로고침이 되풀이되지 않게 30초 안에는 다시 자동 새로고침하지 않음(sessionStorage)

export const RELOAD_KEY = "hfls:sw-reload";
export const RELOAD_GAP_MS = 30000;
export const BAR_ID = "hfls-new";

/** 자동 새로고침해도 되는지 — 최근 RELOAD_GAP_MS 안에 자동 새로고침했으면 false */
export function canAutoReload(storage, now) {
  try {
    const t = Number(storage.getItem(RELOAD_KEY) || 0);
    return !t || now - t > RELOAD_GAP_MS;
  } catch (e) {
    return false; // 저장 불가 환경은 되풀이를 막을 수 없으므로 자동 새로고침하지 않음
  }
}

function markReload(storage, now) {
  try {
    storage.setItem(RELOAD_KEY, String(now));
  } catch (e) {
    /* 무시 */
  }
}

/**
 * 새 버전 알림 흐름 설치
 * @param {{ win: Window, doc: Document, sw: ServiceWorkerContainer, version?: string, now?: () => number }} env
 * @returns {{ onNew: () => void, state: () => { touched: boolean, pending: boolean } }}
 */
export function installUpdateFlow({ win, doc, sw, version = "", now = () => Date.now() }) {
  let touched = false;
  let pending = false;
  const hadController = !!sw.controller;
  const storage = win.sessionStorage;

  const markTouched = () => {
    touched = true;
  };
  doc.addEventListener("pointerdown", markTouched, true);
  doc.addEventListener("keydown", markTouched, true);

  const reload = () => {
    markReload(storage, now());
    win.location.reload();
  };

  const showBar = () => {
    if (doc.getElementById(BAR_ID)) return;
    const b = doc.createElement("button");
    b.id = BAR_ID;
    b.type = "button";
    b.textContent = "새 버전이 나왔습니다 — 눌러서 바로 적용";
    b.style.cssText =
      "position:fixed;left:0;right:0;top:0;z-index:99999;padding:12px 16px;padding-top:calc(12px + env(safe-area-inset-top,0px));border:0;background:#1d4ed8;color:#fff;font:inherit;font-size:15px;font-weight:700;box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:pointer;text-align:center";
    b.onclick = reload;
    doc.body.appendChild(b);
  };

  const onNew = () => {
    pending = true;
    if (!touched && canAutoReload(storage, now())) {
      reload();
      return;
    }
    showBar();
  };

  sw.addEventListener("message", (e) => {
    const d = e.data;
    if (!d) return;
    if (d.type === "hfls-new") onNew();
    // 넘겨받은 서비스워커의 버전이 지금 화면과 다르면 새 버전(같으면 이미 새 화면 — 다시 새로고침하지 않음)
    if (d.type === "hfls-ver" && d.ver && version && d.ver !== `hfls-v${version}`) onNew();
  });
  // 새 서비스워커가 이 창을 넘겨받음 → 그 버전을 물어봄(첫 설치는 넘겨받기 전 서비스워커가 없으므로 제외)
  sw.addEventListener("controllerchange", () => {
    if (!hadController || !sw.controller) return;
    try {
      sw.controller.postMessage({ type: "hfls-ver" });
    } catch (err) {
      /* 무시 */
    }
  });

  doc.addEventListener("visibilitychange", () => {
    if (doc.visibilityState !== "visible") return;
    if (pending && canAutoReload(storage, now())) {
      reload();
      return;
    }
    if (typeof sw.getRegistration === "function") {
      try {
        Promise.resolve(sw.getRegistration())
          .then((r) => r && typeof r.update === "function" && r.update())
          .catch(() => {});
      } catch (err) {
        /* 무시 */
      }
    }
  });

  return { onNew, state: () => ({ touched, pending }) };
}
