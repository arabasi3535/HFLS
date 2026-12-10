// (v2.61.0) 공무원용 비밀번호 — 건축물대장·업소 조회(공공데이터 API, 하루 호출 한도)는 공무원용에서만
//  · 비밀번호: Upstash Redis 「hfls:gov:pw」(관리자 모드에서 변경) · 저장소에 값이 없으면 Vercel 환경변수 GOV_PW
//  · (v2.63.1) 처음 비밀번호를 코드에 두지 않음 — 저장소 값도 GOV_PW도 없으면 로그인 거부
//  · 화면에는 비밀번호에서 만든 확인값(token)만 주고, api/bld는 그 값(k)으로 확인 — 비밀번호를 바꾸면 예전 확인값은 모두 무효
const crypto = require("crypto");
const { configured, pipeline } = require("./_redis");

const defaultPw = () => String(process.env.GOV_PW || "").trim();
const KEY_PW = "hfls:gov:pw";
const secret = () => process.env.GOV_SECRET || process.env.BLD_KEY || process.env.ADMIN_PW || "hfls-gov";
const tokenOf = (pw) => crypto.createHmac("sha256", secret()).update(`gov:${pw}`).digest("base64url").slice(0, 22);

let memo = { pw: "", at: 0 };
async function currentPw() {
  if (!configured()) return defaultPw();
  if (memo.pw && Date.now() - memo.at < 60000) return memo.pw;
  try {
    const [v] = await pipeline([["GET", KEY_PW]]);
    memo = { pw: v || defaultPw(), at: Date.now() };
  } catch (e) {
    // (v2.61.1) 저장소를 못 읽으면(한도 초과·장애) 처음 비밀번호로 돌아가지 않음 — 최근 값이 없으면 로그인 거부
    return memo.pw || "";
  }
  return memo.pw;
}
async function setPw(pw) {
  await pipeline([["SET", KEY_PW, pw]]);
  memo = { pw, at: Date.now() };
}
const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
async function pwOk(pw) {
  const cur = await currentPw();
  return !!pw && !!cur && same(pw, cur);
}
async function tokenOk(t) {
  const cur = await currentPw();
  return !!t && !!cur && same(t, tokenOf(cur));
}

module.exports = { defaultPw, tokenOf, currentPw, setPw, pwOk, tokenOk };
