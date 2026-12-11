// ============================================================
// 결과 공유 링크 — 신축·기존 건축물 입력값을 주소(#share=…)에 담아 전달
//  · 주소의 # 뒤 부분은 서버로 보내지지 않음 → 서버에 아무것도 저장하지 않음
//  · 입력값만 담음(건축물 명칭·주소 같은 개인정보 입력란은 없음)
//  · 형식: #share=<n|e>.<deflate+base64url(JSON)>   n = 신축, e = 기존
// ============================================================
import { deflateSync, inflateSync, strToU8, strFromU8 } from "fflate";

const V = 1;

function b64url(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

// (v2.66.0) 빈 값 덜어내기 — QR을 작게(되살릴 때 fixInput으로 다시 채움)
const has = (v) => !(v === "" || v === null || v === undefined || v === false || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length));
function slim(input) {
  const o = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (k === "floors" && Array.isArray(v)) o.floors = v.map((f) => Object.fromEntries(Object.entries(f).filter(([fk, fv]) => fk === "level" || has(fv))));
    else if (k === "f" && v && typeof v === "object") {
      const f = Object.fromEntries(Object.entries(v).filter(([, fv]) => has(fv)));
      if (Object.keys(f).length) o.f = f;
    } else if (has(v)) o[k] = v;
  }
  return o;
}
function slimSel(sel) {
  const o = Object.fromEntries(Object.entries(sel || {}).filter(([, v]) => has(v) && !(typeof v === "string" && !v.trim())));
  return Object.keys(o).length ? o : null;
}
/** 되살린 입력 — 층 칸 모양을 입력 화면과 같게 */
function fixInput(i) {
  return { ...i, floors: Array.isArray(i.floors) ? i.floors.map((f) => ({ ...f, area: f.area == null ? "" : f.area, windowless: !!f.windowless })) : [] };
}

/** 입력값(+검토 선택) → 공유 주소 · (v2.66.0) sel이 있으면 설치 제외·대체·담당자 의견까지 */
export function makeShareUrl(mode, input, base, sel) {
  const s = slimSel(sel);
  const body = b64url(deflateSync(strToU8(JSON.stringify({ v: V, i: slim(input), ...(s ? { s } : {}) })), { level: 9 }));
  const origin = base || `${window.location.origin}${window.location.pathname}`;
  return `${origin}#share=${mode === "existing" ? "e" : "n"}.${body}`;
}

/** 주소의 hash → { mode, input, sel } (형식이 맞지 않으면 null) */
export function readShareHash(hash) {
  const m = /^#share=([ne])\.([A-Za-z0-9_-]+)$/.exec(hash || "");
  if (!m) return null;
  try {
    const o = JSON.parse(strFromU8(inflateSync(unb64url(m[2]))));
    if (!o || o.v !== V || typeof o.i !== "object" || !o.i) return null;
    return { mode: m[1] === "e" ? "existing" : "new", input: fixInput(o.i), sel: o.s && typeof o.s === "object" ? o.s : null };
  } catch (e) {
    return null;
  }
}
/** (v2.66.0) QR로 읽은 글자(공유 주소) → { mode, input, sel } */
export function readShareText(text) {
  const t = String(text || "").trim();
  const i = t.indexOf("#share=");
  return i < 0 ? null : readShareHash(t.slice(i));
}

// (v2.65.0) 요약본 PDF 복원 코드 — 인쇄 끝에 작게 찍고, 그 PDF를 「PDF로 채우기」에 다시 넣으면 입력·검토 선택을 그대로 되살림
//  · 형식: HFLS1:<n|e>.<deflate+base64url(JSON {v, i: 입력, s: 검토 선택(제외·대체·담당자 의견 등)})>:END
//  · PDF 글자를 뽑으면 줄바꿈·공백이 끼므로 찾을 때 공백을 모두 지우고 찾음
const RC_HEAD = "HFLS1:";
const RC_TAIL = ":END";
export function packRestore(mode, input, sel) {
  const body = b64url(deflateSync(strToU8(JSON.stringify({ v: V, i: slim(input), s: slimSel(sel) || {} })), { level: 9 }));
  return `${RC_HEAD}${mode === "existing" ? "e" : "n"}.${body}${RC_TAIL}`;
}
/** PDF에서 뽑은 글자 전체 → { mode, input, sel } (없거나 깨졌으면 null) */
export function findRestore(text) {
  const m = /HFLS1:([ne])\.([A-Za-z0-9_-]+):END/.exec(String(text || "").replace(/\s+/g, ""));
  if (!m) return null;
  try {
    const o = JSON.parse(strFromU8(inflateSync(unb64url(m[2]))));
    if (!o || o.v !== V || typeof o.i !== "object" || !o.i) return null;
    return { mode: m[1] === "e" ? "existing" : "new", input: fixInput(o.i), sel: o.s && typeof o.s === "object" ? o.s : {} };
  } catch (e) {
    return null;
  }
}

/** 클립보드 복사(실패하면 false) */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e2) {
      return false;
    }
  }
}
