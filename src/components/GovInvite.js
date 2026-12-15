// (v2.79.0) 관리자 › 사용 신청 — 초대(문자·QR)
//  · 일반용/공무원용을 골라 휴대폰 번호를 넣고 「초대」 → 휴대폰 문자 앱이 열림(보내기는 직접)
//  · 공무원용 문자에만 비밀번호를 넣음(비밀번호는 관리자 로그인 뒤 서버에서 받은 값)
//  · 「QR」 → 발표·교육용 큰 QR(주소만 담김, 비밀번호는 넣지 않음) — QR은 기기 안에서 만듦
//  · (v2.80.0) 받는 사람 여러 명 — 직접 입력(쉼표·줄바꿈으로 여러 번호 한꺼번에)·연락처에서 가져오기(Contact Picker를 지원하는 기기만, 예: 안드로이드 크롬)
//    「한 번에」 문자 앱 하나에 모두 넣기(단체 문자방이 될 수 있음) / 「한 명씩」 차례로 문자 앱 열기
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
//  (v2.80.1) 숫자·+ 말고는 모두 지움 — 연락처 번호에 섞인 보이지 않는 글자(방향 표시 등)·「+82 10」「+82 010」 모두 처리
export function normPhone(s) {
  const n = String(s || "")
    .replace(/[^\d+]/g, "")
    .replace(/^\+?820?(?=1[016789])/, "0")
    .replace(/\+/g, "");
  return /^01[016789]\d{7,8}$/.test(n) ? n : "";
}

/** 문자 앱 열기 링크 */
export const smsHref = (phone, body) => `sms:${phone}?body=${encodeURIComponent(body)}`;

/** 아이폰·아이패드 */
export const isIOS = () => typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** 여러 명 한 번에 — 아이폰은 sms:/open?addresses=, 그 밖은 쉼표로 잇기(RFC 5724) */
export function smsMultiHref(phones, body, ios) {
  if (phones.length === 1) return smsHref(phones[0], body);
  const b = encodeURIComponent(body);
  return ios ? `sms:/open?addresses=${phones.join(",")}&body=${b}` : `sms:${phones.join(",")}?body=${b}`;
}

/** 입력 글에서 휴대폰 번호 여러 개 → [{phone}] (쉼표·세미콜론·줄바꿈·「/」로 나눔, 잘못된 것은 bad로) */
export function parsePhones(text) {
  const ok = [];
  const bad = [];
  for (const t of String(text || "").split(/[,;\n/]+/)) {
    const s = t.trim();
    if (!s) continue;
    const n = normPhone(s);
    if (n) ok.push(n);
    else {
      // 띄어쓰기로만 나눈 여러 번호(010-1111-2222 010-3333-4444)
      const parts = s.split(/\s+/).map(normPhone);
      if (parts.length > 1 && parts.every(Boolean)) ok.push(...parts);
      else bad.push(s);
    }
  }
  return { ok, bad };
}

/** 받는 사람 목록에 더하기(같은 번호는 한 번만) */
export function addPeople(list, add) {
  const out = [...list];
  for (const p of add) if (p.phone && !out.some((x) => x.phone === p.phone)) out.push(p);
  return out;
}

/** 연락처 선택 지원 여부(Contact Picker API) */
export const canPickContacts = () => typeof navigator !== "undefined" && !!(navigator.contacts && navigator.contacts.select) && typeof window !== "undefined" && "ContactsManager" in window;

/** (v2.80.1) 연락처 버튼 안내 — 기기·브라우저별
 *  · 크롬(안드로이드, 크롬으로 설치한 홈 화면 앱 포함): 바로 연락처 선택
 *  · 삼성 인터넷·HFLS 안드로이드 앱(WebView)·아이폰: Contact Picker를 지원하지 않음 → 이유와 여는 곳 안내 */
