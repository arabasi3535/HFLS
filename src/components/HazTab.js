// (v2.62.0) 기타 자료 › 위험물시설 기준 — 위험물안전관리법 시행규칙 별표 4~16(제조소등의 위치·구조 및 설비의 기준)
//  · 자료: public/docs/haz/haz.json(국가법령정보센터 별표 PDF를 미리 변환, 표·그림은 원문 이미지 public/docs/haz/*.webp)
//  · 「별표 4 Ⅲ제1호의 기준을 준용」 같은 다른 별표 참조를 누르면 그 원문을 바로 아래 말머리 상자로 펼침(v2.62.1 — 같은 별표 안 가목·제1호 등은 링크 안 함)
//  · 실시간으로 별표를 받으면 느려서 현재 기준 법령으로 고정 — 법령이 바뀌면 PDF를 다시 변환해 haz.json 교체
import { createContext, useContext, useEffect, useMemo, useState } from "react";

export const HAZ_ASOF = "2026. 12. 3.";
const SRC = "/docs/haz/haz.json";
const KEY = "hfls_haz_no"; // (v2.38.24) 이번에 연 동안만(sessionStorage) 기억 — 앱을 새로 열면 빈 칸

export const HAZ_GROUPS = [
  ["제조소", [[4, "제조소"]]],
  [
    "저장소",
    [
      [5, "옥내저장소"],
      [6, "옥외탱크저장소"],
      [7, "옥내탱크저장소"],
      [8, "지하탱크저장소"],
      [9, "간이탱크저장소"],
      [10, "이동탱크저장소"],
      [11, "옥외저장소"],
      [12, "암반탱크저장소"],
    ],
  ],
  [
    "취급소",
    [
      [13, "주유취급소"],
      [14, "판매취급소"],
      [15, "이송취급소"],
      [16, "일반취급소"],
    ],
  ],
];
const NAME = Object.fromEntries(HAZ_GROUPS.flatMap(([, l]) => l));
const ROMAN = /^(Ⅹ의[2-4]|Ⅹ[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ])$/;

let cache = null;
function loadHaz() {
  if (!cache)
    cache = fetch(SRC)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .catch((e) => {
        cache = null;
        throw e;
      });
  return cache;
}

/** 번호 → 「별표 4 Ⅷ 제1호 가목 1)」 */
export function pathLabel(id) {
  const p = String(id).split("-");
  const no = p[0].slice(1);
  const out = [`별표 ${no}`];
  p.slice(1).forEach((x, i) => {
    if (ROMAN.test(x)) out.push(x);
    else if (/^부표/.test(x)) out.push(`[${x.replace("부표", "부표 ").trim()}]`);
    else if (x === "비고") out.push("비고");
    else if (/^\d+$/.test(x)) out.push(`제${x}호`);
    else if (/^[가-힣]$/.test(x)) out.push(`${x}목`);
    else out.push(x);
  });
  return out.join(" ");
}

function buildIndex(list) {
  const idx = {};
  const parent = {};
  const walk = (n, par) => {
    (n.c || []).forEach((c) => {
      if (c.k === "img" || !c.id) return;
      idx[c.id] = c;
      parent[c.id] = par;
      walk(c, c.id);
    });
  };
  list.forEach((b) => {
    idx[`b${b.no}`] = b;
    walk(b, `b${b.no}`);
  });
  return { idx, parent };
}

// 원문의 「․」(U+2024)·「ᆞ」(아래아)는 가운뎃점으로 보여 줌
const dot = (s) => String(s).replace(/[․ᆞ]/g, "·");
const plain = (v) => dot(Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x.x)).join("") : v || "");

const Ctx = createContext({ idx: {}, goto: () => {} });
const noOf = (id) => String(id).split("-")[0].slice(1);
// 「별표 ○」「같은 표」「동표」라고 적힌 다른 별표 참조만 링크(같은 별표 안 가목·제1호 등은 글자 그대로)
const isCross = (x, cur) => x && x.r && noOf(x.r[0]) !== String(cur) && /별표|같은\s*표|동표/.test(x.x);

