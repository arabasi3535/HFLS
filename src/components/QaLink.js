import { IS_PUBLIC } from "../lib/edition";

/** 기타 자료 › 질의회신으로 이 검색어를 넘겨 바로 검색(#qa=…) — (v2.61.1) 일반용은 질의회신이 없어 표시 안 함 */
export default function QaLink({ word, label }) {
  const w = String(word || "").replace(/\(.*?\)/g, "").trim();
  if (!w || IS_PUBLIC) return null;
  return (
    <a className="qa-link no-print" href={"#qa=" + encodeURIComponent(w)}>
      🔎 {label || `「${w}」 관련 소방청 질의회신 찾기`}
    </a>
  );
}
