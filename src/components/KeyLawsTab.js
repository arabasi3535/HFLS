// 주요법령(관리자 전용, v2.54.0) — 자주 찾는 조문·별표를 누르면 오늘 시행 중인 판을 법제처에서 받아 보여 줌
import React, { useState } from "react";
import { KEY_LAWS } from "../law/keyLaws";

const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const dash = (s) => (/^\d{8}$/.test(String(s)) ? `${String(s).slice(0, 4)}. ${+String(s).slice(4, 6)}. ${+String(s).slice(6)}.` : String(s || ""));
const lab = (k) => (String(k).includes("-") ? String(k).replace("-", "의") : k);
const noText = (v) => `${v.seq ? v.org || "" : ""}${v.kind} 제${String(v.no).replace(/^제|호$/g, "")}호`;

async function api(params) {
  const p = new URLSearchParams({ ...params, date: today(), format: "json" });
  const r = await fetch(`/api/lawat?${p.toString()}`);
  let j = null;
  try {
    j = await r.json();
  } catch (e) {
    throw new Error(r.status === 404 ? "서버 기능을 찾지 못했습니다(배포 확인 필요)." : `응답 오류(${r.status})`);
  }
  if (!r.ok || !j.ok) throw new Error(j.error || `응답 오류(${r.status})`);
  return j;
}

export default function KeyLawsTab() {
  const [cur, setCur] = useState(null); // { item, base }
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = async (item, extra) => {
    setBusy(true);
    setErr("");
    try {
      const base = extra ? cur.base : item.p;
      const j = await api({ ...base, ...(extra || {}) });
      if (!extra) setCur({ item, base });
      setRes(j);
    } catch (e) {
      if (!extra) setCur({ item, base: item.p });
      setRes(null);
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const back = () => cur && load(cur.item);

  const ver = res && res.ver;
  const view = res && (res.art ? { title: res.art.label, text: res.art.text } : res.byl ? { title: `별표 ${lab(res.byl.k)} ${res.byl.title}`, text: res.byl.text, links: res.byl.links } : null);
  const isSub = cur && view && !(cur.base.jo || cur.base.byl);

  return (
    <div className="kl">
      <div className="kl-top">
        <p className="kl-note">누를 때마다 오늘({today()}) 시행 중인 판을 법제처에서 받아 옵니다. 최종 판단은 법제처 원문으로 확인하십시오.</p>
        <button
          type="button"
          className="w-reset"
          disabled={!cur && !res && !err}
          onClick={() => {
            setCur(null);
            setRes(null);
            setErr("");
          }}
        >
          초기화
        </button>
      </div>
      <div className="kl-body">
        <nav className="kl-list">
          {KEY_LAWS.map((g) => (
            <section key={g.law}>
              <h4>{g.law}</h4>
              <ul>
                {g.items.map((it) => (
                  <li key={it.t}>
                    <button type="button" className={cur && cur.item === it ? "on" : ""} disabled={busy} onClick={() => load(it)}>
                      {it.t}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="kl-view">
          {!cur && <div className="lh-empty">왼쪽에서 조문·별표를 고르십시오.</div>}
          {busy && <div className="lh-empty">불러오는 중…</div>}
          {!busy && err && <div className="kl-err">{err}</div>}
          {!busy && ver && (
            <div className="lh-ver">
              <div className="lh-ver-h">
                <b>{ver.name}</b>
              </div>
              <div className="lh-ver-m">
                {noText(ver)} · {dash(ver.pub)} {ver.seq ? "발령" : "공포"} · <b>{dash(ver.eff)} 시행</b>
                {ver.why ? ` · ${ver.why}` : ""}
              </div>
              {res.link && (
                <a href={res.link} target="_blank" rel="noreferrer" className="lh-link">
                  법제처 원문 열기 ↗
                </a>
              )}
            </div>
          )}
          {!busy && view && (
            <>
              <div className="lh-view-h">
                <b>{view.title}</b>
                {isSub && (
                  <button type="button" className="btn small" onClick={back}>
                    ← 목차
                  </button>
                )}
              </div>
              {view.text ? <pre className="lh-pre">{view.text}</pre> : <div className="lh-empty">별표 텍스트가 법제처 API에 없습니다 — 아래 파일로 확인하십시오.</div>}
              {view.links && Object.keys(view.links).length > 0 && (
                <div className="lh-files">
                  {Object.entries(view.links).map(([k, u]) => (
                    <a key={k} href={u} target="_blank" rel="noreferrer" className="btn small">
                      {k.toUpperCase()} 원본 ↗
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
          {!busy && res && res.toc && (
            <div className="kl-toc">
              <h5>목차 — 눌러서 보기</h5>
              <ul>
                {res.toc.byls.map((b) => (
                  <li key={"b" + b.k}>
                    <button type="button" onClick={() => load(cur.item, { byl: b.k })}>
                      별표 {lab(b.k)} {b.title}
                    </button>
                  </li>
                ))}
                {res.toc.arts.map((a, i) =>
                  a.head ? (
                    <li key={"h" + i} className="lh-head">
                      {a.label}
                    </li>
                  ) : (
                    <li key={"a" + a.k + i}>
                      <button type="button" onClick={() => load(cur.item, { jo: a.k })}>
                        {a.label}
                      </button>
                    </li>
                  )
                )}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
