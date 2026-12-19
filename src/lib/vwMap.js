// (v2.38.37) 브이월드 지도 — 다른 탭(현장 확인 등)에서 쓰는 서버 호출
//  · 공무원용 로그인 확인값(k)이 있어야 함 — 일반용(/open)에서는 지도 기능을 감춤(브이월드 호출 한도·키 보호)
//  · op=vw 배경지도 설정 · op=pnu 누른 위치 → 지번 · op=geo 적어 둔 주소 → 필지 위치
import { govToken, govLogout } from "./gov";

export async function vwApi(params) {
  const p = new URLSearchParams({ ...params, k: govToken() });
  let r;
  try {
    r = await fetch(`/api/bld?${p.toString()}`);
  } catch (e) {
    return { ok: false, error: "서버에 연결하지 못했습니다." };
  }
  try {
    const j = await r.json();
    if (r.status === 401 && j && j.gov) govLogout();
    return j && typeof j === "object" ? j : { ok: false, error: `오류 ${r.status}` };
  } catch (e) {
    return { ok: false, error: `오류 ${r.status}` };
  }
}

let cfg = null;
/** 배경지도 설정 — 키가 있으면 { ready:true, tile }, 없으면 { ready:false } */
export async function tileCfg() {
  if (cfg && cfg.ready) return cfg;
  const r = await vwApi({ op: "vw" });
  if (r.ok) cfg = r;
  return r;
}

/** 지도에서 누른 위치 → { pick, shape } 또는 { error } */
export async function findAt(x, y) {
  const r = await vwApi({ op: "pnu", x: x.toFixed(7), y: y.toFixed(7) });
  return r.ok ? { pick: r.pick, shape: r.shape } : { error: r.error || "누른 곳의 지번을 찾지 못했습니다." };
}

/** 적어 둔 주소 → { at:{lat,lng}, shape } 또는 { error } */
export async function findAddr(q) {
  const r = await vwApi({ op: "geo", q });
  return r.ok ? { at: r.at, shape: r.shape } : { error: r.error || "이 주소의 위치를 찾지 못했습니다." };
}

/** (v2.38.38) 지도에서 고른 주소 → 건축물대장(표제부 등) — 건축물대장 탭과 같은 서버 조회 */
export async function loadBld(a) {
  return vwApi({ op: "bld", sigunguCd: a.sigunguCd, bjdongCd: a.bjdongCd, platGbCd: a.platGbCd, bun: a.bun, ji: a.ji });
}

/** 주건축물(부속 제외) 표제부 — 없으면 전체 */
export const mainTitles = (data) => {
  const t = (data && data.titles) || [];
  const m = t.filter((x) => !/부속/.test(x.mainAtch || ""));
  return m.length ? m : t;
};

/** (v2.38.38) 대상물명 제안 — 도로명주소의 건물명, 없으면 대장 건물명(주건축물 건물명이 하나일 때) */
export function nameOf(pick, data) {
  const bd = String((pick && pick.bdNm) || "").trim();
  if (bd) return bd;
  const names = [...new Set(mainTitles(data).map((x) => String(x.bldNm || "").trim()).filter(Boolean))];
  if (names.length === 1) return names[0];
  const rc = data && data.recap && String(data.recap.bldNm || "").trim();
  return rc || "";
}