/** 본문 글 — 다른 별표를 가리키는 참조만 링크(누르면 아래에 펼침) */
function Txt({ v, cur, f, open, onToggle }) {
  if (!v) return null;
  const parts = Array.isArray(v) ? v : [v];
  const out = [];
  parts.forEach((x, i) => {
    if (typeof x === "string") {
      dot(x)
        .split("\n")
        .forEach((s, j) => {
          if (j) out.push(<br key={`${i}-br${j}`} />);
          out.push(s);
        });
    } else if (isCross(x, cur)) {
      const k = `${f}${i}`;
      const on = open.includes(k);
      out.push(
        <button
          key={i}
          type="button"
          className={`hz-ref${x.j ? " j" : ""}${on ? " on" : ""}`}
          aria-expanded={on}
          title={on ? "접기" : `${pathLabel(x.r[0])}${x.r.length > 1 ? ` 외 ${x.r.length - 1}곳` : ""} 펼치기`}
          onClick={() => onToggle(k)}
        >
          {dot(x.x)}
          <span className="hz-ref-i">{on ? "▴" : "▾"}</span>
        </button>,
      );
    } else if (x.miss) {
      out.push(
        <span key={i} className="hz-miss" title={`별표 ${x.miss}은(는) 이 자료에 없습니다 — 국가법령정보센터에서 확인하십시오.`}>
          {dot(x.x)}
        </span>,
      );
    } else out.push(dot(x.x));
  });
  return out;
}

const segOf = (v, i) => (Array.isArray(v) ? v[i] : null);

/** 준용 원문 말머리 상자 — 본문을 밀어내고 바로 아래에 */
function Callout({ x, onClose }) {
  const { idx, goto } = useContext(Ctx);
  return (
    <div className="hz-co">
      <div className="hz-co-h">
        <span>
          {x.r.length === 1 ? pathLabel(x.r[0]) : `${pathLabel(x.r[0])} 외 ${x.r.length - 1}곳`}
          <em> · {NAME[noOf(x.r[0])] || ""}</em>
        </span>
        <span className="hz-co-acts">
          <button type="button" onClick={() => goto(x.r[0])}>
            본문에서 보기
          </button>
          <button type="button" onClick={onClose} aria-label="접기">
            접기 ✕
          </button>
        </span>
      </div>
      {x.r.map((id) => (idx[id] ? <Node key={id} n={idx[id]} depth={0} inBox /> : null))}
    </div>
  );
}

function Node({ n, depth, hi, inBox }) {
  const [open, setOpen] = useState([]);
  if (n.k === "img")
    return (
      <a className="hz-img" href={`/docs/haz/${n.src}`} target="_blank" rel="noreferrer" title="원문 표·그림(새 창에서 크게 보기)">
        <img src={`/docs/haz/${n.src}`} alt={n.alt || "원문 표"} width={n.w} height={n.h} loading="lazy" />
      </a>
    );
  const cur = noOf(n.id);
  const toggle = (k) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const parts = String(n.id).split("-");
  const sec = parts.length === 2 && (ROMAN.test(parts[1]) || /^부표/.test(parts[1])); // Ⅰ·Ⅱ… 부표
  const head = sec ? n.h || n.t : n.h;
  const body = sec ? (n.h ? n.t : null) : n.t;
  const hf = sec && !n.h ? "t" : "h";
  const tp = { cur, open, onToggle: toggle };
  const boxes = open.map((k) => ({ k, x: segOf(k[0] === "h" ? n.h : n.t, Number(k.slice(1))) })).filter((b) => b.x && b.x.r);
  return (
    <div id={inBox ? undefined : `hz-${n.id}`} className={`hz-n d${Math.min(depth, 5)}${hi === n.id ? " hi" : ""}${sec ? " sec" : ""}${n.m === "비고" ? " hz-note" : ""}`}>
      <div className="hz-l">
        {n.m && <span className="hz-m">{n.m}</span>}
        {head && (
          <b className="hz-h">
            <Txt v={head} f={hf} {...tp} />
          </b>
        )}
        {body && !head && (
          <span className="hz-t">
            <Txt v={body} f="t" {...tp} />
          </span>
        )}
      </div>
      {body && head && (
        <p className="hz-p">
          <Txt v={body} f="t" {...tp} />
        </p>
      )}
      {boxes.map((b) => (
        <Callout key={b.k} x={b.x} onClose={() => toggle(b.k)} />
      ))}
      {(n.c || []).map((c, i) => (
        <Node key={c.id || `i${i}`} n={c} depth={depth + 1} hi={hi} inBox={inBox} />
      ))}
    </div>
  );
}

