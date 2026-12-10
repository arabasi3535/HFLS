// (v2.64.0) 관리자 › 방문 통계 — 공무원용·일반용 따로(방문·방문자·공무원용 로그인)
//  · 방문: 같은 탭 세션당 1회 · 방문자: 하루 동안 같은 IP는 1명(IP 자체는 저장하지 않음)
//  · 판 구분은 v2.64.0 배포일부터 — 그 전 날은 전체 방문만
import { useEffect, useState } from "react";
import { loadStatsDetail } from "../lib/remote";

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const n = (v) => Number(v || 0).toLocaleString("ko-KR");
const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}(${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;
const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0);

function Summary({ title, ed, rows, total, since, login }) {
  const Z = { visits: 0, visitors: 0, logins: 0 };
  const pick = (r) => (r && (!since || r.day >= since) ? r[ed] : Z);
  const tot = (list, k) => sum(list, (r) => pick(r)[k] || 0);
  const line = (label, list) => {
    const pre = !list.length || list.every((r) => since && r.day < since); // 구분 전 날만 → —
    const c = (k) => (pre ? <span className="muted">—</span> : n(tot(list, k)));
    return (
      <tr>
        <th>{label}</th>
        <td>{c("visits")}</td>
        <td>{c("visitors")}</td>
        {login && <td>{c("logins")}</td>}
      </tr>
    );
  };
  return (
    <div className={`st-sum st-${ed}`}>
      <div className="st-sum-h">{title}</div>
      <table className="st-tb">
        <thead>
          <tr>
            <th />
            <th>방문</th>
            <th>방문자</th>
            {login && <th>로그인</th>}
          </tr>
        </thead>
        <tbody>
          {line("오늘", rows.slice(0, 1))}
          {line("어제", rows.slice(1, 2))}
          {rows.length > 7 && line("최근 7일", rows.slice(0, 7))}
          {line(`최근 ${rows.length}일`, rows)}
          <tr className="st-tot">
            <th>누적</th>
            <td>{n(total)}</td>
            <td className="muted">—</td>
            {login && <td className="muted">—</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function StatsAdminTab({ adminPw }) {
  const [days, setDays] = useState(30);
  const [d, setD] = useState({ loading: true });

  const load = async (k = days) => {
    if (!adminPw) return setD({ error: "서버 관리자 비밀번호(Vercel 환경변수 ADMIN_PW)로 로그인해야 볼 수 있습니다." });
    setD((o) => ({ ...o, loading: true }));
    const r = await loadStatsDetail(adminPw, k);
    setD(r.ok ? r : { error: r.error });
  };
  useEffect(() => {
    load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const rows = d.rows || [];
  const since = d.since || "";
  const max = Math.max(1, ...rows.map((r) => r.all));
  const bar = (v, cls) => (
    <span className="st-bar">
      <i className={cls} style={{ width: `${Math.round((v / max) * 90)}px` }} />
      <b>{n(v)}</b>
    </span>
  );

  return (
    <div className="info">
      <div className="card prose">
        <div className="card-head">
          <div className="card-t">방문 통계</div>
          <div className="st-ctl">
            {[7, 30, 90].map((k) => (
              <button key={k} type="button" className={`btn small${days === k ? " on" : ""}`} onClick={() => setDays(k)}>
                {k}일
              </button>
            ))}
            <button type="button" className="btn small" onClick={() => load(days)}>
              새로고침
            </button>
          </div>
        </div>
        {d.error && <div className="w-err">{d.error}</div>}
        {d.loading && !rows.length && <div className="muted">불러오는 중…</div>}
        {rows.length > 0 && (
          <>
            <div className="st-row">
              <Summary title="공무원용" ed="gov" rows={rows} total={d.totals.gov} since={since} login />
              <Summary title="일반용" ed="open" rows={rows} total={d.totals.open} since={since} />
            </div>
            <div className="muted small">
              방문 = 같은 탭은 새로고침해도 1회 · 방문자 = 하루 동안 같은 IP는 1명(기간 합계는 날마다 센 수의 합) · 로그인 = 공무원용 비밀번호 확인 성공 ·{" "}
              {since ? `공무원용·일반용 구분은 ${since}부터(그 전은 전체만)` : "공무원용·일반용 구분은 이 버전 배포 후 첫 방문부터"} · 전체 누적 {n(d.total)}
            </div>
          </>
        )}
      </div>

      {rows.length > 0 && (
        <div className="card prose">
          <div className="card-t">날짜별</div>
          <div className="st-wrap">
            <table className="st-tb st-days">
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>공무원용 방문</th>
                  <th>방문자</th>
                  <th>로그인</th>
                  <th>일반용 방문</th>
                  <th>방문자</th>
                  <th>전체</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const split = since && r.day >= since;
                  return (
                    <tr key={r.day} className={r.day === d.date ? "st-today" : ""}>
                      <th>{md(r.day)}</th>
                      {split ? (
                        <>
                          <td>{bar(r.gov.visits, "g")}</td>
                          <td>{n(r.gov.visitors)}</td>
                          <td>{n(r.gov.logins)}</td>
                          <td>{bar(r.open.visits, "o")}</td>
                          <td>{n(r.open.visitors)}</td>
                        </>
                      ) : (
                        <td colSpan={5} className="muted st-pre">
                          구분 전
                        </td>
                      )}
                      <td>{bar(r.all, "a")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="muted small">전체에는 판 표시가 없는 옛 화면(캐시)의 방문도 들어 있어 두 판의 합보다 조금 클 수 있습니다.</div>
        </div>
      )}
    </div>
  );
}
