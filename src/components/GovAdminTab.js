// (v2.61.0) 관리자 › 사용 신청 — 공무원용 비밀번호 변경·사용 신청 목록·공공데이터 호출 수
import { useEffect, useState } from "react";
import { govAdminLoad, govAdminSetPw, govAdminDelete, govSave, govAdminTg, govAdminSent, canDelete, sentLabel, seenLoad, seenSave, newIds } from "../lib/gov";
import GovInvite from "./GovInvite"; // (v2.79.0) 초대 문자·QR

const SITE = "https://hfls.vercel.app";
const lsOf = () => {
  try {
    return window.localStorage;
  } catch (e) {
    return null;
  }
};

export default function GovAdminTab({ adminPw }) {
  const [d, setD] = useState({ loading: true, error: "", pw: "", items: [], usage: [] });
  const [np, setNp] = useState("");
  const [note, setNote] = useState("");
  const [fresh, setFresh] = useState([]); // (v2.38.28) 마지막으로 본 뒤 들어온 신청 id
  const [tg, setTg] = useState(null); // (v2.38.28) 텔레그램 알림 설정 확인 결과
  const [tgBusy, setTgBusy] = useState(false);
  const [note2, setNote2] = useState(""); // (v2.38.29) 보냄 기록 저장 실패 안내

  const load = async () => {
    if (!adminPw) return setD({ loading: false, error: "서버 관리자 비밀번호(Vercel 환경변수 ADMIN_PW)로 로그인해야 볼 수 있습니다.", pw: "", items: [], usage: [] });
    setD((o) => ({ ...o, loading: true }));
    const r = await govAdminLoad(adminPw);
    setD(r.ok ? { loading: false, error: "", pw: r.pw, items: r.items || [], usage: r.usage || [] } : { loading: false, error: r.error, pw: "", items: [], usage: [] });
    if (r.ok) {
      // (v2.38.28) 새 신청 표시 — 이번에 본 목록은 다음부터 새 신청이 아님
      const ls = lsOf();
      setFresh(newIds(r.items || [], seenLoad(ls)));
      seenSave(ls, r.items || []);
    }
  };
  const tgCheck = async (test) => {
    setTgBusy(true);
    const r = await govAdminTg(adminPw, test);
    setTgBusy(false);
    setTg(r);
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = async () => {
    const p = np.trim();
    if (p.length < 4 || /\s/.test(p)) return setNote("공백 없이 4자 이상으로 정해 주십시오.");
    if (!window.confirm(`공무원용 비밀번호를 「${p}」(으)로 바꿀까요?\n지금 쓰는 사람들은 모두 새 비밀번호를 입력해야 합니다.`)) return;
    const r = await govAdminSetPw(adminPw, p);
    if (!r.ok) return setNote(r.error);
    if (r.token) govSave(r.pw, r.token); // 이 기기는 새 비밀번호로 저장
    setNp("");
    setNote("바꿨습니다.");
    setD((o) => ({ ...o, pw: r.pw }));
  };
  const del = async (id) => {
    if (!window.confirm("이 신청을 지울까요? (회신을 마쳤으면 지우는 것이 원칙입니다)")) return;
    const r = await govAdminDelete(adminPw, id);
    if (r.ok) {
      setD((o) => ({ ...o, items: o.items.filter((x) => x.id !== id) }));
      setFresh((f) => f.filter((x) => x !== id));
    }
  };
  // (v2.38.29) 「비밀번호 문자」를 누른 순간 보냄으로 기록 — 실제로 문자를 보냈는지는 앱이 알 수 없음
  const setSent = (id, sentAt) => setD((o) => ({ ...o, items: o.items.map((x) => (x.id === id ? { ...x, sentAt } : x)) }));
  const markSent = async (it) => {
    const before = it.sentAt || "";
    const now = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
    setSent(it.id, before || now); // 화면에는 바로 표시
    const r = await govAdminSent(adminPw, it.id, true);
    if (r.ok && r.sentAt) setSent(it.id, r.sentAt);
    else if (!r.ok) {
      setSent(it.id, before);
      setNote2(`보냄 기록을 저장하지 못했습니다: ${r.error}`);
    }
  };
  const unSent = async (it) => {
    if (!window.confirm(`「${it.name}」 신청의 보냄 기록을 지울까요?\n(잘못 눌러 문자를 보내지 않았을 때)`)) return;
    const r = await govAdminSent(adminPw, it.id, false);
    if (r.ok) setSent(it.id, "");
    else setNote2(`보냄 취소를 저장하지 못했습니다: ${r.error}`);
  };
  const sms = (it) => `sms:${it.phone.replace(/-/g, "")}?body=${encodeURIComponent(`[소방시설 적용·안전관리 검토 시스템] 공무원용 비밀번호: ${d.pw}\n${SITE}`)}`;

  return (
    <div className="info">
      <div className="card prose">
        <div className="card-head">
          <div className="card-t">공무원용 비밀번호</div>
          <button type="button" className="btn small" onClick={load}>
            새로고침
          </button>
        </div>
        {d.error && <div className="w-err">{d.error}</div>}
        {/* (v2.63.2) 비밀번호가 아직 없을 때(저장소 값·GOV_PW 모두 없음)도 정할 수 있게 */}
        {!d.loading && !d.error && (
          <>
            {d.pw ? (
              <p>
                지금 비밀번호: <b className="ga-pw">{d.pw}</b>
              </p>
            ) : (
              <p className="w-err">비밀번호가 아직 없습니다 — 지금은 아무도 공무원용에 로그인할 수 없습니다. 아래에서 정하십시오.</p>
            )}
            <div className="ga-row">
              <input value={np} onChange={(e) => setNp(e.target.value)} maxLength={40} placeholder="새 비밀번호" aria-label="새 비밀번호" />
              <button type="button" className="btn" onClick={change}>
                {d.pw ? "바꾸기" : "정하기"}
              </button>
            </div>
            <div className="muted small">바꾸면 저장된 비밀번호로는 로그인되지 않아 모두 새 비밀번호를 입력해야 합니다. {note}</div>
          </>
        )}
      </div>

      {!d.loading && !d.error && <GovInvite pw={d.pw} />}

      <div className="card prose">
        <div className="card-t">
          사용 신청 {d.items.length ? `(${d.items.length}건)` : ""}
          {fresh.length > 0 && <span className="ga-new">새 신청 {fresh.length}건</span>}
        </div>
        {d.loading && <div className="muted">불러오는 중…</div>}
        {!d.loading && !d.error && d.items.length === 0 && <div className="muted">신청이 없습니다.</div>}
        {d.items.map((it) => (
          <div key={it.id} className="rp">
            <div className="rp-h">
              {fresh.includes(it.id) && <span className="ga-new sm">새</span>}
              <b>{it.name}</b>
              <span className="muted small">{it.at}</span>
              <span className="rp-acts">
                <a className="w-link" href={`tel:${it.phone.replace(/-/g, "")}`}>
                  {it.phone}
                </a>
                {d.pw && (
                  <a className="w-link" href={sms(it)} onClick={() => markSent(it)}>
                    비밀번호 문자
                  </a>
                )}
                {canDelete(it) && (
                  <button type="button" className="w-link danger" onClick={() => del(it.id)}>
                    삭제(회신 완료)
                  </button>
                )}
              </span>
            </div>
            {/* (v2.38.29) 비밀번호 문자 보냄 표시 */}
            <div className="ga-sent">
              {it.sentAt ? (
                <>
                  <span className="ga-sent-on">보냄 {sentLabel(it.sentAt)}</span>
                  <button type="button" className="w-link" onClick={() => unSent(it)}>
                    보냄 취소
                  </button>
                </>
              ) : it.track ? (
                <span className="ga-sent-off">안 보냄</span>
              ) : (
                <span className="muted small">예전 신청(보냄 기록 없음)</span>
              )}
            </div>
            {it.msg && <div className="rp-msg">{it.msg}</div>}
          </div>
        ))}
        {note2 && <div className="w-err">{note2}</div>}
        <div className="muted small">휴대폰에서 「비밀번호 문자」를 누르면 비밀번호와 주소가 담긴 문자 창이 열리고, 그 신청에 「보냄」과 시각이 기록되며 「삭제(회신 완료)」가 나타납니다. 문자 창에서 실제로 보냈는지는 앱이 알 수 없으니, 보내지 않았으면 「보냄 취소」를 누르십시오. 회신 후에는 지워 주십시오(최대 6개월 보관). 「새 신청」은 이 기기에서 마지막으로 이 목록을 본 뒤 들어온 신청입니다.</div>
      </div>

      {/* (v2.38.28) 텔레그램 알림 — 신청이 들어오면 이름만 알림 */}
      {adminPw && (
        <div className="card prose">
          <div className="card-t">텔레그램 알림</div>
          <p className="muted small">
            사용 신청이 들어오면 텔레그램으로 「새 공무원용 사용신청 1건(이름)」만 알립니다. 연락처·내용은 이 화면에서 확인합니다. Vercel 환경변수 TELEGRAM_BOT_TOKEN(봇 토큰)과 TELEGRAM_CHAT_ID(받는 사람 번호)를 넣고 다시 배포하면 켜집니다.
          </p>
          <div className="ga-row">
            <button type="button" className="btn small" disabled={tgBusy} onClick={() => tgCheck(false)}>
              설정 확인
            </button>
            <button type="button" className="btn small" disabled={tgBusy} onClick={() => tgCheck(true)}>
              시험 알림 보내기
            </button>
          </div>
          {tgBusy && <div className="muted">확인 중…</div>}
          {tg && !tgBusy && (
            <div className="ga-tg">
              {tg.error ? (
                <div className="w-err">{tg.error}</div>
              ) : (
                <>
                  <div>
                    봇 토큰: <b>{tg.token ? "있음" : "없음"}</b> · 받는 사람 번호: <b>{tg.chat ? "있음" : "없음"}</b> → 알림 <b>{tg.token && tg.chat ? "켜짐" : "꺼짐"}</b>
                  </div>
                  {tg.chatsError && <div className="w-err">봇 확인 실패: {tg.chatsError}</div>}
                  {tg.token && Array.isArray(tg.chats) && (
                    <div>
                      {tg.chats.length === 0 ? (
                        <span className="muted">봇에게 말을 건 사람이 없습니다. 텔레그램에서 만든 봇에게 아무 글이나 보낸 뒤 다시 「설정 확인」을 누르십시오.</span>
                      ) : (
                        <>
                          봇에게 말을 건 사람(이 번호를 TELEGRAM_CHAT_ID에 넣으십시오):
                          {tg.chats.map((c) => (
                            <div key={c.id}>
                              <b className="ga-pw">{c.id}</b> <span className="muted small">{c.name}</span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                  {tg.test && (tg.test.ok ? <div>시험 알림을 보냈습니다. 텔레그램을 확인하십시오.</div> : <div className="w-err">시험 알림 실패: {tg.test.error}</div>)}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {d.usage.length > 0 && (
        <div className="card prose">
          <div className="card-t">바깥 API 실제 호출 수(최근 7일, 캐시로 처리된 조회 제외)</div>
          <table className="ga-tb">
            <thead>
              <tr>
                <th>날짜</th>
                <th>공공데이터포털</th>
                <th>주소검색</th>
              </tr>
            </thead>
            <tbody>
              {d.usage.map((u) => (
                <tr key={u.day}>
                  <td>{u.day}</td>
                  <td>{u.data.toLocaleString("ko-KR")}</td>
                  <td>{u.juso.toLocaleString("ko-KR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="muted small">공공데이터포털 수는 건축HUB·행정안전부 인허가 서비스를 합친 값입니다. 하루 한도는 서비스마다 따로 있으니 공공데이터포털 마이페이지에서 확인하십시오.</div>
        </div>
      )}
    </div>
  );
}
