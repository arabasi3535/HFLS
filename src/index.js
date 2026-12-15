import React from "react";
import ReactDOM from "react-dom/client";
import "./fonts/pretendard/pretendard.css"; // (v2.74.1) 글꼴을 앱 안에서 — 행정망에서 외부 서버 대기 없음
import "./styles.css";
import App from "./App";
import { installDiag } from "./lib/diag";

installDiag(); // (v2.61.0) 오류 신고에 붙일 최근 오류 기록

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// PC 브라우저: 날짜 입력칸 아무 곳이나 누르면 달력이 열리도록(휴대폰은 기본 동작으로 열림)
document.addEventListener("click", (e) => {
  const t = e.target;
  if (t && t.tagName === "INPUT" && t.type === "date" && !t.readOnly && !t.disabled && typeof t.showPicker === "function") {
    try {
      t.showPicker();
    } catch (err) {
      /* 지원하지 않는 환경은 기본 동작 */
    }
  }
});

// PWA 서비스워커 등록 (배포 빌드 + 웹 브라우저에서만. 안드로이드 앱(Capacitor)은 앱 내부에 파일이 포함되어 불필요)
if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && !window.Capacitor) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/sw.js`).catch(() => {});
  });
  // (v2.69.3) 느린 망에서 보관본으로 먼저 열렸고 새 버전을 받았으면 알림 — 누르면 새로고침
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (!e.data || e.data.type !== "hfls-new" || document.getElementById("hfls-new")) return;
    const b = document.createElement("button");
    b.id = "hfls-new";
    b.type = "button";
    b.textContent = "새 버전이 있습니다 — 눌러서 새로고침";
    b.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;padding:10px 16px;border-radius:999px;border:0;background:#1d4ed8;color:#fff;font:inherit;font-size:14px;box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:pointer";
    b.onclick = () => window.location.reload();
    document.body.appendChild(b);
  });
  if (typeof navigator.serviceWorker.startMessages === "function") navigator.serviceWorker.startMessages();
  // (v2.74.1) 보관본으로 바로 열린 경우 — 새 화면을 이미 받아 두었는지 서비스워커에 물어봄(받았으면 위 알림)
  if (navigator.serviceWorker.controller) {
    try {
      navigator.serviceWorker.controller.postMessage({ type: "hfls-hello" });
    } catch (err) {
      /* 무시 */
    }
  }
}

// (v2.69.3) 화면 조각 파일을 못 받아 멈추는 경우(새 배포 직후·끊기는 망) — 한 번만 자동 새로고침
const reloadOnce = (msg) => {
  if (!/Loading (CSS )?chunk|ChunkLoadError|Failed to fetch dynamically imported module/i.test(String(msg || ""))) return;
  try {
    if (sessionStorage.getItem("hfls:chunk-reload")) return;
    sessionStorage.setItem("hfls:chunk-reload", "1");
    setTimeout(() => sessionStorage.removeItem("hfls:chunk-reload"), 60000);
  } catch (err) {
    /* 저장 불가 환경은 새로고침하지 않음 */
    return;
  }
  window.location.reload();
};
window.addEventListener("error", (e) => reloadOnce((e && e.message) || (e && e.error && (e.error.name + " " + e.error.message))));
window.addEventListener("unhandledrejection", (e) => reloadOnce(e && e.reason && ((e.reason.name || "") + " " + (e.reason.message || e.reason))));
