// (v2.79.0) 관리자 › 사용 신청 — 초대(문자·QR)
//  · 일반용/공무원용을 골라 휴대폰 번호를 넣고 「초대」 → 휴대폰 문자 앱이 열림(보내기는 직접)
//  · 공무원용 문자에만 비밀번호를 넣음(비밀번호는 관리자 로그인 뒤 서버에서 받은 값)
//  · 「QR」 → 발표·교육용 큰 QR(주소만 담김, 비밀번호는 넣지 않음) — QR은 기기 안에서 만듦
import { useEffect, useState } from "react";
import QrSvg from "./QrSvg";
import { copyText } from "../lib/share";
import { useBack } from "../lib/backNav";
import { OPEN_PATH } from "../lib/edition";

export const SITE = "https://hfls.vercel.app";
const NAME = "[소방시설 적용·안전관리 검토 시스템]";

/** 판별 주소 — 일반용은 /open, 공무원용은 기본 주소 */
export const inviteUrl = (kind) => (kind === "gov" ? SITE : `${SITE}${OPEN_PATH}`);

/** 문자 본문 — 공무원용은 비밀번호 포함 */
export function inviteText(kind, pw) {
  const lines = [NAME, "건축허가 당시 기준과 현행 기준으로 소방시설 적용을 검토하는 업무 참고용 웹앱입니다."];
  if (kind === "gov") lines.push(`공무원용: ${inviteUrl("gov")}`, `비밀번호: ${pw}`);
  else lines.push(`일반용: ${inviteUrl("public")}`);
  lines.push("홈 화면에 추가하면 앱처럼 쓸 수 있습니다.");
  return lines.join("\n");
}

/** 휴대폰 번호 → 숫자만(010-1234-5678 → 01012345678), 휴대폰 번호가 아니면 "" */
export function normPhone(s) {
  const n = String(s || "").replace(/[\s\-().]/g, "").replace(/^\+82/, "0");
  return /^01[016789]\d{7,8}$/.test(n) ? n : "";
}

/** 문자 앱 열기 링크 */
export const smsHref = (phone, body) => `sms:${phone}?body=${encodeURIComponent(body)}`;

function QrBig({ kind, onClose }) {
  useBack(true, onClose);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const url = inviteUrl(kind);
  return (
    <div className="modal-bg qrb-bg no-print" onClick={() => onClose()}>
      <div className="qrb" role="dialog" aria-modal="true" aria-label="사이트 주소 QR" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-x qrb-x" onClick={() => onClose()} aria-label="닫기">
          ×
        </button>
        <div className="qrb-t">소방시설 적용·안전관리 검토 시스템 · {kind === "gov" ? "공무원용" : "일반용"}</div>
        <QrSvg text={url} className="qrb-qr" title={`${url} QR 코드`} />
        <div className="qrb-url">{url.replace(/^https:\/\//, "")}</div>
        <div className="qrb-sub">휴대폰 카메라로 찍으면 바로 열립니다{kind === "gov" ? " · 비밀번호는 따로 안내" : ""}</div>
      </div>
    </div>
  );
}

export default function GovInvite({ pw }) {
  const [kind, setKind] = useState("public");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [qr, setQr] = useState(false);
  const noPw = kind === "gov" && !pw;
  const body = noPw ? "" : inviteText(kind, pw);

  const invite = () => {
    if (noPw) return setNote("공무원용 비밀번호를 먼저 정하십시오.");
    const n = normPhone(phone);
    if (!n) return setNote("휴대폰 번호를 확인해 주십시오(예: 010-1234-5678).");
    setNote("문자 앱이 열리면 내용을 확인하고 보내기를 누르십시오. PC에서는 열리지 않으니 「내용 복사」를 쓰십시오.");
    window.location.href = smsHref(n, body);
  };
  const copy = async () => {
    if (noPw) return setNote("공무원용 비밀번호를 먼저 정하십시오.");
    setNote((await copyText(body)) ? "문자 내용을 복사했습니다." : "복사하지 못했습니다 — 아래 내용을 직접 골라 복사하십시오.");
  };

  return (
    <div className="card prose">
      <div className="card-t">초대</div>
      <div className="inv-kind" role="radiogroup" aria-label="초대할 판">
        {[
          ["public", "일반용"],
          ["gov", "공무원용"],
        ].map(([k, l]) => (
          <label key={k} className={`inv-opt${kind === k ? " on" : ""}`}>
            <input type="radio" name="inv-kind" value={k} checked={kind === k} onChange={() => { setKind(k); setNote(""); }} />
            {l}
          </label>
        ))}
      </div>
      <div className="ga-row">
        <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} placeholder="휴대폰 번호" aria-label="초대할 휴대폰 번호" onKeyDown={(e) => e.key === "Enter" && invite()} />
        <button type="button" className="btn" onClick={invite}>
          초대
        </button>
      </div>
      <div className="inv-acts">
        <button type="button" className="btn small" onClick={copy}>
          내용 복사
        </button>
        <button type="button" className="btn small" onClick={() => setQr(true)}>
          QR
        </button>
      </div>
      {note && <div className="muted small">{note}</div>}
      {noPw ? <div className="w-err">공무원용 비밀번호가 없어 공무원용 초대 문자를 만들 수 없습니다.</div> : <pre className="inv-body">{body}</pre>}
      <div className="muted small">
        「초대」는 휴대폰에서 문자 앱을 엽니다(보내기는 직접 누름). 「QR」은 발표 화면에 크게 띄우는 주소 QR이며 공무원용도 비밀번호는 담기지 않습니다.
      </div>
      {qr && <QrBig kind={kind} onClose={() => setQr(false)} />}
    </div>
  );
}