export function contactEnv(ua, opts = {}) {
  const u = String(ua || "");
  const android = /Android/i.test(u);
  const ios = /iPad|iPhone|iPod/.test(u) || !!opts.iPadOS;
  if (opts.supported) return { show: true, ok: true };
  if (!android && !ios) return { show: false, ok: false };
  if (ios) return { show: true, ok: false, why: "아이폰(사파리·크롬 모두)은 연락처 가져오기를 지원하지 않습니다 — 번호를 직접 넣거나 연락처 앱에서 번호를 복사해 붙여 넣으십시오(여러 명은 쉼표로)." };
  if (opts.app || /; wv\)/.test(u))
    return { show: true, ok: false, why: "HFLS 앱(설치한 안드로이드 앱) 안에서는 연락처 가져오기가 되지 않습니다 — 크롬에서 hfls.vercel.app을 열어 관리자 로그인 후 쓰십시오.", chrome: true };
  if (/SamsungBrowser/i.test(u))
    return { show: true, ok: false, why: "삼성 인터넷은 연락처 가져오기를 지원하지 않습니다 — 아래 「크롬으로 열기」를 눌러 크롬에서 관리자 로그인 후 쓰십시오.", chrome: true };
  return { show: true, ok: false, why: "이 브라우저는 연락처 가져오기를 지원하지 않습니다 — 크롬에서 열어 주십시오.", chrome: true };
}

/** 안드로이드 — 지금 주소를 크롬으로 여는 링크 */
export const chromeIntent = (href) => {
  const m = /^https:\/\/(.*)$/.exec(href || "");
  return m ? `intent://${m[1]}#Intent;scheme=https;package=com.android.chrome;end` : "";
};

/** 연락처에서 고르기 → [{name, phone}] (휴대폰 번호가 없는 사람은 뺌) */
export async function pickContacts() {
  const res = await navigator.contacts.select(["name", "tel"], { multiple: true });
  const out = [];
  for (const c of res || []) {
    const phone = (c.tel || []).map(normPhone).find(Boolean);
    if (phone) out.push({ name: (c.name && c.name[0]) || "", phone });
  }
  return out;
}

