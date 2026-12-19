// (v2.38.28) 텔레그램 알림 — 공무원용 사용 신청이 들어오면 관리자 휴대폰으로 알림
//  · 환경변수 TELEGRAM_BOT_TOKEN(봇 토큰)·TELEGRAM_CHAT_ID(받는 사람 번호) 둘 다 있을 때만 보냄
//  · 알림이 실패하거나 늦어도 신청 저장·응답은 그대로(짧은 제한 시간, 오류는 삼킴)
//  · 토큰은 응답·로그에 절대 내보내지 않음(주소에만 쓰고 오류 문구에서도 지움)
//  · 개인정보 최소: 알림에는 이름만, 연락처·신청 내용은 관리자 화면에서
// 파일 이름이 _로 시작해 Vercel 함수 수(Hobby 12개)에 들어가지 않음
const API = "https://api.telegram.org";
const TIMEOUT_MS = 3000;

const token = () => String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
const chatId = () => String(process.env.TELEGRAM_CHAT_ID || "").trim();
const tgState = () => ({ token: !!token(), chat: !!chatId() });

// 토큰이 섞여 나가지 않게 지움
const scrub = (s) => {
  const t = token();
  let out = String(s == null ? "" : s);
  if (t) out = out.split(t).join("(토큰)");
  return out.replace(/\d{6,}:[A-Za-z0-9_-]{20,}/g, "(토큰)").slice(0, 200);
};

async function tgCall(method, payload) {
  if (!token()) return { ok: false, error: "TELEGRAM_BOT_TOKEN이 없습니다." };
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
  try {
    const r = await fetch(`${API}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
      ...(ctl ? { signal: ctl.signal } : {}),
    });
    const j = await r.json().catch(() => ({}));
    if (!j || j.ok !== true) return { ok: false, error: scrub((j && j.description) || `텔레그램 응답 오류(${r.status})`) };
    return { ok: true, result: j.result };
  } catch (e) {
    return { ok: false, error: e && e.name === "AbortError" ? "텔레그램 응답이 늦어 건너뜀" : "텔레그램에 연결하지 못함" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 관리자에게 글 보내기 — 설정이 없으면 보내지 않고 {ok:false, skipped:true} */
async function tgSend(text) {
  if (!token() || !chatId()) return { ok: false, skipped: true };
  const r = await tgCall("sendMessage", { chat_id: chatId(), text: String(text).slice(0, 1000), disable_web_page_preview: true });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** 사용 신청 알림 글 — 이름만(연락처·내용 없음) */
const applyText = (name) => `[HFLS] 새 공무원용 사용신청 1건 (${String(name || "").slice(0, 60)})\n연락처·내용은 관리자 › 사용 신청에서 확인하십시오.`;

/** (v2.38.40) 오류 신고·의견 알림 글 — 종류와 화면 이름만(본문·이메일·연락처·첨부 없음) */
const PAGE_NAMES = { new: "신축 건축물", existing: "기존 건축물" };
const reportText = (type, page) => {
  const t = String(type || "기타");
  const kind = /오류/.test(t) ? "오류 신고" : "의견";
  const raw = String(page || "").replace(/[\r\n\t]+/g, " ").trim();
  const where = (PAGE_NAMES[raw] || raw).slice(0, 30);
  return `[HFLS] 새 ${kind} 1건 (${t}${where ? ` · ${where} 화면` : ""})\n내용·회신 이메일은 관리자 › 오류 신고함에서 확인하십시오.`;
};

/** 봇에게 최근 말을 건 사람의 번호(chat id) — 받는 사람 번호를 찾을 때 */
async function tgRecentChats() {
  const r = await tgCall("getUpdates", { limit: 20, allowed_updates: ["message"] });
  if (!r.ok) return r;
  const seen = new Map();
  (r.result || []).forEach((u) => {
    const c = (u && (u.message || u.edited_message || u.channel_post || u.my_chat_member) || {}).chat;
    if (c && c.id != null) seen.set(String(c.id), { id: String(c.id), name: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.title || c.username || "", type: c.type || "" });
  });
  return { ok: true, chats: [...seen.values()].reverse() };
}

module.exports = { tgState, tgSend, tgRecentChats, applyText, reportText, scrub };
