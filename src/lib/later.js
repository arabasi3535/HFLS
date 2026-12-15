// (v2.74.1) 첫 화면을 막지 않게 — 화면을 먼저 그리고 나서 서버 호출(방문자 수·법령 개정 알림 등)
//  · later(fn, ms): ms 뒤(브라우저가 한가할 때) fn 실행, 돌려준 함수로 취소
//  · fetchWithin(url, init, ms): ms 안에 답이 없으면 포기(행정망에서 오래 붙잡지 않음)

export function later(fn, ms = 1500) {
  let idle = null;
  const t = setTimeout(() => {
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => fn(), { timeout: 2000 });
    else fn();
  }, ms);
  return () => {
    clearTimeout(t);
    if (idle !== null && typeof window !== "undefined" && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
  };
}

export async function fetchWithin(url, init = {}, ms = 8000) {
  if (typeof AbortController !== "function") return fetch(url, init);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}
