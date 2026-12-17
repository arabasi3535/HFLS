// (v2.38.21) 관리자 로그인 유지 — 서버 확인에 성공한 기기에 서버가 준 30일짜리 표만 보관(비밀번호는 저장하지 않음)
//  · 표가 남아 있으면 「관리자」를 누를 때 비밀번호 없이 바로 열림(인터넷이 잠깐 끊겨도 열림)
//  · 인터넷이 되면 서버에 표를 다시 확인 → 관리자 비밀번호(ADMIN_PW)가 바뀌었으면 표를 지우고 비밀번호를 다시 물음
export const KEEP_KEY = "hfls_admin_keep_v1";

export function loadKeep(storage = typeof localStorage !== "undefined" ? localStorage : null, now = Date.now()) {
  try {
    const v = JSON.parse((storage && storage.getItem(KEEP_KEY)) || "null");
    if (!v || typeof v.token !== "string" || !v.token.startsWith("at1.") || !(Number(v.exp) > now)) return null;
    return { token: v.token, exp: Number(v.exp) };
  } catch (e) {
    return null;
  }
}

export function saveKeep(k, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  try {
    if (storage && k && k.token) storage.setItem(KEEP_KEY, JSON.stringify({ token: k.token, exp: k.exp }));
  } catch (e) {
    /* 저장 불가 환경 */
  }
}

export function clearKeep(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  try {
    if (storage) storage.removeItem(KEEP_KEY);
  } catch (e) {
    /* 저장 불가 환경 */
  }
}
