// Upstash Redis REST 호출 (Vercel Marketplace 「Upstash for Redis」 연결 시 환경변수 자동 설정)
//  - KV_REST_API_URL / KV_REST_API_TOKEN (또는 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

const configured = () => !!(URL_ && TOKEN);

/** 여러 명령을 한 번에 실행: [["INCR","k"], ...] → [결과, ...] */
async function pipeline(cmds) {
  const r = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  return out.map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

/** 한국 시간 기준 날짜 YYYY-MM-DD */
function todayKST() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function clientIp(req) {
  const xf = (req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.headers["x-real-ip"] || "unknown";
}

/** (v2.63.3) 같은 값인지 — 걸린 시간으로 비밀번호를 짐작하지 못하게(길이가 달라도 같은 시간) */
const crypto = require("crypto");
function sameText(a, b) {
  const h = (v) => crypto.createHash("sha256").update(String(v == null ? "" : v)).digest();
  return crypto.timingSafeEqual(h(a), h(b)) && String(a) === String(b);
}
/** (v2.63.3) POST 본문 — 잘못된 JSON이면 빈 값(서버 오류 500 대신 각 API의 입력 오류로) */
function bodyOf(req) {
  if (typeof req.body !== "string") return req.body || {};
  try {
    return JSON.parse(req.body || "{}") || {};
  } catch (e) {
    return {};
  }
}

/** 관리자 비밀번호(서버 전용) — Vercel 환경변수 ADMIN_PW. 미설정이면 신고함 열람 불가 */
const adminSet = () => !!process.env.ADMIN_PW;
// (v2.38.21) 관리자 로그인 유지 표 — 서버 확인에 성공한 기기에 30일짜리 표를 줌
//  · 표 = "at1.<만료 ms>.<서명>", 서명은 ADMIN_PW로 만든 HMAC → 비밀번호를 바꾸면 모든 표가 무효
//  · 비밀번호 자체는 기기에 남기지 않음. 관리자 API는 헤더 x-admin-pw에 비밀번호 대신 이 표를 받아도 됨
const ADMIN_TOKEN_DAYS = 30;
const tokenSig = (exp) => crypto.createHmac("sha256", String(process.env.ADMIN_PW || "")).update(`hfls-admin:${exp}`).digest("base64url");
function adminToken(now = Date.now()) {
  const exp = now + ADMIN_TOKEN_DAYS * 86400000;
  return { token: `at1.${exp}.${tokenSig(exp)}`, exp };
}
function adminTokenOk(t, now = Date.now()) {
  if (!adminSet()) return false;
  const m = /^at1\.(\d{10,16})\.([A-Za-z0-9_-]{20,})$/.exec(String(t || ""));
  if (!m) return false;
  const exp = Number(m[1]);
  if (!(exp > now) || exp > now + (ADMIN_TOKEN_DAYS + 1) * 86400000) return false;
  return sameText(m[2], tokenSig(exp));
}
function adminOk(req) {
  const h = req.headers["x-admin-pw"] || "";
  return adminSet() && (sameText(h, process.env.ADMIN_PW) || adminTokenOk(h));
}

module.exports = { configured, pipeline, todayKST, clientIp, adminOk, adminSet, adminToken, adminTokenOk, ADMIN_TOKEN_DAYS, sameText, bodyOf };
