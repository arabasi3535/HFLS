// (v2.62.0) 기타 자료 › 위험물시설 기준 — 위험물안전관리법 시행규칙 별표 4~16(제조소등의 위치·구조 및 설비의 기준)
//  · 자료: public/docs/haz/haz.json(국가법령정보센터 별표 PDF를 미리 변환, 표·그림은 원문 이미지 public/docs/haz/*.webp)
//  · 「별표 4 Ⅲ제1호의 기준을 준용」 같은 참조 문구를 누르면 그 부분 원문을 옆 창(휴대폰은 아래 창)에 그대로 보여 줌
//  · 실시간으로 별표를 받으면 느려서 현재 기준 법령으로 고정 — 법령이 바뀌면 PDF를 다시 변환해 haz.json 교체
import { useEffect, useMemo, useRef, useState } from "react";

export const HAZ_ASOF = "2026. 12. 3.";
const SRC = "/docs/haz/haz.json";
const KEY = "hfls_haz_no";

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

/** 본문 글(참조는 링크) */
function Txt({ v, onRef }) {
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
    } else if (x.r) {
      out.push(
        <button key={i} type="button" className={`hz-ref${x.j ? " j" : ""}`} title={`${pathLabel(x.r[0])}${x.r.length > 1 ? ` 외 ${x.r.length - 1}곳` : ""} 보기`} onClick={(e) => onRef(x, e)}>
          {dot(x.x)}
        </button>
      );
    } else {
      out.push(
        <span key={i} className="hz-miss" title={`별표 ${x.miss}은(는) 이 자료에 없습니다 — 국가법령정보센터에서 확인하십시오.`}>
          {x.x}
        </span>
      );
    }
  });
  return out;
}

function Node({ n, depth, onRef, hi }) {
  if (n.k === "img")
    return (
      <a className="hz-img" href={`/docs/haz/${n.src}`} target="_blank" rel="noreferrer" title="원문 표·그림(새 창에서 크게 보기)">
        <img src={`/docs/haz/${n.src}`} alt={n.alt || "원문 표"} width={n.w} height={n.h} loading="lazy" />
      </a>
    );
  const parts = String(n.id).split("-");
  const sec = parts.length === 2 && (ROMAN.test(parts[1]) || /^부표/.test(parts[1])); // Ⅰ·Ⅱ… 부표
  const head = sec ? n.h || n.t : n.h;
  const body = sec ? (n.h ? n.t : null) : n.t;
  return (
    <div id={`hz-${n.id}`} className={`hz-n d${Math.min(depth, 5)}${hi === n.id ? " hi" : ""}${sec ? " sec" : ""}${n.m === "비고" ? " note" : ""}`}>
      <div className="hz-l">
        {n.m && <span className="hz-m">{n.m}</span>}
        {head && (
          <b className="hz-h">
            <Txt v={head} onRef={onRef} />
          </b>
        )}
        {body && !head && (
          <span className="hz-t">
            <Txt v={body} onRef={onRef} />
          </span>
        )}
      </div>
      {body && head && (
        <p className="hz-p">
          <Txt v={body} onRef={onRef} />
        </p>
      )}
      {(n.c || []).map((c, i) => (
        <Node key={c.id || `i${i}`} n={c} depth={depth + 1} onRef={onRef} hi={hi} />
      ))}
    </div>
  );
}

