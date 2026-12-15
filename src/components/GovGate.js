// (v2.61.0) 공무원용 첫 화면 — 비밀번호 로그인·사용 신청
import { useState } from "react";
import { savedPw, govLogin, govApply, govForget } from "../lib/gov";
import { OPEN_PATH, PUBLIC_OUT } from "../lib/edition";

export default function GovGate({ version, onEnter }) {
  const saved = savedPw();
  const [typing, setTyping] = useState(!saved);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [apply, setApply] = useState(false);

  const go = async (p) => {
    if (!p) return setMsg("비밀번호를 입력해 주십시오.");
    setBusy(true);
    setMsg("");
    const r = await govLogin(p);
    setBusy(false);
    if (r.ok) return onEnter();
    if (r.error) return setMsg(r.error);
    if (r.changed) {
      setTyping(true);
      return setMsg("비밀번호가 바뀌었습니다. 새 비밀번호를 입력해 주십시오.");
    }
    setMsg("비밀번호가 맞지 않습니다.");
  };

  return (
    <div className="gate">
      <div className="gate-box">
        <div className="gate-t">
          소방시설 적용·안전관리 검토 시스템<span className="gate-ed">공무원용</span>
        </div>
        <p className="gate-note">
          건축물대장·업소 조회에 쓰는 공공데이터 API는 하루 조회 건수가 정해져 있어, <b>일반용</b>과 <b>공무원용</b>으로 나누어 운영하게 되었습니다. 너그러이 양해 부탁드립니다.
          <br />
          공무원용이 필요하시면 아래 <b>사용 신청</b>에 편하게 남겨 주세요. 확인 후 휴대폰으로 비밀번호를 보내 드리겠습니다.
        </p>

        {!typing ? (
          <div className="gate-login">
            <button type="button" className="gate-btn" disabled={busy} onClick={() => go(saved)}>
              {busy ? "확인 중…" : "로그인"}
            </button>
            <div className="gate-sub">
              저장된 비밀번호로 들어갑니다 ·{" "}
              <button type="button" className="gate-link" onClick={() => setTyping(true)}>
                다른 비밀번호 입력
              </button>{" "}
              ·{" "}
              <button
                type="button"
                className="gate-link"
                onClick={() => {
                  govForget();
                  setTyping(true);
                  setMsg("이 기기에 저장된 비밀번호를 지웠습니다.");
                }}
              >
                저장된 비밀번호 지우기
              </button>
            </div>
          </div>
        ) : (
          <form
            className="gate-login"
            onSubmit={(e) => {
              e.preventDefault();
              go(pw.trim());
            }}
          >
            <div className="gate-row">
              <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호" autoComplete="current-password" maxLength={40} autoFocus aria-label="공무원용 비밀번호" />
              <button type="submit" className="gate-btn" disabled={busy}>
                {busy ? "확인 중…" : "로그인"}
              </button>
            </div>
            <div className="gate-sub">비밀번호는 이 기기에 저장되어 다음부터는 한 번만 누르면 됩니다.</div>
          </form>
        )}
        {msg && <div className="gate-msg">{msg}</div>}

        <div className="gate-acts">
          <button type="button" className={`gate-apply-btn${apply ? " on" : ""}`} onClick={() => setApply((v) => !v)}>
            {apply ? "사용 신청 닫기" : "사용 신청"}
          </button>
          <a className="gate-open" href={OPEN_PATH}>
            일반용으로 바로 쓰기 →<small>아래 기능 제외</small>
          </a>
        </div>
        <div className="gate-out">
          <b>일반용에서는 쓸 수 없는 기능</b>
          <ul>
            {PUBLIC_OUT.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <span>일반용: 신축 건축물 · 기존 건축물 · 보조 계산기 · 현장 확인 · 미니게임 · 점검 · 사용 안내</span>
        </div>
        {apply && <ApplyForm />}
        <div className="gate-foot">v{version} · 업무 참고용(법적 효력 없음)</div>
      </div>
    </div>
  );
}

function ApplyForm() {
  const [f, setF] = useState({ name: "", phone: "", msg: "", agree: false });
  const [st, setSt] = useState({ busy: false, done: false, err: "" });
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: k === "agree" ? e.target.checked : e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setSt({ busy: false, done: false, err: "소속·이름을 적어 주십시오." });
    if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(f.phone.trim())) return setSt({ busy: false, done: false, err: "휴대폰 번호를 확인해 주십시오(예: 010-1234-5678)." });
    if (!f.agree) return setSt({ busy: false, done: false, err: "개인정보 수집·이용에 동의해 주십시오." });
    setSt({ busy: true, done: false, err: "" });
    const r = await govApply({ ...f, name: f.name.trim(), phone: f.phone.trim(), msg: f.msg.trim() });
    setSt(r.ok ? { busy: false, done: true, err: "" } : { busy: false, done: false, err: r.error });
  };
  if (st.done)
    return (
      <div className="gate-form gate-done">
        신청되었습니다. 감사합니다.
        <br />
        확인 후 <b>{f.phone}</b>(으)로 비밀번호를 보내 드리겠습니다.
      </div>
    );
  return (
    <form className="gate-form" onSubmit={submit}>
      <label>
        <span>
          소속·이름<em>*</em>
        </span>
        <input value={f.name} onChange={set("name")} maxLength={60} placeholder="예: ○○소방서 예방안전과 홍길동" />
      </label>
      <label>
        <span>
          휴대폰 번호<em>*</em>
        </span>
        <input value={f.phone} onChange={set("phone")} maxLength={13} inputMode="tel" placeholder="010-1234-5678" />
      </label>
      <label>
        <span>남기실 말씀</span>
        <textarea rows={3} value={f.msg} onChange={set("msg")} maxLength={1000} placeholder="쓰시려는 업무나 하고 싶은 말씀을 편하게 적어 주세요." />
      </label>
      <label className="gate-agree">
        <input type="checkbox" checked={f.agree} onChange={set("agree")} />
        <span>
          개인정보 수집·이용에 동의합니다.
          <small>항목: 소속·이름, 휴대폰 번호 · 목적: 공무원용 비밀번호 회신 · 보유: 회신 후 삭제(최대 6개월) · 동의하지 않으면 신청할 수 없습니다.</small>
        </span>
      </label>
      {st.err && <div className="gate-msg">{st.err}</div>}
      <button type="submit" className="gate-btn" disabled={st.busy}>
        {st.busy ? "보내는 중…" : "신청 보내기"}
      </button>
    </form>
  );
}
