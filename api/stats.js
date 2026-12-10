// 사용 횟수: GET 조회 / POST 방문 1회 기록 (같은 탭 세션당 1회 — 클라이언트에서 제어)
// (v2.64.0) 판별(공무원용 gov · 일반용 open) 방문·방문자 — POST ?ed= / 관리자 GET ?op=detail&days=
//  · 방문: 같은 탭 세션당 1회 · 방문자: 하루 동안 같은 IP는 1명(IP는 저장하지 않고 HyperLogLog로 셈만)
//  · 공무원용 로그인 성공 수는 api/auth.js가 hfls:ed:gov:login:날짜에 기록
const crypto = require("crypto");
const { configured, pipeline, todayKST, clientIp, adminOk, adminSet } = require("./_redis");

const DAY_TTL = 400 * 24 * 3600; // 일별 키 400일 보관
const EDS = ["gov", "open"];
const ipTag = (req) => crypto.createHash("sha256").update(`hfls-uv:${clientIp(req)}`).digest("hex").slice(0, 16);
const daysBack = (day, n) => {
  const base = new Date(`${day}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => new Date(base - i * 86400000).toISOString().slice(0, 10));
};
/** 관리자 — 판별 일별 방문·방문자·로그인(최근 n일)과 누적 */
async function detail(req, res, day) {
  if (!adminSet()) return res.status(403).json({ error: "Vercel 환경변수 ADMIN_PW가 설정되지 않았습니다." });
  if (!adminOk(req)) return res.status(401).json({ error: "관리자 비밀번호가 올바르지 않습니다." });
  const n = Math.min(90, Math.max(7, Number((req.query || {}).days) || 30));
  const days = daysBack(day, n);
  const cmds = [["GET", "hfls:ed:since"], ["GET", "hfls:total"], ...EDS.map((e) => ["GET", `hfls:ed:${e}:total`])];
  for (const d of days) {
    cmds.push(["GET", `hfls:day:${d}`]);
    for (const e of EDS) cmds.push(["GET", `hfls:ed:${e}:day:${d}`], ["PFCOUNT", `hfls:ed:${e}:uv:${d}`]);
    cmds.push(["GET", `hfls:ed:gov:login:${d}`]);
  }
  const out = await pipeline(cmds);
  const v = (x) => Number(x || 0);
  let i = 4;
  const rows = days.map((d) => {
    const all = v(out[i++]);
    const r = { day: d, all };
    for (const e of EDS) r[e] = { visits: v(out[i++]), visitors: v(out[i++]) };
    r.gov.logins = v(out[i++]);
    return r;
  });
  return res.status(200).json({
    configured: true,
    date: day,
    since: out[0] || "",
    total: v(out[1]),
    totals: { gov: v(out[2]), open: v(out[3]) },
    rows,
  });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!configured()) return res.status(503).json({ configured: false });
  const day = todayKST();
  const q = req.query || {};
  // (v2.49.0) 실무 자료 내려받기 횟수 — GET ?dl=all 전체 / POST ?dl=파일키 1회(같은 IP·파일은 하루 1회)
  if (q.dl) {
    try {
      if (req.method === "POST") {
        const key = String(q.dl);
        if (!/^[\w.\-가-힣]{1,80}$/.test(key)) return res.status(400).json({ error: "dl" });
        const once = `hfls:rl:dl:${clientIp(req)}:${key}:${day}`;
        const [n] = await pipeline([["INCR", once], ["EXPIRE", once, 86400]]);
        if (n === 1) await pipeline([["HINCRBY", "hfls:dl", key, 1]]);
        return res.status(204).end();
      }
      const [flat] = await pipeline([["HGETALL", "hfls:dl"]]);
      const counts = {};
      if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) counts[flat[i]] = Number(flat[i + 1]) || 0;
      else if (flat && typeof flat === "object") for (const [k, v] of Object.entries(flat)) counts[k] = Number(v) || 0;
      return res.status(200).json({ configured: true, counts });
    } catch (e) {
      return res.status(500).json({ error: "dl" });
    }
  }
  try {
    if (req.method === "GET" && q.op === "detail") return await detail(req, res, day);
    if (req.method === "POST") {
      // 남용 방지: IP당 하루 200회 초과분은 집계하지 않음
      const rl = `hfls:rl:visit:${clientIp(req)}:${day}`;
      const [n] = await pipeline([["INCR", rl], ["EXPIRE", rl, 86400]]);
      if (n <= 200) {
        const cmds = [["INCR", "hfls:total"], ["INCR", `hfls:day:${day}`], ["EXPIRE", `hfls:day:${day}`, DAY_TTL]];
        const ed = EDS.includes(q.ed) ? q.ed : ""; // 판 표시 없는 옛 화면은 전체에만
        if (ed) {
          const dk = `hfls:ed:${ed}:day:${day}`;
          const uk = `hfls:ed:${ed}:uv:${day}`;
          cmds.push(["INCR", `hfls:ed:${ed}:total`], ["INCR", dk], ["EXPIRE", dk, DAY_TTL], ["PFADD", uk, ipTag(req)], ["EXPIRE", uk, DAY_TTL], ["SETNX", "hfls:ed:since", day]);
        }
        const [total, today] = await pipeline(cmds);
        return res.status(200).json({ configured: true, total, today, date: day });
      }
    }
    if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();
    const [total, today] = await pipeline([["GET", "hfls:total"], ["GET", `hfls:day:${day}`]]);
    return res.status(200).json({ configured: true, total: Number(total || 0), today: Number(today || 0), date: day });
  } catch (e) {
    return res.status(500).json({ error: "stats" });
  }
};
