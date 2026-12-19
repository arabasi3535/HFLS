// (v2.61.0) 공무원용 로그인 — 비밀번호는 이 기기에 저장해 다음부터 한 번 누르면 로그인
//  · 서버(/api/auth)가 비밀번호를 확인하고 확인값(token)을 줌 → 건축물대장 조회(/api/bld)에 k로 붙임
//  · 관리자가 비밀번호를 바꾸면 저장된 비밀번호로는 로그인되지 않음 → 새 비밀번호 입력
const KEY = "hfls_gov_v1";
const SS = "hfls_gov_in";

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null") || {};
  } catch (e) {
    return {};
  }
};
const write = (v) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch (e) {
    /* 저장 불가 환경 */
  }
};
export const savedPw = () => read().pw || "";
/** 관리자가 비밀번호를 바꾼 기기는 새 값으로 바로 저장 */
export const govSave = (pw, token) => write({ pw, token });
export const govToken = () => read().token || "";
/** 이 탭에서 이미 들어왔는지(새로고침 때 다시 누르지 않게) */
export function govInSession() {
  try {
    return sessionStorage.getItem(SS) === "1" && !!govToken();
  } catch (e) {
    return false;
  }
}
const mark = (on) => {
  try {
    if (on) sessionStorage.setItem(SS, "1");
    else sessionStorage.removeItem(SS);
  } catch (e) {
    /* 무시 */
  }
};

/** 로그인 → {ok} | {ok:false, changed?} | {error} | {offline} */
export async function govLogin(pw) {
  let r;
  try {
    r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gov: pw }) });
  } catch (e) {
    // 인터넷이 끊긴 경우: 전에 로그인한 기기면 들어가게(건축물대장 조회는 어차피 안 됨)
    if (govToken() && pw === savedPw()) {
      mark(true);
      return { ok: true, offline: true };
    }
    return { error: "서버에 연결할 수 없습니다. 인터넷 연결을 확인해 주십시오." };
  }
  let j = null;
  try {
    j = await r.json();
  } catch (e) {
    j = null;
  }
  if (r.status === 429) return { error: (j && j.error) || "잠시 후 다시 시도해 주십시오." };
  if (!j || r.status === 404) return { error: "로그인 서버가 아직 준비되지 않았습니다." };
  if (j.ok && j.token) {
    write({ pw, token: j.token });
    mark(true);
    return { ok: true };
  }
  return { ok: false, changed: !!savedPw() && pw === savedPw() };
}
/** 확인값이 무효가 됨(비밀번호 변경) → 로그인 화면으로 */
export function govLogout() {
  mark(false);
  write({ pw: savedPw() });
  try {
    window.dispatchEvent(new Event("hfls-gov-logout"));
  } catch (e) {
    /* 무시 */
  }
}
/** 저장된 비밀번호 지우기(공용 PC 등) */
export function govForget() {
  mark(false);
  try {
    localStorage.removeItem(KEY);
  } catch (e) {
    /* 무시 */
  }
}

/** 사용 신청 → {ok} | {error} */
export async function govApply(a) {
  try {
    const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apply: a }) });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.ok) return { ok: true };
    return { error: (j && j.error) || `신청하지 못했습니다(${r.status}).` };
  } catch (e) {
    return { error: "서버에 연결할 수 없습니다." };
  }
}

// ---- 관리자 ----
const adm = async (adminPw, init, q = "") => {
  try {
    const r = await fetch(`/api/auth${q}`, { ...init, headers: { "Content-Type": "application/json", "x-admin-pw": adminPw } });
    const j = await r.json().catch(() => null);
    return r.ok ? { ok: true, ...(j || {}) } : { error: (j && j.error) || `오류 ${r.status}` };
  } catch (e) {
    return { error: "서버에 연결할 수 없습니다." };
  }
};
export const govAdminLoad = (adminPw) => adm(adminPw, { method: "GET" }, "?op=gov");
export const govAdminSetPw = (adminPw, pw) => adm(adminPw, { method: "POST", body: JSON.stringify({ setGov: pw }) });
// (v2.38.29) 비밀번호 문자 보냄 기록(on=false면 보냄 취소) — 문자 창이 열리며 화면을 떠나도 요청이 끝나게 keepalive
export const govAdminSent = (adminPw, id, on = true) => adm(adminPw, { method: "POST", keepalive: true, body: JSON.stringify({ sent: id, on }) });
/** 화면에 「삭제(회신 완료)」를 보일지 — 보낸 기록이 있거나, 기록을 쓰기 전(v2.38.28까지) 들어온 예전 신청 */
export const canDelete = (it) => !!(it && (it.sentAt || !it.track));
/** "2026-12-19 13:05" → "12월 19일 13:05" */
export const sentLabel = (at) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(String(at || ""));
  return m ? `${Number(m[2])}월 ${Number(m[3])}일 ${m[4]}` : String(at || "");
};
export const govAdminDelete = (adminPw, id) => adm(adminPw, { method: "DELETE" }, `?id=${encodeURIComponent(id)}`);

// (v2.38.28) 텔레그램 알림 설정 확인(관리자) — test=true면 시험 알림
export const govAdminTg = (adminPw, test = false) => adm(adminPw, { method: "GET" }, `?op=tg${test ? "&test=1" : ""}`);

// (v2.38.28) 「새 신청 N건」 — 이 기기에서 마지막으로 목록을 본 뒤 들어온 신청 수
export const SEEN_KEY = "hfls_govreq_seen_v1";
export function seenLoad(ls) {
  try {
    const raw = ls && ls.getItem(SEEN_KEY);
    if (raw == null) return null; // 처음 봄 — 기록 없음
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.map(String) : [];
  } catch (e) {
    return [];
  }
}
export function seenSave(ls, items) {
  try {
    if (ls) ls.setItem(SEEN_KEY, JSON.stringify((items || []).slice(0, 500).map((x) => String(x.id))));
  } catch (e) {
    /* 저장 못 해도 무시 */
  }
}
/** 새 신청 id 목록 — 기록이 없으면(이 기기에서 처음 봄) 모두 새 신청 */
export function newIds(items, seen) {
  const list = (items || []).map((x) => String(x.id));
  if (seen == null) return list;
  const s = new Set(seen);
  return list.filter((id) => !s.has(id));
}
