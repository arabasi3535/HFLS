// 관리자 로그인 확인 — 비밀번호는 서버 환경변수 ADMIN_PW에만 있고 화면 코드에는 들어가지 않음
// (v2.61.0) 공무원용 로그인·사용 신청·비밀번호 변경도 여기서(Vercel Hobby 함수 12개 제한)
//  · POST {pw}                 관리자 확인 → {ok, token, exp}  (v2.38.21 token = 30일 로그인 유지 표)
//  · POST {tok}                (v2.38.21) 로그인 유지 표 확인 → {ok}
//  · POST {gov}                공무원용 비밀번호 확인 → {ok, token}
//  · POST {apply:{name,phone,msg,agree}}  공무원용 사용 신청(누구나, IP당 1시간 5건)
//  · GET  ?op=gov              (관리자) 현재 비밀번호·사용 신청 목록·최근 공공데이터 호출 수
//  · POST {setGov}             (관리자) 공무원용 비밀번호 변경 — 바꾸면 기존 로그인은 모두 다시 입력
//  · DELETE ?id=               (관리자) 사용 신청 삭제(회신 후)
//  · POST {sent:id, on}         (v2.38.29 관리자) 「비밀번호 문자」를 누른 신청에 보낸 시각 기록(on=false면 보냄 취소)
//      보낸 시각은 따로 hfls:gov:sent(신청 id → 시각)에 둠 — 목록 순서가 바뀌어도 다른 신청에 잘못 붙지 않게
//      v2.38.29부터 들어온 신청은 track:1 — 보낸 기록이 있어야 화면에 「삭제(회신 완료)」가 나옴(예전 신청은 그대로 삭제 가능)
//  · GET  ?op=tg[&test=1]      (v2.38.28 관리자) 텔레그램 알림 설정 확인 — 토큰·받는 사람 유무, 봇에게 말을 건 사람 번호, test=1이면 시험 알림
//  사용 신청이 저장되면 텔레그램으로 이름만 알림(_telegram.js, 환경변수 없으면 안 보냄, 실패해도 신청은 성공)
const { configured, pipeline, clientIp, adminSet, adminOk, adminToken, adminTokenOk, todayKST, sameText, bodyOf } = require("./_redis");
const { tokenOf, currentPw, setPw, pwOk } = require("./_gov");
const { tgState, tgSend, tgRecentChats, applyText } = require("./_telegram");

const REQ = "hfls:gov:req";
const SENT = "hfls:gov:sent"; // (v2.38.29) 신청 id → 비밀번호 문자 보낸 시각(KST)
const KEEP_DAYS = 180; // 사용 신청 보관 최대 기간(회신 후 삭제가 원칙)
const clip = (v, n) => String(v == null ? "" : v).slice(0, n).trim();

