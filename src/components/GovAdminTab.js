// (v2.61.0) 관리자 › 사용 신청 — 공무원용 비밀번호 변경·사용 신청 목록·공공데이터 호출 수
import { useEffect, useState } from "react";
import { govAdminLoad, govAdminSetPw, govAdminDelete, govSave } from "../lib/gov";
import GovInvite from "./GovInvite"; // (v2.79.0) 초대 문자·QR

const SITE = "https://hfls.vercel.app";

export default function GovAdminTab({ adminPw }) {
  const [d, setD] = useState({ loading: true, error: "", pw: "", items: [], usage: [] });
  const [np, setNp] = useState("");
  const [note, setNote] = useState("");

  const load = async () => {
    if (!adminPw) return setD({ loading: false, error: "서버 관리자 비밀번호(Vercel 환경변수 ADMIN_PW)로 로그인해야 볼 수 있습니다.", pw: "", items: [], usage: [] });
    setD((o) => ({ ...o, loading: true }));
    const r = await govAdminLoad(adminPw);
    setD(r.ok ? { loading: false, error: "", pw: r.pw, items: r.items || [], usage: r.usage || [] } : { loading: false, error: r.error, pw: "", items: [], usage: [] });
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
    if (r.ok) setD((o) => ({ ...o, items: o.items.filter((x) => x.id !== id) }));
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
        <div className="card-t">사용 신청 {d.items.length ? `(${d.items.length}건)` : ""}</div>
        {d.loading && <div className="muted">불러오는 중…</div>}
        {!d.loading && !d.error && d.items.length === 0 && <div className="muted">신청이 없습니다.</div>}
        {d.items.map((it) => (
          <div key={it.id} className="rp">
            <div className="rp-h">
              <b>{it.name}</b>
              <span className="muted small">{it.at}</span>
              <span className="rp-acts">
                <a className="w-link" href={`tel:${it.phone.replace(/-/g, "")}`}>
                  {it.phone}
                </a>
                {d.pw && (
                  <a className="w-link" href={sms(it)}>
                    비밀번호 문자
                  </a>
                )}
                <button type="button" className="w-link danger" onClick={() => del(it.id)}>
                  삭제(회신 완료)
                </button>
              </span>
            </div>
            {it.msg && <div className="rp-msg">{it.msg}</div>}
          </div>
        ))}
        <div className="muted small">휴대폰에서 「비밀번호 문자」를 누르면 비밀번호와 주소가 담긴 문자 창이 열립니다. 회신 후에는 지워 주십시오(최대 6개월 보관).</div>
      </div>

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
