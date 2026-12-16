// (v2.81.0) 오류 신고·의견 — 회신용 이메일 검사와 관리자 「회신 메일 쓰기」(mailto) 링크
// 서버(api/report.js)도 같은 규칙으로 검사한다.

export const EMAIL_MAX = 100;

// 실무용 간단 검사: 공백 없이 아이디@도메인.최상위 (최상위 2자 이상)
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

export function isEmail(s) {
  const v = String(s == null ? "" : s).trim();
  return v.length > 0 && v.length <= EMAIL_MAX && EMAIL_RE.test(v);
}

/** 예전 신고의 자유 입력 「연락처」에서 이메일만 찾아냄 (없으면 "") */
export function emailFromText(s) {
  const m = String(s == null ? "" : s).match(/[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}/);
  return m && isEmail(m[0]) ? m[0] : "";
}

/** 신고 한 건의 회신 주소 (새 email 칸 → 예전 연락처 속 이메일 순) */
export function replyAddress(item) {
  if (!item) return "";
  if (isEmail(item.email)) return String(item.email).trim();
  return emailFromText(item.contact);
}

const QUOTE_MAX = 600;

/** 관리자 「회신 메일 쓰기」 mailto 주소 — 제목·본문(원문 인용) 채움 */
export function replyMailto(item) {
  const to = replyAddress(item);
  if (!to) return "";
  const msg = String(item.message || "");
  const quoted = (msg.length > QUOTE_MAX ? `${msg.slice(0, QUOTE_MAX)}…` : msg)
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  const subject = `[소방시설 검토] 보내 주신 의견 회신 (${item.type || "의견"})`;
  const body =
    `안녕하십니까. 소방시설 검토 앱에 보내 주신 의견에 회신드립니다.\n\n` +
    `\n\n` +
    `----- 보내 주신 내용 (${item.at || ""} · v${item.version || ""}) -----\n${quoted}\n`;
  return `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
