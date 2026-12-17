// 서버(Vercel 함수) 호출 — 저장소 미설정·로컬 실행 시 조용히 실패
import { IS_PUBLIC } from "./edition";
import { fetchWithin } from "./later";
const json = async (r) => {
  let body = null;
  try {
    body = await r.json();
  } catch (e) {
    body = null;
  }
  return { ok: r.ok, status: r.status, body };
};

/** 사용 횟수: 같은 탭 세션당 1회만 기록, 이후는 조회 */
export async function loadStats() {
  let first = true;
  try {
    first = !sessionStorage.getItem("hfls_visit");
    sessionStorage.setItem("hfls_visit", "1");
  } catch (e) {
    /* 저장 불가 환경 */
  }
  try {
    const r = await json(await fetchWithin(first ? `/api/stats?ed=${IS_PUBLIC ? "open" : "gov"}` : "/api/stats", { method: first ? "POST" : "GET" }, 8000));
    if (!r.ok || !r.body || !r.body.configured) return null;
    return r.body;
  } catch (e) {
    return null;
  }
}

/** (v2.64.0) 관리자 — 판별 방문 통계(최근 days일) */
export async function loadStatsDetail(pw, days = 30) {
  try {
    const r = await json(await fetch(`/api/stats?op=detail&days=${days}`, { headers: { "x-admin-pw": pw } }));
    if (r.ok && r.body) return { ok: true, ...r.body };
    if (r.status === 503) return { error: "저장소(Upstash Redis)가 연결되지 않았습니다." };
    return { error: (r.body && r.body.error) || `오류 ${r.status}` };
  } catch (e) {
    return { error: "서버에 연결할 수 없습니다." };
  }
}

export async function sendReport(payload) {
  try {
    const r = await json(
      await fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
    );
    if (r.ok) return { ok: true };
    if (r.status === 503 || r.status === 404) return { ok: false, unconfigured: true };
    return { ok: false, error: (r.body && r.body.error) || `오류 ${r.status}` };
  } catch (e) {
    return { ok: false, unconfigured: true };
  }
}

export async function listReports(pw) {
  try {
    const r = await json(await fetch("/api/report", { headers: { "x-admin-pw": pw } }));
    if (r.ok) return { ok: true, ...r.body };
    if (r.status === 503 || r.status === 404) return { ok: false, error: "신고 저장소가 설정되지 않았습니다(README 「사용 통계·오류 신고 설정」 참고)." };
    return { ok: false, error: (r.body && r.body.error) || `오류 ${r.status}` };
  } catch (e) {
    return { ok: false, error: "서버에 연결할 수 없습니다." };
  }
}

export async function deleteReport(pw, id) {
  try {
    const r = await fetch(`/api/report?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-admin-pw": pw } });
    return r.ok;
  } catch (e) {
    return false;
  }
}

/** 관리자 확인: {ok} | {unset} | {unreachable} | {error} */
export async function adminAuth(pw) {
  try {
    const r = await json(await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pw }) }));
    if (!r.body || r.status === 404) return { unreachable: true };
    if (r.status === 429) return { error: r.body.error };
    if (r.body.unset) return { unset: true };
    return r.body.ok ? { ok: true, token: r.body.token || "", exp: Number(r.body.exp) || 0 } : { ok: false };
  } catch (e) {
    return { unreachable: true };
  }
}

/** (v2.38.21) 로그인 유지 표 확인: {ok:true} | {ok:false}(비밀번호가 바뀌는 등 무효) | {unreachable} */
export async function adminTokenCheck(tok) {
  try {
    const r = await json(await fetchWithin("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tok }) }, 8000));
    if (!r.body || r.status === 404 || r.status === 429 || r.status >= 500) return { unreachable: true };
    if (r.body.unset) return { ok: false };
    return { ok: !!r.body.ok };
  } catch (e) {
    return { unreachable: true };
  }
}

/** 업데이트 메모 조회 — 저장소 미설정·로컬이면 null */
export async function loadNotice() {
  try {
    const r = await json(await fetch("/api/notice"));
    if (!r.ok || !r.body || !r.body.configured) return null;
    return r.body.notice || null;
  } catch (e) {
    return null;
  }
}

/** 업데이트 메모 저장(관리자) → {ok, notice} | {error} */
export async function saveNotice(pw, version, text) {
  try {
    const r = await json(
      await fetch("/api/notice", { method: "POST", headers: { "Content-Type": "application/json", "x-admin-pw": pw }, body: JSON.stringify({ version, text }) })
    );
    if (r.ok) return { ok: true, notice: r.body && r.body.notice };
    if (r.status === 503 || r.status === 404) return { error: "저장소(Upstash Redis)가 연결되지 않아 저장할 수 없습니다." };
    return { error: (r.body && r.body.error) || `오류 ${r.status}` };
  } catch (e) {
    return { error: "서버에 연결할 수 없습니다." };
  }
}

/** (v2.49.0) 실무 자료 내려받기 횟수 — 저장소 미설정이면 null */
export async function loadDownloads() {
  try {
    const r = await json(await fetch("/api/stats?dl=all"));
    return r.ok && r.body && r.body.counts ? r.body.counts : null;
  } catch (e) {
    return null;
  }
}
/** 내려받기·열기 1회 기록(같은 IP·파일은 하루 1회) — 화면 이동을 막지 않게 sendBeacon */
export function countDownload(key) {
  const url = `/api/stats?dl=${encodeURIComponent(key)}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
  } catch (e) {
    /* 무시 */
  }
  fetch(url, { method: "POST", keepalive: true }).catch(() => {});
}
