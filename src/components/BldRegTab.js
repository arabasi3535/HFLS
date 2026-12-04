// 「건축물대장」 탭(v2.56.0) — 주소로 건축물대장(건축HUB)을 조회해 기존 건축물 산정 입력으로 넘김
//  · 서버: /api/bld (op=addr 주소검색 → op=bld 표제부·총괄표제부·층별개요·인허가 이력)
//  · 건축주·소유자 정보는 다루지 않음, 대장 출력 기능 없음
import { useEffect, useMemo, useState } from "react";
import { EMPTY } from "./Wizard";
import { toExisting, floorsOf } from "../law/bldreg";
import { getUse, USE_SHORT } from "../law/uses";

const KEY = "hfls_bld_v1";
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null") || {};
  } catch (e) {
    return {};
  }
};
const fmt = (n) => (n == null || n === "" ? "-" : Number(n).toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
const dt = (s) => (s ? s.replace(/-/g, ".") + "." : "-");

async function api(params) {
  const p = new URLSearchParams(params);
  let r;
  try {
    r = await fetch(`/api/bld?${p.toString()}`);
  } catch (e) {
    return { ok: false, error: "서버에 연결하지 못했습니다." };
  }
  try {
    const j = await r.json();
    return j && typeof j === "object" ? j : { ok: false, error: `오류 ${r.status}` };
  } catch (e) {
    return { ok: false, error: r.status === 404 ? "건축물대장 조회 기능이 아직 배포되지 않았습니다." : `오류 ${r.status}` };
  }
}

export default function BldRegTab({ hasExisting, onApply }) {
  const saved = useMemo(load, []);
  const [q, setQ] = useState(saved.q || "");
  const [list, setList] = useState(saved.list || null);
  const [pick, setPick] = useState(saved.pick || null); // 고른 주소
  const [data, setData] = useState(saved.data || null);
  const [pk, setPk] = useState(saved.pk || ""); // 고른 동(표제부)
  const [busy, setBusy] = useState("");
  const [pmsAll, setPmsAll] = useState(false); // 인허가 이력 — 신축·증축 등 외(가설건축물·허가사항 변경 등)도 보기
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ q, list, pick, data, pk }));
    } catch (e) {
      /* 저장 불가·용량 초과 무시 */
    }
  }, [q, list, pick, data, pk]);

  const search = async (e) => {
    if (e) e.preventDefault();
    if (q.trim().length < 2) return setErr("주소를 두 글자 이상 입력하십시오.");
    setBusy("addr");
    setErr("");
    const r = await api({ op: "addr", q: q.trim() });
    setBusy("");
    if (!r.ok) return setErr(r.error || "주소를 찾지 못했습니다.");
    setList(r.list);
    setPick(null);
    setData(null);
    setPk("");
    if (!r.list.length) setErr("검색 결과가 없습니다. 도로명(예: ○○로 12) 또는 지번(예: ○○동 123-4)으로 입력하십시오.");
  };

  /** 초기화 — 검색어·결과·고른 동 모두 지움(기존 건축물 입력값은 그대로) */
  const reset = () => {
    setQ("");
    setList(null);
    setPick(null);
    setData(null);
    setPk("");
    setErr("");
    setPmsAll(false);
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      /* 저장 불가 환경 */
    }
  };

  const choose = async (a) => {
    setPick(a);
    setData(null);
    setPk("");
    setBusy("bld");
    setErr("");
    const r = await api({ op: "bld", sigunguCd: a.sigunguCd, bjdongCd: a.bjdongCd, platGbCd: a.platGbCd, bun: a.bun, ji: a.ji });
    setBusy("");
    if (!r.ok) return setErr(r.error || "건축물대장을 받지 못했습니다.");
    if (!r.titles.length) return setErr("이 지번에 건축물대장(표제부)이 없습니다. 신축 중이거나 무허가·멸실 건축물일 수 있습니다.");
    setData(r);
    const mains = r.titles.filter((t) => !/부속/.test(t.mainAtch));
    if ((mains.length || r.titles.length) === 1) setPk((mains[0] || r.titles[0]).pk || "0");
  };

  const titles = data ? data.titles : [];
  const others = (data && data.others) || [];
  const mainCnt = titles.filter((t) => !/부속/.test(t.mainAtch)).length;
  const short = data && data.recap && data.recap.mainBldCnt > mainCnt ? data.recap.mainBldCnt : 0;
  const KEYGB = /신축|증축|개축|재축|이전|대수선|용도변경/;
  const pmsMain = data ? data.pms.filter((p) => KEYGB.test(p.archGb)) : [];
  const pmsEtc = data ? data.pms.filter((p) => !KEYGB.test(p.archGb)) : [];
  /** 다른 지번의 건축물 → 그 지번으로 다시 조회 */
  const goOther = (t) =>
    choose({ road: t.newPlatPlc || t.platPlc, jibun: t.platPlc, bdNm: t.bldNm, sigunguCd: t.loc.sigunguCd, bjdongCd: t.loc.bjdongCd, platGbCd: t.loc.platGbCd || "0", bun: t.loc.bun, ji: t.loc.ji || "0000" });
  const title = data ? titles.find((t, i) => (t.pk || String(i)) === pk) || null : null;
  const conv = useMemo(() => (data && title ? toExisting(data, title, EMPTY) : null), [data, title]);
  const fl = data && title ? floorsOf(data, title) : [];

  const apply = () => {
    if (!conv) return;
    if (hasExisting && !window.confirm("「기존 건축물」에 입력한 내용을 이 건축물대장 내용으로 바꿀까요?")) return;
    onApply(conv.input);
  };

  return (
    <div className="br">
      <form className="br-search" onSubmit={search}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="도로명 또는 지번 주소 (예: 안동시 강남로 3 / 옥동 123-4)" maxLength={60} />
        <button type="submit" disabled={busy === "addr"}>
          {busy === "addr" ? "찾는 중…" : "주소 검색"}
        </button>
        <button type="button" className="br-reset" onClick={reset} disabled={!q && !list && !data}>
          초기화
        </button>
      </form>
      {err && <div className="br-err">{err}</div>}

      {list && list.length > 0 && !pick && (
        <ul className="br-addrs">
          {list.map((a, i) => (
            <li key={i}>
              <button type="button" onClick={() => choose(a)}>
                <b>{a.road || a.jibun}</b>
                {a.bdNm && <span className="br-bd"> {a.bdNm}</span>}
                <small>{a.jibun}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {pick && (
        <div className="br-pick">
          <span>
            <b>{pick.road || pick.jibun}</b> <small>{pick.jibun}</small>
          </span>
          <button type="button" className="br-link" onClick={() => { setPick(null); setData(null); setPk(""); }}>
            다른 주소 고르기
          </button>
        </div>
      )}
      {busy === "bld" && <div className="br-wait">건축물대장을 받는 중…</div>}

      {data && (titles.length > 1 || others.length > 0 || short > 0) && (
        <div className="br-dongs">
          <div className="br-h">
            건축물(동) 선택 <small>— 이 지번의 대장 {titles.length}개{data.recap ? ` · 총괄표제부: 주건축물 ${data.recap.mainBldCnt}동·부속 ${data.recap.atchBldCnt}동, 연면적 ${fmt(data.recap.totArea)}㎡` : ""}</small>
          </div>
          {short > 0 && (
            <div className="br-warn">
              총괄표제부에는 주건축물이 {short}동인데 이 지번에서는 {mainCnt}동만 찾았습니다. 나머지는 같은 대지의 다른 지번(부속지번)에 대장이 있을 수 있습니다{others.length ? " — 아래 「같은 번지의 다른 지번」에서 고르십시오" : " — 세움터에서 확인하십시오"}.
            </div>
          )}
          <div className="br-dong-list">
            {titles.map((t, i) => {
              const k = t.pk || String(i);
              return (
                <button key={k} type="button" className={pk === k ? "on" : ""} onClick={() => setPk(k)}>
                  <b>{t.dongNm || t.bldNm || `${i + 1}번`}</b>
                  <span>{t.mainPurps}{t.etcPurps ? `(${t.etcPurps})` : ""}</span>
                  <small>
                    {fmt(t.totArea)}㎡ · 지상 {t.grnd} / 지하 {t.ugrnd}
                    {/부속/.test(t.mainAtch) ? " · 부속" : ""}
                  </small>
                </button>
              );
            })}
          </div>
          {others.length > 0 && (
            <>
              <div className="br-sub">같은 번지의 다른 지번 — 누르면 그 지번으로 다시 조회</div>
              <div className="br-dong-list">
                {others.map((t, i) => (
                  <button key={t.pk || `o${i}`} type="button" className="other" onClick={() => goOther(t)}>
                    <b>{t.bldNm || t.dongNm || "건축물"}{t.dongNm && t.bldNm ? ` ${t.dongNm}` : ""}</b>
                    <span>{t.mainPurps}{t.etcPurps ? `(${t.etcPurps})` : ""}</span>
                    <small>{(t.platPlc || "").replace(/^.*?(\S+동|\S+리|\S+가)\s/, "$1 ")} · {fmt(t.totArea)}㎡{/부속/.test(t.mainAtch) ? " · 부속" : ""}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {title && conv && (
        <>
          <section className="br-card">
            <div className="br-h">
              개요 <small>{title.regstrKind || title.regstrGb}{title.crtnDay || data.crtnDay ? ` · 자료 생성일 ${dt(title.crtnDay || data.crtnDay)}` : ""}</small>
            </div>
            <dl className="br-dl">
              <dt>대지위치</dt>
              <dd>{title.newPlatPlc || title.platPlc}{title.bldNm ? ` (${title.bldNm}${title.dongNm ? ` ${title.dongNm}` : ""})` : ""}</dd>
              <dt>주용도</dt>
              <dd>{title.mainPurps}{title.etcPurps ? ` (${title.etcPurps})` : ""}</dd>
              <dt>연면적</dt>
              <dd>{fmt(title.totArea)}㎡ <small>건축면적 {fmt(title.archArea)}㎡ · 대지면적 {fmt(title.platArea)}㎡</small></dd>
              <dt>층수</dt>
              <dd>지상 {title.grnd}층 · 지하 {title.ugrnd}층{title.heit ? ` · 높이 ${fmt(title.heit)}m` : ""}</dd>
              <dt>구조</dt>
              <dd>{title.strct || "-"}</dd>
              {(title.hhld || title.ho || title.fmly) > 0 && (
                <>
                  <dt>세대·가구·호</dt>
                  <dd>{title.hhld}세대 · {title.fmly}가구 · {title.ho}호</dd>
                </>
              )}
              <dt>허가일</dt>
              <dd>{dt(title.pmsDay)}</dd>
              <dt>착공일</dt>
              <dd>{dt(title.stcnsDay)}</dd>
              <dt>사용승인일</dt>
              <dd>{dt(title.useAprDay)}</dd>
            </dl>
          </section>

          <section className="br-card">
            <div className="br-h">층별 개요 <small>대장 용도 → 소방 용도(별표2)</small></div>
            {data.floorErr && <div className="br-err">층별개요를 받지 못했습니다: {data.floorErr}</div>}
            {conv.rows.length ? (
              <table className="br-tb">
                <thead>
                  <tr>
                    <th>층</th>
                    <th>대장 용도·면적</th>
                    <th>바닥면적(㎡)</th>
                    <th>소방 용도</th>
                  </tr>
                </thead>
                <tbody>
                  {[...conv.rows].reverse().map((r) => (
                    <tr key={r.level}>
                      <td>{r.name}</td>
                      <td className="br-raw">{r.raw.length ? r.raw.map((x, i) => <div key={i}>{x}</div>) : "-"}</td>
                      <td className="br-num">{fmt(r.area)}</td>
                      <td>
                        {r.uses.map((id) => USE_SHORT[id] || id).join(" · ")}
                        {r.park > 0 && <span className="br-park">{r.uses.length ? " · " : ""}주차장 {fmt(r.park)}㎡</span>}
                        {!r.uses.length && !r.park && "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="br-none">층별개요 없음{fl.length ? "" : " — 연면적만 넣습니다."}</div>
            )}
          </section>

          <section className="br-card">
            <div className="br-h">증축·용도변경 등 인허가 이력 <small>이 지번 전체(동 구분 없음) · 건축인허가 자료 — 세움터 전산화 이전 이력은 빠질 수 있음</small></div>
            {data.pmsErr && <div className="br-err">인허가 자료를 받지 못했습니다: {data.pmsErr}</div>}
            {(pmsAll ? data.pms : pmsMain).length ? (
              <table className="br-tb">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>허가일</th>
                    <th>착공일</th>
                    <th>사용승인일</th>
                    <th>연면적(㎡)</th>
                    <th>주용도</th>
                  </tr>
                </thead>
                <tbody>
                  {(pmsAll ? data.pms : pmsMain).map((p, i) => (
                    <tr key={p.pk || i} className={/증축|용도변경|대수선/.test(p.archGb) ? "br-chg" : ""}>
                      <td>{p.archGb || "-"}</td>
                      <td>{dt(p.pmsDay)}</td>
                      <td>{dt(p.stcnsDay)}</td>
                      <td>{dt(p.useAprDay)}</td>
                      <td className="br-num">{fmt(p.totArea)}</td>
                      <td>{p.mainPurps || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              !data.pmsErr && <div className="br-none">{data.pms.length ? "신축·증축·용도변경 등 이력이 없습니다." : "이 지번의 인허가 자료가 없습니다."}</div>
            )}
            {pmsEtc.length > 0 && (
              <button type="button" className="br-link" onClick={() => setPmsAll((v) => !v)}>
                {pmsAll ? "신축·증축·대수선·용도변경 등만 보기" : `그 밖의 인허가(가설건축물·허가사항 변경 등) ${pmsEtc.length}건도 보기`}
              </button>
            )}
          </section>

          <section className="br-card br-go">
            <div className="br-h">기존 건축물 산정에 넣을 값</div>
            <ul className="br-in">
              <li>
                대상물 분류: <b>{conv.use ? (getUse(conv.use) || {}).name : "정하지 못함"}</b>
              </li>
              <li>
                건축허가일: <b>{conv.input.date ? dt(conv.input.date) : "없음"}</b> · 사용승인일: <b>{dt(conv.input.completed)}</b>
              </li>
              <li>
                연면적 <b>{fmt(conv.input.area)}㎡</b> · 지상 <b>{conv.input.gf}</b>층 · 지하 <b>{conv.input.bf}</b>층 · 층별 바닥면적{conv.input.use === "mixed" ? "·층별 용도" : ""}
                {conv.input.f.parkingInside ? ` · 내부 주차장 ${fmt(conv.input.f.parkingInside)}㎡` : ""}
                {conv.input.f.households ? ` · ${conv.input.f.households}세대` : ""}
              </li>
            </ul>
            {(conv.unsure.length > 0 || conv.notes.length > 0) && (
              <ul className="br-notes">
                {conv.unsure.map((x, i) => (
                  <li key={`u${i}`} className="chk">확인 필요 — {x}</li>
                ))}
                {conv.notes.map((x, i) => (
                  <li key={`n${i}`}>{x}</li>
                ))}
              </ul>
            )}
            <button type="button" className="br-apply" onClick={apply}>
              기존 건축물 산정에 넣기 →
            </button>
            <div className="br-foot">무창층·수용인원·특수가연물 등 대장에 없는 항목은 「기존 건축물」 화면에서 이어서 입력하십시오.</div>
          </section>
        </>
      )}
    </div>
  );
}