/** 참조 원문 창 — 링크를 따라 계속 들어가고 뒤로 갈 수 있음 */
function RefPanel({ stack, idx, onRef, onBack, onClose, onGoto }) {
  const cur = stack[stack.length - 1];
  const box = useRef(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [stack.length]);
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="hz-pan-wrap no-print" role="dialog" aria-label="참조 원문">
      <div className="hz-pan-bg" onClick={onClose} />
      <aside className="hz-pan">
        <div className="hz-pan-h">
          {stack.length > 1 && (
            <button type="button" className="hz-pan-btn" onClick={onBack} aria-label="뒤로">
              ← 뒤로
            </button>
          )}
          <div className="hz-pan-t">
            <small>「{cur.x}」</small>
            {cur.r.length === 1 ? pathLabel(cur.r[0]) : `${pathLabel(cur.r[0])} 외 ${cur.r.length - 1}곳`}
          </div>
          <button type="button" className="hz-pan-btn x" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="hz-pan-b" ref={box}>
          {cur.r.map((id) => {
            const n = idx[id];
            if (!n) return null;
            const no = id.split("-")[0].slice(1);
            return (
              <section key={id} className="hz-pan-s">
                <div className="hz-pan-sh">
                  <span>
                    {pathLabel(id)}
                    <em>{NAME[no] ? ` · ${NAME[no]}` : ""}</em>
                  </span>
                  <button type="button" className="hz-goto" onClick={() => onGoto(id)}>
                    본문에서 보기
                  </button>
                </div>
                <Node n={n} depth={0} onRef={onRef} />
              </section>
            );
          })}
        </div>
      </aside>
    </div>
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
          if (x && x.r && !x.r[0].startsWith(`b${b.no}-`) && x.r[0] !== `b${b.no}`) out.push({ from: c.id, ref: x });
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
  const [no, setNo] = useState(() => {
    try {
      const v = Number(localStorage.getItem(KEY));
      return v >= 4 && v <= 16 ? v : 4;
    } catch (e) {
      return 4;
    }
  });
  const [stack, setStack] = useState([]);
  const [hi, setHi] = useState("");
  const [q, setQ] = useState("");
  const [xOpen, setXOpen] = useState(false);

  useEffect(() => {
    loadHaz().then(setData, () => setErr("위험물시설 기준 자료를 불러오지 못했습니다. 인터넷 연결을 확인해 주십시오."));
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(no));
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
      if (k >= 0) out.push({ id, s: t.slice(Math.max(0, k - 24), k + w.length + 40), k: Math.max(0, Math.min(24, k)) });
    });
    return out.slice(0, 40);
  }, [q, idx, data]);

  const onRef = (x) => setStack((s) => [...s, x]);
  const goto = (id) => {
    const n2 = Number(id.split("-")[0].slice(1));
    setStack([]);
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
    <div className="hz">
      <div className="card hz-head">
        <div className="hz-title">
          위험물시설 기준 법령
          <span className="hz-asof" title="별표를 실시간으로 받아오면 시간이 오래 걸려, 현재 법령을 미리 담아 두었습니다.">
            현재 기준 법령 · {HAZ_ASOF}
          </span>
        </div>
        <p className="hz-sub">
          위험물안전관리법 시행규칙 별표 4~16 「제조소등의 위치·구조 및 설비의 기준」입니다. 시설을 고르면 기준이 나오고, <span className="hz-ref j demo">별표 4 Ⅲ제1호</span>처럼 다른 기준을 준용하는 문구를 누르면 그 원문을 바로 보여 줍니다.
        </p>
        <div className="hz-pick">
          {HAZ_GROUPS.map(([g, list]) => (
            <div key={g} className="hz-grp">
              <span className="hz-gt">{g}</span>
              {list.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  className={`hz-chip${no === k ? " on" : ""}`}
                  onClick={() => {
                    setNo(k);
                    setStack([]);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  {l}
                  <small>별표 {k}</small>
                </button>
              ))}
            </div>
          ))}
        </div>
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
          <article className="card hz-doc">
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
                      <li key={i}>
                        <button type="button" className="hz-x-from" onClick={() => goto(x.from)}>
                          {pathLabel(x.from).replace(`별표 ${b.no} `, "")}
                        </button>
                        →{" "}
                        <button type="button" className={`hz-ref${x.ref.j ? " j" : ""}`} onClick={() => onRef(x.ref)}>
                          {x.ref.x}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {b.c.map((c, i) => (
              <Node key={c.id || `i${i}`} n={c} depth={0} onRef={onRef} hi={hi} />
            ))}
            <div className="hz-foot muted small">
              국가법령정보센터 별표 원문({HAZ_ASOF} 기준)을 옮긴 것입니다. 표·그림은 원문 그림이며, 줄바꿈·띄어쓰기는 원문과 조금 다를 수 있습니다. 업무에는 원문을 함께 확인하십시오.
            </div>
          </article>
        </div>
      )}

      {stack.length > 0 && <RefPanel stack={stack} idx={idx} onRef={onRef} onBack={() => setStack((s) => s.slice(0, -1))} onClose={() => setStack([])} onGoto={goto} />}
    </div>
  );
}