const fmtPhone = (n) => (n.length === 11 ? `${n.slice(0, 3)}-${n.slice(3, 7)}-${n.slice(7)}` : `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`);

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
  const [people, setPeople] = useState([]); // [{name, phone}]
  const [step, setStep] = useState(-1); // 한 명씩 보낼 때 다음 차례(-1: 시작 전)
  const [note, setNote] = useState("");
  const [qr, setQr] = useState(false);
  const noPw = kind === "gov" && !pw;
  const body = noPw ? "" : inviteText(kind, pw);
  const pickOk = canPickContacts();
  const cEnv = contactEnv(typeof navigator !== "undefined" ? navigator.userAgent : "", {
    supported: pickOk,
    app: typeof window !== "undefined" && !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
    iPadOS: typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1,
  });
  const [cHelp, setCHelp] = useState(false);

  const addTyped = () => {
    const { ok, bad } = parsePhones(phone);
    if (!ok.length) {
      setNote(phone.trim() ? "휴대폰 번호를 확인해 주십시오(예: 010-1234-5678)." : "휴대폰 번호를 넣어 주십시오.");
      return null;
    }
    const next = addPeople(people, ok.map((p) => ({ name: "", phone: p })));
    setPeople(next);
    setPhone(bad.join(", "));
    setStep(-1);
    setNote(bad.length ? `휴대폰 번호가 아닌 것은 남겨 두었습니다: ${bad.join(", ")}` : "");
    return next;
  };
  const fromContacts = async () => {
    if (!pickOk) {
      setCHelp(true);
      return;
    }
    try {
      const got = await pickContacts();
      if (!got.length) return setNote("고른 사람 중 휴대폰 번호가 있는 사람이 없습니다.");
      setPeople((p) => addPeople(p, got));
      setStep(-1);
      setNote(`연락처에서 ${got.length}명을 넣었습니다.`);
    } catch (e) {
      setNote(`연락처를 열지 못했습니다(${(e && e.name) || "오류"}) — 번호를 직접 넣어 주십시오.`);
    }
  };
  const targets = () => {
    if (noPw) {
      setNote("공무원용 비밀번호를 먼저 정하십시오.");
      return null;
    }
    // 칸에 남은 번호가 있으면 먼저 더함(한 명만 칠 때는 「추가」 없이 바로 「초대」)
    const list = parsePhones(phone).ok.length ? addTyped() : people;
    if (!list || !list.length) {
      setNote("받는 사람을 넣어 주십시오.");
      return null;
    }
    return list;
  };
  const inviteAll = () => {
    const list = targets();
    if (!list) return;
    setNote(
      list.length > 1
        ? "문자 앱에 받는 사람이 모두 들어갔는지 확인하고 보내기를 누르십시오. 한 번에 보내면 받는 사람끼리 번호가 보이는 단체 문자방이 될 수 있습니다."
        : "문자 앱이 열리면 내용을 확인하고 보내기를 누르십시오. PC에서는 열리지 않으니 「내용 복사」를 쓰십시오."
    );
    window.location.href = smsMultiHref(list.map((x) => x.phone), body, isIOS());
  };
  const inviteNext = () => {
    const list = targets();
    if (!list) return;
    const i = step < 0 || step >= list.length ? 0 : step;
    const p = list[i];
    setStep(i + 1);
    setNote(i + 1 < list.length ? `${i + 1}/${list.length} — 보낸 뒤 이 화면으로 돌아와 「다음 사람」을 누르십시오.` : `${list.length}명 모두 문자 앱을 열었습니다.`);
    window.location.href = smsHref(p.phone, body);
  };
  const remove = (ph) => {
    setPeople((l) => l.filter((x) => x.phone !== ph));
    setStep(-1);
  };
  const copy = async () => {
    if (noPw) return setNote("공무원용 비밀번호를 먼저 정하십시오.");
    setNote((await copyText(body)) ? "문자 내용을 복사했습니다." : "복사하지 못했습니다 — 아래 내용을 직접 골라 복사하십시오.");
  };
  const many = people.length > 1;
  const nextLabel = step > 0 && step < people.length ? `다음 사람 (${step + 1}/${people.length})` : "한 명씩";

  return (
    <div className="card prose">
      <div className="card-t">초대</div>
      <div className="inv-kind" role="radiogroup" aria-label="초대할 판">
        {[
          ["public", "일반용"],
          ["gov", "공무원용"],
        ].map(([k, l]) => (
          <label key={k} className={`inv-opt${kind === k ? " on" : ""}`}>
            <input
              type="radio"
              name="inv-kind"
              value={k}
              checked={kind === k}
              onChange={() => {
                setKind(k);
                setNote("");
              }}
            />
            {l}
          </label>
        ))}
      </div>
      <div className="ga-row">
        <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={400} placeholder="휴대폰 번호(여러 명은 쉼표로)" aria-label="초대할 휴대폰 번호" onKeyDown={(e) => e.key === "Enter" && addTyped()} />
        <button type="button" className="btn small" onClick={addTyped}>
          추가
        </button>
        {cEnv.show && (
          <button type="button" className="btn small" onClick={fromContacts}>
            연락처
          </button>
        )}
      </div>
      {cHelp && cEnv.why && (
        <div className="inv-help">
          {cEnv.why}
          {cEnv.chrome && chromeIntent(window.location.href) && (
            <>
              {" "}
              <a className="w-link" href={chromeIntent(window.location.href)}>
                크롬으로 열기
              </a>
            </>
          )}
        </div>
      )}
      {people.length > 0 && (
        <div className="inv-people" aria-label="받는 사람">
          {people.map((p, i) => (
            <span key={p.phone} className={`inv-chip${step > i ? " sent" : ""}`}>
              {p.name ? `${p.name} ` : ""}
              {fmtPhone(p.phone)}
              <button type="button" aria-label={`${p.name || fmtPhone(p.phone)} 빼기`} onClick={() => remove(p.phone)}>
                ×
              </button>
            </span>
          ))}
          <button type="button" className="w-link" onClick={() => { setPeople([]); setStep(-1); }}>
            모두 지우기
          </button>
        </div>
      )}
      <div className="inv-acts">
        <button type="button" className="btn" onClick={inviteAll}>
          {many ? `초대 — 한 번에 ${people.length}명` : "초대"}
        </button>
        {many && (
          <button type="button" className="btn" onClick={inviteNext}>
            {nextLabel}
          </button>
        )}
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
        「초대」는 휴대폰에서 문자 앱을 엽니다(보내기는 직접 누름). 여러 명은 「한 번에」(문자 앱 하나에 모두) 또는 「한 명씩」(한 사람씩 차례로)으로 보냅니다.{" "}
        {pickOk ? "「연락처」로 휴대폰 연락처에서 여러 명을 고를 수 있습니다. " : "연락처에서 고르기는 안드로이드 크롬에서만 됩니다(삼성 인터넷·HFLS 앱·아이폰·PC는 번호를 직접 입력). "}
        「QR」은 발표 화면에 크게 띄우는 주소 QR이며 공무원용도 비밀번호는 담기지 않습니다.
      </div>
      {qr && <QrBig kind={kind} onClose={() => setQr(false)} />}
    </div>
  );
}