/** 다른 별표 인용 목록의 한 줄(눌러서 펼침) */
function XItem({ x, label }) {
  const { goto } = useContext(Ctx);
  const [on, setOn] = useState(false);
  return (
    <li>
      <button type="button" className="hz-x-from" onClick={() => goto(x.from)}>
        {label}
      </button>
      →{" "}
      <button type="button" className={`hz-ref${x.ref.j ? " j" : ""}${on ? " on" : ""}`} aria-expanded={on} onClick={() => setOn((v) => !v)}>
        {dot(x.ref.x)}
        <span className="hz-ref-i">{on ? "▴" : "▾"}</span>
      </button>
      {on && <Callout x={x.ref} onClose={() => setOn(false)} />}
    </li>
  );
}

/** 이 별표에서 다른 별표를 준용·인용하는 곳 */
function crossRefs(b) {
  const out = [];
  const walk = (n) => {
    (n.c || []).forEach((c) => {
      if (c.k === "img") return;
      [c.h, c.t].forEach((v) => {
        if (!Array.isArray(v)) return;
        v.forEach((x) => {
          if (isCross(x, b.no)) out.push({ from: c.id, ref: x });
        });
      });
      walk(c);
    });
  };
  walk(b);
  return out;
}

export default function HazTab() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  // (v2.38.24) 처음엔 위험물시설을 고르지 않은 빈 칸(0)으로 시작 — 예전에 localStorage에 남긴 선택은 지움
  const [no, setNo] = useState(() => {
    try {
      localStorage.removeItem(KEY);
      const v = Number(sessionStorage.getItem(KEY));
      return v >= 4 && v <= 16 ? v : 0;
    } catch (e) {
      return 0;
    }
  });
  const [hi, setHi] = useState("");
  const [q, setQ] = useState("");
  const [xOpen, setXOpen] = useState(false);

  useEffect(() => {
    loadHaz().then(setData, () => setErr("위험물시설 기준 자료를 불러오지 못했습니다. 인터넷 연결을 확인해 주십시오."));
  }, []);
  useEffect(() => {
    try {
      if (no) sessionStorage.setItem(KEY, String(no));
      else sessionStorage.removeItem(KEY);
    } catch (e) {
      /* 저장 불가 */
    }
  }, [no]);

  const { idx } = useMemo(() => (data ? buildIndex(data) : { idx: {}, parent: {} }), [data]);
  const b = data ? data.find((x) => x.no === no) : null;
  const xr = useMemo(() => (b ? crossRefs(b) : []), [b]);

  // 검색 — 모든 별표에서
  const hits = useMemo(() => {
    const w = q.trim();
    if (!data || w.length < 2) return [];
    const out = [];
    Object.entries(idx).forEach(([id, n]) => {
      if (!id.includes("-")) return;
      const t = `${plain(n.h)} ${plain(n.t)}`;
      const k = t.indexOf(w);
      if (k >= 0)
        out.push({
          id,
          s: t.slice(Math.max(0, k - 24), k + w.length + 40),
          k: Math.max(0, Math.min(24, k)),
        });
    });
    return out.slice(0, 40);
  }, [q, idx, data]);

  const goto = (id) => {
    const n2 = Number(id.split("-")[0].slice(1));
    setNo(n2);
    setHi(id);
    setTimeout(() => {
      const el = document.getElementById(`hz-${id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    setTimeout(() => setHi(""), 2600);
  };
  const romans = b ? b.c.filter((c) => c.k !== "img") : [];

  return (
    <Ctx.Provider value={{ idx, goto }}>
      <div className="hz">
        <div className="card hz-head">
          <div className="hz-title">
            위험물시설 기준 법령
            <span className="hz-asof" title="별표를 실시간으로 받아오면 시간이 오래 걸려, 현재 법령을 미리 담아 두었습니다.">
              현재 기준 법령 · {HAZ_ASOF}
            </span>
          </div>
          <p className="hz-sub">
            위험물시설 기준은 다른 별표를 준용하는 곳이 많아 찾아보기 어렵습니다. 준용되는 기준을 한 화면에서 바로 확인할 수 있게 만들었습니다 — <span className="hz-ref j demo">별표 4 Ⅲ제1호</span>
            처럼 표시된 문구를 누르면 그 아래에 원문이 펼쳐집니다.
          </p>
          <section className="w-step hz-step">
            <div className="w-step-h">
              <span className="w-no">1</span>위험물시설
            </div>
            <select
              className="w-big"
              value={no || ""}
              onChange={(e) => {
                setNo(Number(e.target.value) || 0);
                setHi("");
              }}
              aria-label="위험물시설 선택"
            >
              {!no && (
                <option value="" disabled>
                  위험물시설 선택
                </option>
              )}
              {HAZ_GROUPS.map(([g, list]) => (
                <optgroup key={g} label={g}>
                  {list.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l} (별표 {k})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </section>
          <div className="hz-search">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="별표 4~16 전체에서 찾기 (예: 방유제, 보유공지, 피뢰침)" aria-label="위험물시설 기준 검색" />
            {q && (
              <button type="button" className="hz-pan-btn" onClick={() => setQ("")}>
                지우기
              </button>
            )}
          </div>
          {q.trim().length >= 2 && (
            <div className="hz-hits">
              {hits.length === 0 && <div className="muted small">찾는 말이 없습니다.</div>}
              {hits.map((h) => (
                <button key={h.id} type="button" className="hz-hit" onClick={() => goto(h.id)}>
                  <b>
                    {pathLabel(h.id)} <em>{NAME[h.id.split("-")[0].slice(1)]}</em>
                  </b>
                  <span>
                    {h.s.slice(0, h.k)}
                    <mark>{h.s.slice(h.k, h.k + q.trim().length)}</mark>
                    {h.s.slice(h.k + q.trim().length)}
                  </span>
                </button>
              ))}
              {hits.length >= 40 && <div className="muted small">40곳까지 보여 줍니다 — 더 자세히 적어 주십시오.</div>}
            </div>
          )}
        </div>

        {err && <div className="card w-err">{err}</div>}
        {!data && !err && <div className="card muted">불러오는 중…</div>}

        {data && !b && (
          <div className="dcx-wait" role="status">
            <b>위험물시설</b> 선택 시 기준 표시 (위 검색으로 바로 찾아도 됩니다)
          </div>
        )}

        {b && (
          <div className="hz-body">
            <nav className="hz-toc no-print" aria-label="목차">
              <div className="hz-toc-t">별표 {b.no} 목차</div>
              {romans.map((c) => (
                <button key={c.id} type="button" onClick={() => goto(c.id)}>
                  <span>{c.m}</span> {plain(c.h) || plain(c.t).slice(0, 26)}
                </button>
              ))}
            </nav>
            <article className="card hz-doc" key={b.no}>
              <div className="hz-doc-h">
                <div>
                  <span className="hz-no">[별표 {b.no}]</span> {dot(b.title)}
                </div>
                <small>
                  위험물안전관리법 시행규칙 · 개정 {b.rev} ·{" "}
                  <a href="https://www.law.go.kr/법령/위험물안전관리법시행규칙" target="_blank" rel="noreferrer">
                    국가법령정보센터
                  </a>
                </small>
              </div>
              {xr.length > 0 && (
                <div className="hz-x">
                  <button type="button" className="hz-x-btn" onClick={() => setXOpen((v) => !v)} aria-expanded={xOpen}>
                    다른 별표를 준용·인용하는 곳 {xr.length}곳 {xOpen ? "▴" : "▾"}
                  </button>
                  {xOpen && (
                    <ul>
                      {xr.map((x, i) => (
                        <XItem key={i} x={x} label={pathLabel(x.from).replace(`별표 ${b.no} `, "")} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {b.c.map((c, i) => (
                <Node key={c.id || `i${i}`} n={c} depth={0} hi={hi} />
              ))}
              <div className="hz-foot muted small">
                국가법령정보센터 별표 원문({HAZ_ASOF} 기준)을 옮긴 것입니다. 표·그림은 원문 그림이며, 줄바꿈·띄어쓰기는 원문과 조금 다를 수 있습니다. 업무에는 원문을 함께 확인하십시오.
              </div>
            </article>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
