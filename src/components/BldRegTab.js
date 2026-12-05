// 「건축물대장」 탭(v2.56.0) — 주소로 건축물대장(건축HUB)을 조회해 기존 건축물 산정 입력으로 넘김
//  · 서버: /api/bld (op=addr 주소검색 → op=bld 표제부·총괄표제부·층별개요·인허가 이력)
//  · 건축주·소유자 정보는 다루지 않음, 대장 출력 기능 없음
//  · (v2.58.0) 부속지번(이 대장에 묶인 필지·이 지번을 부속지번으로 둔 대장), 허가 당시 층별개요로 넣기,
//    주택건설사업계획승인(주택인허가), 다중이용업 업종 업소(행정안전부 인허가 — 버튼을 눌러 조회)
import { Fragment, useEffect, useMemo, useState } from "react";
import { EMPTY } from "./Wizard";
import { toExisting, floorsOf, fromPermit, levelName, bizLevel } from "../law/bldreg";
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
const lotTxt = (l) => `${l.platGbCd === "1" ? "산 " : ""}${parseInt(l.bun, 10) || 0}${parseInt(l.ji, 10) ? `-${parseInt(l.ji, 10)}` : ""}`;
const flName = (f) => (f.gb === "30" ? `옥탑${f.no ? ` ${f.no}` : ""}` : f.gb === "10" ? levelName(-Math.abs(f.no || 0)) : f.gb === "20" ? levelName(f.no || 0) : f.noNm || f.gbNm || "-");
const flOrder = (f) => (f.gb === "30" ? 1000 + (f.no || 0) : f.gb === "10" ? -(f.no || 0) : f.no || 0);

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
  const [basis, setBasis] = useState(saved.basis || null); // (v2.58.0) { pmsPk, dongPk } — 허가 당시 층별개요로 넣기
  const [hpDate, setHpDate] = useState(saved.hpDate || ""); // (v2.58.0) 사업계획승인일을 기준일로
  const [pmsOpen, setPmsOpen] = useState({}); // 인허가 이력 — 층별 펼침
  // (v2.58.0) 업소 조회 결과 — (v2.60.0) 묶음별 { multi, use, haz }, 옛 저장값(다중이용업 하나)은 multi로
  const [biz, setBiz] = useState(() => (saved.biz && saved.biz.list ? { multi: saved.biz } : saved.biz || {}));
  const [bizBusy, setBizBusy] = useState({});
  const [bizErr, setBizErr] = useState({});
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ q, list, pick, data, pk, basis, hpDate, biz }));
    } catch (e) {
      /* 저장 불가·용량 초과 무시 */
    }
  }, [q, list, pick, data, pk, basis, hpDate, biz]);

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
    setBasis(null);
    setHpDate("");
    setBiz({});
    setBizErr({});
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
    setBasis(null);
    setHpDate("");
    setPmsOpen({});
    setBiz({});
    setBizErr({});
    setBusy("bld");
    setErr("");
    const r = await api({ op: "bld", sigunguCd: a.sigunguCd, bjdongCd: a.bjdongCd, platGbCd: a.platGbCd, bun: a.bun, ji: a.ji });
    setBusy("");
    if (!r.ok) return setErr(r.error || "건축물대장을 받지 못했습니다.");
    if (!r.titles.length) {
      if ((r.hosts || []).length || (r.hp || []).length) setData(r); // 다른 대장의 부속지번이거나 주택인허가만 있는 경우
      return setErr(
        (r.hosts || []).length
          ? "이 지번에는 표제부가 없고, 아래 대장이 이 지번을 부속지번으로 두고 있습니다 — 눌러서 그 대장을 조회하십시오."
          : `이 지번에 건축물대장(표제부)이 없습니다. 신축 중이거나 무허가·멸실 건축물일 수 있습니다.${r.hostsPartial ? " (법정동 부속지번이 많아 일부만 찾아봤습니다)" : ""}${r.hostsErr ? ` (부속지번 확인 실패: ${r.hostsErr})` : ""}`
      );
    }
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
  const basisP = data && basis ? (data.pms || []).find((p) => p.pk === basis.pmsPk) || null : null;
  const hp = (data && data.hp) || [];
  // (v2.59.1) 대장 사용승인일 뒤의 주택 인허가는 처음 사업계획승인이 아닐 가능성(행위허가·변경 등) — 안동 롯데캐슬 사례
  const regApr = (title && title.useAprDay) || (data && data.recap && data.recap.useAprDay) || "";
  const regPms = (title && title.pmsDay) || (data && data.recap && data.recap.pmsDay) || "";
  const hpLate = hp.filter((h) => regApr && h.apprvDay && h.apprvDay > regApr && !(h.acts || []).some((a) => /사업계획/.test(a.gb))).length;
  const conv = useMemo(() => {
    if (!data || !title) return null;
    const c = basisP ? fromPermit(data, title, basisP, basis.dongPk, EMPTY) : toExisting(data, title, EMPTY);
    if (!hpDate) return c;
    return {
      ...c,
      input: { ...c.input, date: hpDate },
      notes: [`기준일을 주택건설사업계획승인일(${dt(hpDate)})로 바꿨습니다 — 공동주택은 사업계획승인 「신청일」이 기준이므로 신청일을 확인해 고치십시오.`, ...c.notes.filter((n) => !/^기준일은 대장의/.test(n))],
    };
  }, [data, title, basisP, basis, hpDate]);
  const atch = data && title ? (data.atch || []).filter((a) => !a.pk || !title.pk || a.pk === title.pk) : [];
  const goHost = (h) => choose({ road: h.newPlatPlc || h.platPlc, jibun: h.platPlc, bdNm: h.bldNm, sigunguCd: h.loc.sigunguCd, bjdongCd: h.loc.bjdongCd, platGbCd: h.loc.platGbCd || "0", bun: h.loc.bun, ji: h.loc.ji || "0000" });

  /** (v2.58.0) 업소 — 도로명주소로 행정안전부 인허가 자료 조회, (v2.60.0) 묶음(grp)별 */
  const findBiz = async (grp) => {
    const setE = (m) => setBizErr((o) => ({ ...o, [grp]: m }));
    if (!pick || !pick.rn || !pick.mn) return setE("도로명주소가 있는 주소에서만 조회할 수 있습니다 — 주소를 다시 검색해 고르십시오.");
    setBizBusy((o) => ({ ...o, [grp]: true }));
    setE("");
    const q0 = { op: "biz", grp, rn: pick.rn, mn: pick.mn, sn: pick.sn || "", sgg: pick.sgg || "", zip: pick.zip || "" };
    const r = await api(q0);
    if (!r.ok) {
      setBizBusy((o) => ({ ...o, [grp]: false }));
      return setE(r.error || "업소 자료를 받지 못했습니다.");
    }
    setBiz((o) => ({ ...o, [grp]: r }));
    // (v2.60.1) 시간 초과(일반음식점 등 큰 자료)된 업종은 하나씩 다시 — 함수 시간을 혼자 씀
    const late = r.kinds.filter((k) => k.state === "오류");
    if (late.length) {
      const again = await Promise.all(late.map((k) => api({ ...q0, only: k.slug })));
      const kinds = r.kinds.map((k) => {
        const a = again[late.findIndex((x) => x.slug === k.slug)];
        return a && a.ok && a.kinds[0] ? a.kinds[0] : k;
      });
      const list = [...r.list, ...again.filter((a) => a && a.ok).flatMap((a) => a.list)];
      setBiz((o) => ({ ...o, [grp]: { ...r, kinds, list } }));
    }
    setBizBusy((o) => ({ ...o, [grp]: false }));
  };
  const fl = data && title ? floorsOf(data, title) : [];
  // (v2.60.0) 위험물저장및처리시설 용도(용도코드 19… 또는 용도명) — 제조소등 확인 안내
  const hazUse = !!(title && [title, ...fl].some((x) => /^19/.test(String(x.mainPurpsCd || "")) || /위험물|주유소|충전소/.test(`${x.mainPurps || ""} ${x.etcPurps || ""}`)));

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

      {data && !titles.length && (data.hosts || []).length > 0 && (
        <div className="br-dongs">
          <div className="br-h">
            이 지번을 부속지번으로 둔 대장 <small>— 누르면 그 대표 지번으로 다시 조회</small>
          </div>
          <div className="br-dong-list">
            {data.hosts.map((h, i) => (
              <button key={`${h.pk}${i}`} type="button" className="other" onClick={() => goHost(h)}>
                <b>{h.bldNm || "건축물"}</b>
                <span>{h.newPlatPlc || h.platPlc}</span>
                <small>대표 지번 {lotTxt(h.loc)}{h.regstrKind ? ` · ${h.regstrKind}` : ""}</small>
              </button>
            ))}
          </div>
        </div>
      )}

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
              {atch.length > 0 && (
                <>
                  <dt>부속지번</dt>
                  <dd>
                    {atch.map((a) => `${a.loc.bjdongCd !== (data.loc || {}).bjdongCd ? "(다른 법정동) " : ""}${lotTxt(a.loc)}${a.etc ? ` ${a.etc}` : ""}`).join(", ")}
                    <small> — 이 대장에 함께 묶인 필지</small>
                  </dd>
                </>
              )}
            </dl>
            {hazUse && (
              <div className="br-warn">
                위험물저장및처리시설(주유소·충전소·위험물 저장소 등) 용도가 있습니다 — 위험물안전관리법 제조소등 설치허가·완공검사 대상인지 확인하십시오. 아래 「위험물·가스 관련 업소」 조회를 참고하십시오.
              </div>
            )}
          </section>

          <section className="br-card">
            <div className="br-h">
              층별 개요{" "}
              <small>
                {basisP ? `${basisP.archGb} 허가(${dt(basisP.pmsDay)}) 당시 — 건축인허가 층별개요` : "현재 대장"} · 대장 용도 → 소방 용도(별표2)
              </small>
            </div>
            {basisP && (
              <div className="br-warn">
                허가 당시 층별개요로 산정합니다.{" "}
                <button type="button" className="br-link" onClick={() => setBasis(null)}>
                  현재 대장으로 되돌리기
                </button>
              </div>
            )}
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
                    <th>허가 당시 층별</th>
                  </tr>
                </thead>
                <tbody>
                  {(pmsAll ? data.pms : pmsMain).map((p, i) => {
                    const k = p.pk || String(i);
                    const nf = (p.floors || []).length;
                    const open = !!pmsOpen[k];
                    // 신축 허가만 산정 기준으로 — 증축·용도변경·대수선 허가의 층별개요는 바뀐 부분만 담김(2026.12.5. 실제 자료)
                    const whole = /신축/.test(p.archGb) || (!p.archGb && (p.floors || []).length > 0 && p.floors.every((f) => /신축/.test(f.archGb)));
                    const on = basis && basis.pmsPk === p.pk;
                    // 허가 안의 동 — 층별개요를 동(mgmDongOulnPk)으로 묶음
                    const groups = [];
                    for (const f of p.floors || []) {
                      let g = groups.find((x) => x.dongPk === f.dongPk);
                      if (!g) {
                        const d = (p.dongs || []).find((x) => x.dongPk === f.dongPk);
                        g = { dongPk: f.dongPk, d, rows: [] };
                        groups.push(g);
                      }
                      g.rows.push(f);
                    }
                    return (
                      <Fragment key={k}>
                        <tr className={`${/증축|용도변경|대수선/.test(p.archGb) ? "br-chg" : ""}${on ? " br-on" : ""}${open ? " br-open" : ""}`}>
                          <td>{p.archGb || "-"}</td>
                          <td>{dt(p.pmsDay)}</td>
                          <td>{dt(p.stcnsDay)}</td>
                          <td>{dt(p.useAprDay)}</td>
                          <td className="br-num">{fmt(p.totArea)}</td>
                          <td>{p.mainPurps || "-"}</td>
                          <td>
                            {nf ? (
                              <button type="button" className="br-link" onClick={() => setPmsOpen((o) => ({ ...o, [k]: !o[k] }))}>
                                {open ? "▾ 접기" : `▸ ${nf}개 층`}
                              </button>
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="br-pf">
                            <td colSpan={7}>
                              {groups.map((g, gi) => (
                                <div key={g.dongPk || gi} className="br-pf-g">
                                  <div className="br-pf-h">
                                    <b>{g.d ? g.d.dongNm || g.d.bldNm || `${gi + 1}동` : groups.length > 1 ? `${gi + 1}동` : "층별"}</b>
                                    {g.d && (
                                      <small>
                                        {" "}
                                        {g.d.purps}
                                        {g.d.totArea ? ` · ${fmt(g.d.totArea)}㎡` : ""}
                                        {/부속/.test(g.d.mainAtch) ? " · 부속" : ""}
                                      </small>
                                    )}
                                    {whole ? (
                                      <button type="button" className="br-use" onClick={() => setBasis({ pmsPk: p.pk, dongPk: groups.length > 1 ? g.dongPk : "" })} disabled={!title}>
                                        {basis && basis.pmsPk === p.pk && (basis.dongPk || "") === (groups.length > 1 ? g.dongPk : "") ? "산정 기준으로 쓰는 중" : "이 허가 기준으로 산정"}
                                      </button>
                                    ) : (
                                      <small className="br-pf-note">이 허가에서 바뀐 부분만(면적 0은 바뀌지 않은 층) — 참고용</small>
                                    )}
                                  </div>
                                  <table className="br-tb br-tb-s">
                                    <tbody>
                                      {[...g.rows].sort((a, b) => flOrder(b) - flOrder(a)).map((f, fi) => (
                                        <tr key={fi}>
                                          <td>{flName(f)}</td>
                                          <td>
                                            {f.purps || "-"}
                                            {f.etcPurps ? ` (${f.etcPurps})` : ""}
                                          </td>
                                          <td className="br-num">{fmt(f.area)}</td>
                                          <td className="br-dim">{f.archGb}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ))}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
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
            {data.apFloorErr && <div className="br-err">허가 당시 층별개요를 받지 못했습니다: {data.apFloorErr}</div>}
          </section>

          <section className="br-card">
            <div className="br-h">
              주택 인허가 이력 <small>주택인허가 자료(사업계획승인·행위허가 등) — 이 지번</small>
            </div>
            {data.hpErr === "미신청" ? (
              <div className="br-none">주택인허가 자료를 쓰려면 공공데이터포털에서 「국토교통부_건축HUB_주택인허가정보 서비스」 활용신청이 필요합니다(관리자).</div>
            ) : data.hpErr ? (
              <div className="br-err">주택인허가 자료를 받지 못했습니다: {data.hpErr}</div>
            ) : hp.length ? (
              <>
                {hpLate > 0 && (
                  <div className="br-warn">
                    대장 사용승인일({dt(regApr)}) 뒤의 주택 인허가 {hpLate}건은 처음 사업계획승인이 아니라 행위허가·변경 등일 가능성이 큽니다 — 「승인일로」를 쓰지 않습니다. 이 단지의 처음 기준일은 대장 허가일({dt(regPms)})을 확인하십시오.
                  </div>
                )}
                <table className="br-tb">
                  <thead>
                    <tr>
                      <th>구분</th>
                      <th>승인일</th>
                      <th>착공일</th>
                      <th>사용검사일</th>
                      <th>내용</th>
                      <th>연면적(㎡)</th>
                      <th>기준일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hp.map((h, i) => {
                      const gb = [...new Set((h.acts || []).map((a) => a.gb).filter(Boolean))].join(", ");
                      const late = !!(regApr && h.apprvDay && h.apprvDay > regApr);
                      const orig = /사업계획/.test(gb) || (!gb && !late);
                      const what = (h.acts || [])
                        .map((a) => (a.bef || a.aft ? `${a.bef || "-"}${a.befArea ? ` ${fmt(a.befArea)}㎡` : ""} → ${a.aft || "-"}${a.aftArea ? ` ${fmt(a.aftArea)}㎡` : ""}` : a.name || a.purps))
                        .filter(Boolean);
                      const cnt = [h.dongCnt ? `${h.dongCnt}동` : "", h.hhld ? `${h.hhld}세대` : ""].filter(Boolean).join(" · ");
                      return (
                        <tr key={h.pk || i} className={`${hpDate && hpDate === h.apprvDay ? "br-on" : ""}${late && !/사업계획/.test(gb) ? " br-dimrow" : ""}`}>
                          <td>{gb || (late ? "사용승인 뒤(확인 필요)" : "-")}</td>
                          <td>{dt(h.apprvDay)}</td>
                          <td>{dt(h.stcnsDay)}</td>
                          <td>{dt(h.useInsptDay)}</td>
                          <td>{[...what, cnt].filter(Boolean).join(" / ") || "-"}</td>
                          <td className="br-num">{h.totArea ? fmt(h.totArea) : "-"}</td>
                          <td>
                            {h.apprvDay && orig ? (
                              <button type="button" className="br-link" onClick={() => setHpDate(hpDate === h.apprvDay ? "" : h.apprvDay)}>
                                {hpDate === h.apprvDay ? "되돌리기" : "승인일로"}
                              </button>
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            ) : (
              <div className="br-none">이 지번의 주택 인허가 자료가 없습니다(건축허가 대상이거나 전산화 이전 승인).</div>
            )}
          </section>

          {BIZ_GROUPS.map((g) => (
            <BizCard key={g.grp} g={g} r={biz[g.grp]} busy={!!bizBusy[g.grp]} err={bizErr[g.grp] || ""} onFind={() => findBiz(g.grp)} />
          ))}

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

// ---------- (v2.60.0) 업소 조회 카드 — 다중이용업 · 용도 판정 참고 · 위험물·가스 ----------
const BIZ_GROUPS = [
  {
    grp: "multi",
    title: "다중이용업 업소",
    sub: "행정안전부 지방행정 인허가(매일 갱신) — 이 도로명주소의 영업 중 업소, 업종 20종",
    n: 20,
    none: "다중이용업 업종 업소",
    foot: "다중이용업 해당 여부는 업종·영업장 면적·층·출입구 구조로 판단합니다(다중이용업소법 시행령 제2조·시행규칙 제2조). 도로명주소가 없는 옛 업소, 학원·고시원·권총사격장·공유주방·전화방·화상대화방·수면방·방탈출카페·만화카페는 이 자료에 없어 현장 확인이 필요합니다.",
  },
  {
    grp: "use",
    title: "용도 판정 참고 업소",
    sub: "의료·숙박·공연·체육 13종 — 같은 건축물 안 업종·면적(근린생활시설 면적 합계 등)",
    n: 13,
    none: "의료·숙박·공연·체육 업소",
    foot: "근린생활시설과 의료·숙박·문화및집회·운동시설의 구분은 같은 건축물 안 같은 용도 바닥면적 합계로 판단합니다(건축법 시행령 별표1). 아래 업종별 합계는 인허가 자료의 면적이며, 공용면적 포함 여부는 건축물대장으로 확인하십시오.",
  },
  {
    grp: "haz",
    title: "위험물·가스 관련 업소",
    sub: "석유판매업·석유대체연료·고압가스·특정고압가스 4종",
    n: 4,
    none: "위험물·가스 관련 업소",
    foot: "업종 인허가 자료입니다 — 위험물안전관리법 제조소등 설치허가·완공검사(지정수량 배수, 탱크 용량)는 들어 있지 않으므로 위험물 담당 자료로 확인하십시오. LPG 충전·판매소는 이 자료에 없습니다.",
  },
];

function BizCard({ g, r, busy, err, onFind }) {
  const lv = (b) => (g.grp === "multi" ? bizLevel(b) : g.grp === "haz" ? { lv: 1, why: "" } : { lv: 0, why: "" });
  const rows = r ? r.list.map((b, i) => ({ b, i, j: lv(b) })).sort((x, y) => y.j.lv - x.j.lv || x.i - y.i) : [];
  // 용도 판정 참고 — 업종별 면적 합계(업소마다 가장 큰 면적 값)
  const sums = [];
  if (r && g.grp === "use") {
    const m = new Map();
    for (const b of r.list) {
      const a = Math.max(0, ...(b.areas || []).map(([, v]) => v || 0));
      const o = m.get(b.kind) || { kind: b.kind, n: 0, area: 0 };
      o.n += 1;
      o.area += a;
      m.set(b.kind, o);
    }
    sums.push(...m.values());
  }
  const n2 = r && g.grp === "multi" ? r.list.filter((b) => bizLevel(b).lv === 2).length : 0;
  const n1 = r && g.grp === "multi" ? r.list.filter((b) => bizLevel(b).lv === 1).length : 0;
  return (
    <section className="br-card">
      <div className="br-h">
        {g.title} <small>{g.sub}</small>
      </div>
      {!r && (
        <button type="button" className="br-use" onClick={onFind} disabled={busy}>
          {busy ? `업종 ${g.n}종 조회 중…` : "영업 신고·허가 업소 조회"}
        </button>
      )}
      {err && <div className="br-err">{err}</div>}
      {r && (
        <>
          {g.grp === "multi" && r.list.length > 0 && (
            <div className={`br-biz-sum${n2 ? " on" : ""}`}>
              {n2 ? <b>다중이용업소 해당 {n2}곳</b> : <b>다중이용업소로 확정된 곳 없음</b>}
              {n1 ? ` · 확인 필요 ${n1}곳` : ""} · 전체 {r.list.length}곳
            </div>
          )}
          {g.grp === "haz" && r.list.length > 0 && (
            <div className="br-biz-sum haz">
              <b>위험물·가스 관련 업소 {r.list.length}곳</b> — 제조소등 허가·가스 시설 여부를 확인하십시오.
            </div>
          )}
          {sums.length > 0 && (
            <div className="br-biz-sum">
              <b>업종별 면적 합계</b> — {sums.map((x) => `${x.kind} ${x.n}곳${x.area ? ` ${fmt(x.area)}㎡` : ""}`).join(" · ")}
            </div>
          )}
          {r.list.length ? (
            <table className="br-tb br-biz">
              <thead>
                <tr>
                  <th>업종</th>
                  <th>사업장명</th>
                  <th>면적(㎡)</th>
                  <th>인허가일</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ b, i, j }) => (
                  <tr key={i} className={g.grp === "multi" ? (j.lv === 2 ? "br-biz-on" : j.lv === 1 ? "br-biz-chk" : "") : g.grp === "haz" ? "br-biz-chk" : ""}>
                    <td>
                      {g.grp === "multi" && j.lv === 2 && <span className="br-badge on">다중이용업소</span>}
                      {g.grp === "multi" && j.lv === 1 && <span className="br-badge chk">확인 필요</span>}
                      {g.grp === "haz" && <span className="br-badge chk">위험물·가스</span>}
                      {b.kind}
                      {b.type && b.type !== b.kind ? <div className="br-dim">{b.type}</div> : null}
                    </td>
                    <td>
                      {b.name}
                      <div className="br-dim">{(b.road || "").replace(/^.*?\d+(-\d+)?,?\s*/, "") || ""}</div>
                    </td>
                    <td className="br-num">
                      {b.areas.length
                        ? b.areas.map(([l, v]) => (
                            <div key={l}>
                              {fmt(v)} <small>{l}</small>
                            </div>
                          ))
                        : "-"}
                    </td>
                    <td>{dt(b.permit)}</td>
                    <td className="br-dim">
                      {j.why && <div className="br-why">{j.why}</div>}
                      {[
                        ...(b.extras || []).map(([l, v]) => `${l} ${v}`),
                        b.floors,
                        b.bldgUse && `건물용도 ${b.bldgUse}`,
                        b.multi && `인허가 자료 다중이용업소 ${/^(Y|1)$/i.test(b.multi) ? "해당" : /^(N|0)$/i.test(b.multi) ? "아님" : b.multi}`,
                        b.status,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="br-none">
              이 도로명주소(「{r.like}」)로 영업 중인 {g.none}를 찾지 못했습니다.
            </div>
          )}
          <details className="br-kinds">
            <summary>
              업종별 결과 — 찾음 {r.kinds.filter((k) => k.state === "ok" && k.n).length}종
              {r.kinds.some((k) => k.state === "미신청") ? ` · 활용신청 필요 ${r.kinds.filter((k) => k.state === "미신청").length}종` : ""}
              {r.kinds.some((k) => k.state === "오류") ? ` · 오류 ${r.kinds.filter((k) => k.state === "오류").length}종` : ""}
            </summary>
            <ul>
              {r.kinds.map((k) => (
                <li key={k.slug} className={k.state !== "ok" ? "off" : ""}>
                  <b>{k.name}</b> {k.state === "ok" ? `${k.n}곳${k.partial ? "(우편번호로만 찾음 — 일부일 수 있음)" : ""}` : k.state === "미신청" ? "— 활용신청 필요" : /aborted|시간/.test(k.msg || "") ? "— 응답이 늦어 받지 못함(다시 조회)" : `— 오류: ${k.msg}`}
                  <small> {k.law}</small>
                </li>
              ))}
            </ul>
          </details>
          <div className="br-foot">
            {g.foot}{" "}
            <button type="button" className="br-link" onClick={onFind} disabled={busy}>
              {busy ? "조회 중…" : "다시 조회"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
