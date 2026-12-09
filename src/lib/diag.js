// (v2.61.0) 오류 신고에 자동으로 붙이는 화면 정보 — 버전·화면 크기·브라우저·지금 탭·최근 오류(최대 15건)
// 개인정보(이름·연락처)는 넣지 않음. 건축물대장 탭은 고른 주소와 업소 조회 상태 요약만.
import { EDITION } from "./edition";

const buf = [];
const ctx = {};
const nowKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 19).replace("T", " ");

export function logDiag(kind, msg) {
  buf.push(`${nowKST()} [${kind}] ${String(msg == null ? "" : msg).slice(0, 200)}`);
  if (buf.length > 15) buf.shift();
}
export function setDiagCtx(key, val) {
  if (val == null) delete ctx[key];
  else ctx[key] = val;
}
let installed = false;
export function installDiag() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => logDiag("error", `${e.message || "오류"} @${String(e.filename || "").split("/").pop()}:${e.lineno || ""}`));
  window.addEventListener("unhandledrejection", (e) => logDiag("promise", (e.reason && (e.reason.message || e.reason)) || "거부"));
}
const ls = (k) => {
  try {
    return localStorage.getItem(k) || "";
  } catch (e) {
    return "";
  }
};
/** 지금 화면 정보 */
export function diagEnv(extra = {}) {
  const w = typeof window !== "undefined" ? window : {};
  const nav = w.navigator || {};
  const mm = (q) => {
    try {
      return !!(w.matchMedia && w.matchMedia(q).matches);
    } catch (e) {
      return false;
    }
  };
  return {
    edition: EDITION,
    path: (w.location && w.location.pathname) || "",
    ...extra,
    etcSub: ls("hfls_etc_sub"),
    at: nowKST(),
    ua: String(nav.userAgent || "").slice(0, 180),
    screen: w.screen ? `${w.screen.width}x${w.screen.height}` : "",
    view: `${w.innerWidth || 0}x${w.innerHeight || 0}@${w.devicePixelRatio || 1}`,
    dark: mm("(prefers-color-scheme: dark)"),
    app: mm("(display-mode: standalone)"),
    online: nav.onLine !== false,
    ctx: JSON.parse(JSON.stringify(ctx)),
    log: buf.slice(),
  };
}
/** 한 줄 요약(신고 창·신고함 표시용) */
export function diagLine(env) {
  if (!env) return "";
  const b = /Edg\//.test(env.ua) ? "Edge" : /Whale/.test(env.ua) ? "Whale" : /SamsungBrowser/.test(env.ua) ? "삼성 인터넷" : /Chrome\//.test(env.ua) ? "Chrome" : /Safari\//.test(env.ua) ? "Safari" : /Firefox/.test(env.ua) ? "Firefox" : "기타";
  const os = /Android/.test(env.ua) ? "Android" : /iPhone|iPad/.test(env.ua) ? "iOS" : /Windows/.test(env.ua) ? "Windows" : /Mac OS/.test(env.ua) ? "Mac" : "";
  return [env.edition === "public" ? "일반용" : "공무원용", env.tab, `${os} ${b}`.trim(), env.view, env.dark ? "다크" : "", env.log && env.log.length ? `최근 오류 ${env.log.length}건` : ""].filter(Boolean).join(" · ");
}