// (v2.63.3) 저장소가 없거나 장애일 때도 시도 횟수 제한 — 이 서버 인스턴스 메모리로 대신 셈(완전하지 않지만 무제한은 막음)
const memTry = new Map();
const memN = (key) => (memTry.get(key) || 0);
async function tooMany(key, max) {
  if (memN(key) >= max) return true;
  if (!configured()) return false;
  try {
    const [n] = await pipeline([["GET", key]]);
    return Number(n || 0) >= max;
  } catch (e) {
    return false;
  }
}
async function bump(key) {
  memTry.set(key, memN(key) + 1);
  if (memTry.size > 5000) memTry.clear(); // 시간 단위 열쇠라 오래된 것은 비움
  if (!configured()) return;
  try {
    await pipeline([["INCR", key], ["EXPIRE", key, 3600]]);
  } catch (e) {
    /* 무시 */
  }
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const hour = new Date().toISOString().slice(0, 13);
  const ip = clientIp(req);
  const b = req.method === "POST" ? bodyOf(req) : {};

  // ---- 공무원용 로그인 ----
  if (req.method === "POST" && b.gov !== undefined) {
    const key = `hfls:rl:gov:${ip}:${hour}`;
    if (await tooMany(key, 10)) return res.status(429).json({ ok: false, error: "시도 횟수 초과 — 1시간 뒤 다시 시도하십시오." });
    const pw = clip(b.gov, 40);
    if (await pwOk(pw)) {
      // (v2.64.0) 공무원용 로그인 성공 수(관리자 › 방문 통계)
      if (configured()) {
        const lk = `hfls:ed:gov:login:${todayKST()}`;
        try {
          await pipeline([["INCR", lk], ["EXPIRE", lk, 400 * 86400]]);
        } catch (e) {
          /* 통계 실패는 무시 */
        }
      }
      return res.status(200).json({ ok: true, token: tokenOf(pw) });
    }
    await bump(key);
    return res.status(200).json({ ok: false });
  }

  // ---- 공무원용 사용 신청 ----
  if (req.method === "POST" && b.apply) {
    if (!configured()) return res.status(503).json({ error: "신청 저장소가 연결되지 않았습니다." });
    const a = b.apply || {};
    const name = clip(a.name, 60);
    const phone = clip(a.phone, 20).replace(/[^\d-]/g, "");
    const msg = clip(a.msg, 1000);
    if (!name) return res.status(400).json({ error: "소속·이름을 적어 주십시오." });
    if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(phone)) return res.status(400).json({ error: "휴대폰 번호를 확인해 주십시오(예: 010-1234-5678)." });
    if (!a.agree) return res.status(400).json({ error: "개인정보 수집·이용에 동의해 주십시오." });
    const key = `hfls:rl:apply:${ip}:${hour}`;
    if (await tooMany(key, 5)) return res.status(429).json({ error: "잠시 후 다시 신청해 주십시오." });
    await bump(key);
    const item = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      at: new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " "),
      name,
      phone,
      msg,
      track: 1, // (v2.38.29) 비밀번호 문자 보냄 기록을 쓰는 신청
    };
    try {
      await pipeline([["LPUSH", REQ, JSON.stringify(item)], ["LTRIM", REQ, 0, 499], ["EXPIRE", REQ, KEEP_DAYS * 86400]]);
    } catch (e) {
      return res.status(500).json({ error: "신청을 저장하지 못했습니다." });
    }
    // (v2.38.28) 텔레그램 알림 — 이름만, 실패해도 신청은 성공(_telegram.js가 3초 안에 끝냄)
    try {
      await tgSend(applyText(name));
    } catch (e) {
      /* 알림 실패는 무시 */
    }
    return res.status(200).json({ ok: true });
  }

  // ---- (v2.38.28) 관리자: 텔레그램 알림 설정 확인 ----
  if (req.method === "GET" && (req.query || {}).op === "tg") {
    if (!adminSet()) return res.status(403).json({ error: "Vercel 환경변수 ADMIN_PW가 설정되지 않았습니다." });
    if (!adminOk(req)) return res.status(401).json({ error: "관리자 비밀번호가 올바르지 않습니다." });
    const st = tgState();
    const out = { ...st };
    if (st.token) {
      const c = await tgRecentChats();
      if (c.ok) out.chats = c.chats;
      else out.chatsError = c.error;
    }
    if ((req.query || {}).test === "1") {
      const t = await tgSend("[HFLS] 시험 알림입니다. 이 글이 보이면 사용 신청 알림이 제대로 옵니다.");
      out.test = t.ok ? { ok: true } : { ok: false, error: t.skipped ? "토큰과 받는 사람 번호를 모두 넣어야 보낼 수 있습니다." : t.error };
    }
    return res.status(200).json(out);
  }

  // ---- 관리자: 공무원용 관리 ----
  const govAdmin = (req.method === "GET" && (req.query || {}).op === "gov") || req.method === "DELETE" || (req.method === "POST" && (b.setGov !== undefined || b.sent !== undefined));
  if (govAdmin) {
    if (!adminSet()) return res.status(403).json({ error: "Vercel 환경변수 ADMIN_PW가 설정되지 않았습니다." });
    if (!adminOk(req)) return res.status(401).json({ error: "관리자 비밀번호가 올바르지 않습니다." });
    if (!configured()) return res.status(503).json({ error: "저장소(Upstash Redis)가 연결되지 않아 비밀번호 변경·신청 목록을 쓸 수 없습니다." });
    try {
      if (req.method === "POST" && b.sent !== undefined) {
        // (v2.38.29) 비밀번호 문자 보냄 기록 / 보냄 취소
        const id = clip(b.sent, 40);
        const [list] = await pipeline([["LRANGE", REQ, 0, 499]]);
        if (!id || !(list || []).some((x) => JSON.parse(x).id === id)) return res.status(404).json({ error: "없음" });
        if (b.on === false) {
          await pipeline([["HDEL", SENT, id]]);
          return res.status(200).json({ ok: true, sentAt: "" });
        }
        const at = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
        await pipeline([["HSET", SENT, id, at], ["EXPIRE", SENT, KEEP_DAYS * 86400]]);
        return res.status(200).json({ ok: true, sentAt: at });
      }
      if (req.method === "POST") {
        const pw = clip(b.setGov, 40);
        if (pw.length < 4 || /\s/.test(pw)) return res.status(400).json({ error: "비밀번호는 공백 없이 4자 이상으로 정해 주십시오." });
        await setPw(pw);
        return res.status(200).json({ ok: true, pw, token: tokenOf(pw) });
      }
      if (req.method === "DELETE") {
        const id = clip((req.query || {}).id, 40);
        const [list] = await pipeline([["LRANGE", REQ, 0, 499]]);
        const raw = (list || []).find((x) => JSON.parse(x).id === id);
        if (!raw) return res.status(404).json({ error: "없음" });
        await pipeline([["LREM", REQ, 1, raw], ["HDEL", SENT, id]]);
        return res.status(200).json({ ok: true });
      }
      // 최근 7일 공공데이터(data.go.kr)·주소검색 실제 호출 수
      const days = [];
      const base = new Date(`${todayKST()}T00:00:00Z`);
      for (let i = 0; i < 7; i += 1) days.push(new Date(base.getTime() - i * 86400000).toISOString().slice(0, 10));
      const out = await pipeline([["LRANGE", REQ, 0, 499], ["HGETALL", SENT], ...days.map((d) => ["HGETALL", `hfls:api:${d}`])]);
      const sentOf = {};
      const sh = out[1] || [];
      for (let j = 0; j + 1 < sh.length; j += 2) sentOf[sh[j]] = sh[j + 1];
      const usage = days.map((d, i) => {
        const h = out[i + 2] || [];
        const o = {};
        for (let j = 0; j + 1 < h.length; j += 2) o[h[j]] = Number(h[j + 1]) || 0;
        return { day: d, data: o.data || 0, juso: o.juso || 0 };
      });
      return res.status(200).json({ pw: await currentPw(), items: (out[0] || []).map((x) => {
          const it = JSON.parse(x);
          return { ...it, sentAt: sentOf[it.id] || "" };
        }), usage });
    } catch (e) {
      return res.status(500).json({ error: "저장소 오류" });
    }
  }

  // ---- 관리자 로그인 확인(기존) ----
  if (req.method !== "POST") return res.status(405).end();
  if (!adminSet()) return res.status(200).json({ ok: false, unset: true });
  // 무작위 대입 방지: IP당 1시간 10회 실패 시 차단 (저장소 연결 시)
  const key = `hfls:rl:auth:${ip}:${hour}`;
  if (await tooMany(key, 10)) return res.status(429).json({ ok: false, error: "시도 횟수 초과 — 1시간 뒤 다시 시도하십시오." });
  // (v2.38.21) 로그인 유지 표 확인 — POST {tok} → {ok}
  if (b.tok !== undefined) {
    const ok = adminTokenOk(String(b.tok || "").slice(0, 200));
    if (!ok) await bump(key);
    return res.status(200).json({ ok });
  }
  const ok = sameText(String(b.pw || ""), process.env.ADMIN_PW);
  if (!ok) {
    await bump(key);
    return res.status(200).json({ ok });
  }
  return res.status(200).json({ ok, ...adminToken() }); // (v2.38.21) 이 기기 로그인 유지용 표(30일)
};
