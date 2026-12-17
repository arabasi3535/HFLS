import { useEffect, useState } from "react";
import { useBack } from "../lib/backNav";

// ============================================================
// (v2.72.3) 관리자 로그인 창 — 비밀번호를 ●●●●로 가려 입력
//  - 예전 window.prompt는 입력한 글자가 그대로 보여 바꿈
//  - 확인 로직은 App.js의 checkAdmin(pw, keep)이 처리 → 실패 문구만 창 안에 표시
//  - (v2.38.21) 「이 기기에서 30일 동안 로그인 유지」(기본 켬) — 서버가 준 표만 보관
// ============================================================
export default function AdminLogin({ onSubmit, onClose }) {
  useBack(true, onClose); // (v2.74.0) 휴대폰 뒤로가기 → 창 닫기
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(true); // (v2.38.21) 이 기기에서 30일 로그인 유지

  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg("");
    const err = await onSubmit(pw, keep);
    setBusy(false);
    if (err) {
      setMsg(err);
      setPw("");
    }
  };

  return (
    <div className="modal-bg no-print" onClick={onClose}>
      <div className="modal al" role="dialog" aria-modal="true" aria-label="관리자 로그인" onClick={(e) => e.stopPropagation()}>
        <div className="modal-h">
          <b>관리자 비밀번호</b>
          <button type="button" className="modal-x" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>
        <form className="gate-login" onSubmit={submit}>
          <div className="gate-row">
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="비밀번호"
              autoComplete="current-password"
              maxLength={60}
              autoFocus
              aria-label="관리자 비밀번호"
            />
            <button type="submit" className="gate-btn" disabled={busy}>
              {busy ? "확인 중…" : "확인"}
            </button>
          </div>
          <label className="al-keep">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> 이 기기에서 30일 동안 로그인 유지(비밀번호는 저장하지 않음)
          </label>
          {msg && <div className="w-err">{msg}</div>}
        </form>
      </div>
    </div>
  );
}
