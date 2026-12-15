// (v2.75.0) 지적사항 PDF 보내기 — 기기 공유창(카카오톡·문자·메일·드라이브 등), 안드로이드 앱 공유, 저장, 메일, 문자, 내용 복사
//  · 서버를 거치지 않음 — 파일은 이 기기에서 바로 공유창·메일 앱으로
//  · 카카오톡 「바로 보내기」(카카오 SDK)는 앱 키·도메인 등록이 필요해 넣지 않음 → 공유창에서 카카오톡을 고름
import { kindOf, fmtWhen } from "./fieldText";

/** 지적사항을 글자로(문자·메일 본문·복사용) */
export function summaryText(insp) {
  if (!insp) return "";
  const items = insp.items || [];
  const L = [`[${kindOf(insp.kind).title}] ${insp.name || ""}`.trim()];
  if (insp.at) L.push(`일시: ${fmtWhen(insp.at)}`);
  if (insp.addr) L.push(`소재지: ${insp.addr}`);
  if (insp.inspector) L.push(`점검자: ${insp.inspector}`);
  L.push(`지적 ${items.length}건`);
  items.forEach((it, i) => {
    const t = [it.loc ? `(${it.loc})` : "", it.text || (it.photos && it.photos.length ? "사진 참고" : "")].filter(Boolean).join(" ");
    L.push(`${i + 1}. ${t}`);
  });
  return L.join("\n");
}

const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
export const isMobile = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");

/** 메일 쓰기 주소 — 파일은 붙일 수 없어 본문에 첨부 안내 */
export function mailtoUrl(subject, body) {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
/** 문자 쓰기 주소(아이폰은 &body=) */
export function smsUrl(body, ios = isIOS()) {
  return `sms:${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}

export const toFile = (blob, name) => {
  try {
    return new File([blob], name, { type: "application/pdf" });
  } catch (e) {
    return null;
  }
};

/** 브라우저 공유창으로 파일을 보낼 수 있는지 */
export function canShareFile(file) {
  try {
    return !!(file && typeof navigator !== "undefined" && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (e) {
    return false;
  }
}

/** 안드로이드 앱(Capacitor)에 공유·파일 플러그인이 들어 있는지 */
function nativePlugins() {
  const C = typeof window !== "undefined" ? window.Capacitor : null;
  if (!C || !(C.isNativePlatform ? C.isNativePlatform() : C.platform && C.platform !== "web")) return null;
  const P = C.Plugins || {};
  return P.Share && P.Filesystem ? P : null;
}
export const canShareNative = () => !!nativePlugins();

const toB64 = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });

/**
 * 공유창 열기 → "shared" | "cancel" | "none"(공유창 없음) | "fail"
 *  · 웹: navigator.share({ files }) — 휴대폰 크롬·사파리, 윈도우·맥 크롬·엣지 등
 *  · 안드로이드 앱: @capacitor/share + @capacitor/filesystem 플러그인이 들어 있으면 그것으로
 */
export async function sharePdf(blob, name, title, text) {
  const file = toFile(blob, name);
  if (canShareFile(file)) {
    try {
      // 글자를 함께 넣으면 파일을 빼고 글자만 받는 앱이 있어 파일·제목만
      await navigator.share(text ? { files: [file], title, text } : { files: [file], title });
      return "shared";
    } catch (e) {
      return e && e.name === "AbortError" ? "cancel" : "fail";
    }
  }
  const P = nativePlugins();
  if (P) {
    try {
      const w = await P.Filesystem.writeFile({ path: name, data: await toB64(blob), directory: "CACHE" });
      await P.Share.share({ title, text, files: [w.uri], dialogTitle: "지적사항 PDF 보내기" });
      return "shared";
    } catch (e) {
      return /cancel/i.test(String((e && e.message) || "")) ? "cancel" : "fail";
    }
  }
  return "none";
}
