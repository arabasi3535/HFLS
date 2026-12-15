import { useMemo, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem, calcFine, toD, fmtK } from "../law/dateCalc";
import { effective, dayMarks, monthsToShow, monthCells, relatedPrinciples, relatedInterps, MARK_K, TOPICS, LAW_NAME, curatedItems, sanctionInfo, prettyRef, METHODS, methodOf, plainText } from "../law/dateCalcView";
import { useBack } from "../lib/backNav";

// ============================================================
// (v2.76.0) 보조 계산기 › 민원 날짜계산기(관리자 전용, 검증 중)
// (v2.77.0) 과태료·벌금 대상 중 날짜 셈이 쟁점인 기한만, 설명은 짧게, 「셈 방식 정리」 화면 추가
//  · 근거·계산 규칙은 모두 src/law/data/dateCalcData.json(수정 금지), 공휴일은 holidaysKR.json
//  · 고른 항목·쉬운 이름·기준일 칸 이름은 src/law/dateCalcView.js의 CURATED 표
//  · 이 파일은 Tools에서 lazy로 불러 첫 화면 용량에 들어가지 않음
// ============================================================

const cal = makeCalendar(HOL);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const UNIT = { D: "일", W: "주", M: "개월", Q: "분기", Y: "년" };
const LIST = curatedItems(DATA.items);
const SANCTION = Object.fromEntries(LIST.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));

const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const dK = (s) => (s ? fmtK(toD(s)) : "");
const period = (i) => `${i.baseLabel}부터 ${i.amount}${UNIT[i.unit] || ""}${i.code === "SP_23③" ? "(근무일)" : ""}`;

/** 맨 위 강조 문구 */
function TopWarn() {
  return (
    <div className="dc-top-warn" role="alert">
      <b>⚠ 참고용 계산기 — 법적 근거로 절대 사용하지 마세요</b>
    </div>
  );
}

function Badges({ item }) {
  const k = SANCTION[item.id] && SANCTION[item.id].kind;
  return (
    <>
      {k && <span className={`dc-b ${k === "벌금" ? "pen" : "fine"}`}>{k}</span>}
      {item.status === "확인필요" && <span className="dc-b need">확인필요</span>}
    </>
  );
}

/** 달력 — 산입되는 날·산입 안 되는 날·기한 표시 */
function Calendar({ marks, res, extra }) {
  const keys = { [res.deadline]: "dl", ...(res.recommend ? { [res.recommend]: "rc" } : {}), ...(res.guidance ? { [res.guidance]: "gd" } : {}) };
  const { months, gap, gapAt } = monthsToShow([...marks.keys(), res.deadline, res.recommend, res.guidance, ...extra]);
  return (
    <div className="dc-cal">
      <div className="dc-legend">
        <span>
          <i className="dc-sw count" />
          산입
        </span>
        <span>
          <i className="dc-sw skip" />
          산입 안 됨(토·일·공휴일)
        </span>
        <span>
          <i className="dc-sw base" />
          기산점·기준일(불산입)
        </span>
        <span>
          <i className="dc-sw ext" />
          말일 휴일 → 연장
        </span>
        <span>
          <i className="dc-sw ring dl" />
          기한
        </span>
        {(res.recommend || res.guidance) && (
          <span>
            <i className="dc-sw ring rc" />
            안내 기한
          </span>
        )}
      </div>
      {months.map((mo, i) => (
        <div key={`${mo.y}-${mo.m}`}>
          {i === gapAt && gap > 0 && <div className="dc-gap">… 가운데 {gap}개월 생략(모두 산입) …</div>}
          <div className="dc-month">
            <div className="dc-mt">
              {mo.y}년 {mo.m + 1}월
            </div>
            <div className="dc-grid">
              {WD.map((w, j) => (
                <span key={w} className={`dc-wd${j === 0 ? " sun" : j === 6 ? " sat" : ""}`}>
                  {w}
                </span>
              ))}
              {monthCells(mo.y, mo.m).map((ds, j) => {
                if (!ds) return <span key={`e${j}`} className="dc-cell empty" />;
                const d = toD(ds);
                const hol = cal.holiday(d);
                const w = d.getUTCDay();
                const mk = marks.get(ds);
                const ring = keys[ds];
                const tip = [mk && MARK_K[mk.k], hol && hol.name, ring === "dl" ? "기한" : ring ? "안내 기한" : null, mk && mk.h ? `${mk.h}시간` : null].filter(Boolean).join(" · ");
                return (
                  <span key={ds} className={`dc-cell${mk ? ` ${mk.k}` : ""}${ring ? ` ring ${ring}` : ""}${hol || w === 0 ? " red" : w === 6 ? " blue" : ""}`} title={tip}>
                    <b>{d.getUTCDate()}</b>
                    {hol && <small>{hol.name.replace(/\(.*\)/, "")}</small>}
                    {mk && mk.h > 0 && <small className="h">{mk.h}h</small>}
                    {ring === "dl" && <small className="tag">기한</small>}
                    {(ring === "rc" || ring === "gd") && <small className="tag">안내</small>}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 과태료 한 행 */
function FineRow({ fine, ctx, st, set }) {
  const v = st || {};
  const isDelay = fine.scheme === "delay";
  const fromStart = fine.measure === "elapsedFromStart";
  let r = null;
  try {
    if (v.outcome) r = calcFine(fine, { outcome: v.outcome });
    else if (isDelay) {
      const from = fromStart ? ctx.base : ctx.deadline;
      if (from && v.actual) r = calcFine(fine, fromStart ? { start: from, actual: v.actual } : { deadline: from, actual: v.actual });
    } else if (fine.scheme === "formula") {
      const N = parseInt(v.N, 10);
      if (N > 0) r = calcFine(fine, { N });
    } else if (["single", "count", "items"].includes(fine.scheme)) r = calcFine(fine, { count: +v.count || 1, optionIndex: +v.opt || 0 });
  } catch (e) {
    r = { ok: false, reason: e.message };
  }
  const raw = fine.raw || {};
  const rawTxt = [raw.first && (raw.second || raw.third ? `1차 ${raw.first}` : raw.first), raw.second && `2차 ${raw.second}`, raw.third && `3차 이상 ${raw.third}`, raw.tierText, raw.amountText].filter(Boolean).join(" · ");
  const warn = fine.status === "확인필요" ? fine.statusNote || "과태료 산정 방법 확인필요" : null;
  return (
    <div className={`dc-fine${fine.status === "확인필요" ? " need" : ""}`}>
      <div className="dc-fine-h">
        <b>{fine.legalBasis ? prettyRef(`법 ${fine.legalBasis}`, fine.lawKey) : fine.kind}</b>
        {fine.status === "확인필요" && <span className="dc-b need">확인필요</span>}
      </div>
      {rawTxt && !(isDelay && fine.tiers) && <div className="dc-raw">{rawTxt}만원</div>}
      {isDelay && fine.tiers && <div className="dc-raw">{fine.tiers.map((t) => `${t.label} ${t.amount}만원`).join(" / ")}</div>}
      <div className="dc-fine-in">
        {isDelay && (
          <>
            <span className="dc-mini">
              {fromStart ? "요구일(기산)" : "법정 기한"} {dK(fromStart ? ctx.base : ctx.deadline) || "—"}
            </span>
            <label>
              실제 이행일
              <input type="date" value={v.actual || ""} onChange={(e) => set({ ...v, actual: e.target.value })} />
            </label>
          </>
        )}
        {fine.scheme === "count" && (
          <label>
            위반 차수
            <select value={v.count || "1"} onChange={(e) => set({ ...v, count: e.target.value })}>
              <option value="1">1차</option>
              <option value="2">2차</option>
              <option value="3">3차 이상</option>
            </select>
          </label>
        )}
        {fine.scheme === "items" && (
          <label>
            세부 위반
            <select value={v.opt || "0"} onChange={(e) => set({ ...v, opt: e.target.value })}>
              {fine.options.map((o, i) => (
                <option key={i} value={String(i)}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {fine.scheme === "formula" && (
          <label>
            미가입 일수(N)
            <input type="number" inputMode="numeric" min="1" value={v.N || ""} onChange={(e) => set({ ...v, N: e.target.value })} />
          </label>
        )}
        {fine.outcomes && fine.outcomes.length > 0 && (
          <label>
            결과
            <select value={v.outcome || ""} onChange={(e) => set({ ...v, outcome: e.target.value })}>
              <option value="">{isDelay ? "지연기간으로 계산" : "기본"}</option>
              {fine.outcomes.map((o) => (
                <option key={o.label} value={o.label}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {r && r.ok && (
        <div className="dc-fine-r">
          {r.delayDays != null && <span>지연 {r.delayDays}일 · </span>}
          <span>{r.label}</span> → <b>{r.amount}만원</b>
        </div>
      )}
      {r && !r.ok && <div className="dc-raw">{r.reason}</div>}
      {!r && !["general", "disposition", "seeFormula", "text"].includes(fine.scheme) && isDelay && <div className="dc-mini">실제 이행일을 넣으면 지연일수·금액이 나옵니다.</div>}
      {warn && <div className="dc-warn">{plainText(warn)}</div>}
    </div>
  );
}

/** 근거 — 조문 원문·기간 세는 법·해석례 */
function Basis({ item, eff }) {
  const m = methodOf(item);
  const prins = relatedPrinciples(item, eff, DATA.principles);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  return (
    <div className="dc-basis">
      <details open>
        <summary>조문 원문</summary>
        <div className="dc-kv">
          <span>근거</span>
          <b>{prettyRef(item.basis, item.lawKey)}</b>
        </div>
        {item.sourceQuote && <div className="dc-q">{prettyRef(item.sourceQuote, item.lawKey)}</div>}
        {item.url && (
          <a className="dc-mini" href={item.url} target="_blank" rel="noopener noreferrer">
            원문 보기 ↗
          </a>
        )}
      </details>
      {m && (
        <details>
          <summary>기간 세는 법 — {m.title}</summary>
          <Method m={m} />
        </details>
      )}
      {ints.length > 0 && <Interps ints={ints} />}
    </div>
  );
}

/** 셈 방식 설명(규칙 몇 줄 + 근거 법조문) */
function Method({ m }) {
  const prins = DATA.principles.filter((p) => m.prins.includes(p.id));
  return (
    <div className="dc-method">
      <ul>
        {m.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <div className="dc-mini">근거: {m.basis}</div>
      {prins.length > 0 && (
        <details>
          <summary>법조문 보기</summary>
          {prins.map((p) => (
            <div key={p.id} className="dc-prin">
              <b>{prettyRef(plainText(p.title)).replace(/항가 /g, "항이 ")}</b>
              <div className="dc-q">{prettyRef(plainText(p.basisText))}</div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

/** 관련 해석례·판례 */
function Interps({ ints }) {
  return (
    <details>
      <summary>관련 해석례·판례 {ints.length}건</summary>
      {ints.map((x) => (
        <div key={x.id} className="dc-prin">
          <b>
            {x.kind} {x.ref}
          </b>
          {x.target && <div className="dc-mini">{x.target}</div>}
          <div className="dc-q">{x.summary}</div>
          {x.calcImpact && <div className="dc-mini">계산 영향: {x.calcImpact}</div>}
          {x.url && (
            <a className="dc-mini" href={x.url} target="_blank" rel="noopener noreferrer">
              원문 보기 ↗
            </a>
          )}
        </div>
      ))}
    </details>
  );
}

/** 제재 — 과태료 또는 벌금 */
function Penalty({ item, base, deadline }) {
  const s = SANCTION[item.id];
  const [st, setSt] = useState({});
  if (!s || !s.kind) return null;
  return (
    <div className="dc-sec">
      <div className="dc-sec-t">
        <span className={`dc-b ${s.kind === "벌금" ? "pen" : "fine"}`}>{s.kind}</span>
        {s.headline && <b> {s.headline.replace(/\s*벌금$/, "")}</b>}
      </div>
      {s.lines.map((l) => (
        <div key={l} className="dc-mini">
          {l}
        </div>
      ))}
      {s.fines.map((f) => (
        <FineRow key={f.id} fine={f} ctx={{ base, deadline }} st={st[f.id]} set={(v) => setSt((p) => ({ ...p, [f.id]: v }))} />
      ))}
    </div>
  );
}

/** 항목 하나 — 기준일 · 기한 · 달력 · 계산 과정 · 과태료/벌금 · 근거 */
function Detail({ item, base, setBase, onClose }) {
  const eff = effective(item, null);
  const calc = useMemo(() => {
    if (!base) return null;
    let res;
    try {
      res = calcItem(item, { base }, cal);
    } catch (e) {
      res = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    const marks = res.ok ? dayMarks(eff, { base, amount: eff.amount, unit: eff.unit }, res, cal) : new Map();
    return { res, marks };
  }, [item, base, eff]);
  const res = calc && calc.res;
  return (
    <div className="dc-detail">
      <div className="dc-dh">
        <button type="button" className="w-link" onClick={onClose}>
          ← 목록
        </button>
        <span className="dc-id">{LAW_NAME[item.lawKey]}</span>
      </div>
      <div className="dc-title">
        <b>{item.dispName}</b>
        <Badges item={item} />
      </div>
      <div className="dc-in">
        <label>
          {item.baseLabel}
          <input type="date" value={base} onChange={(e) => setBase(e.target.value)} />
        </label>
      </div>
      {res && !res.ok && <div className="dc-warn">{res.reason}</div>}
      {res && res.ok && (
        <div className="dc-res">
          <div className="dc-date dl one">
            <span>기한(이날까지)</span>
            <b>{res.deadlineK}</b>
          </div>
          <Calendar marks={calc.marks} res={res} extra={[base]} />
          <details className="dc-steps" open>
            <summary>계산 과정</summary>
            <ol>
              {res.steps.map((s, i) => (
                <li key={i}>{prettyRef(s, item.lawKey)}</li>
              ))}
            </ol>
          </details>
        </div>
      )}
      {res && res.warnings && res.warnings.length > 0 && (
        <div className="dc-warn">
          {res.warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}
      {item.status === "확인필요" && item.issues && item.issues.length > 0 && (
        <div className="dc-warn">
          {item.issues.map((x, i) => (
            <div key={i}>{prettyRef(x.detail, item.lawKey)}</div>
          ))}
        </div>
      )}
      <Penalty item={item} base={base} deadline={res && res.ok ? res.deadline : null} />
      <Basis item={item} eff={eff} />
    </div>
  );
}

/** 셈 방식 정리 — 방식마다 원칙 몇 줄, 해당 기한 목록, 해석례 */
function Concepts({ open }) {
  return (
    <div className="dc-concepts">
      {METHODS.map((m) => {
        const items = LIST.filter((i) => i.code === m.key);
        const ints = relatedInterps({}, DATA.principles.filter((p) => m.prins.includes(p.id)), DATA.interpretations);
        return (
          <div key={m.key} className="dc-concept">
            <div className="dc-sec-t">{m.title}</div>
            <div className="dc-mini">{m.who}</div>
            <Method m={m} />
            {items.length > 0 && (
              <div className="dc-chips">
                {items.map((i) => (
                  <button key={i.id} type="button" onClick={() => open(i.id)}>
                    {i.dispName}
                  </button>
                ))}
              </div>
            )}
            {ints.length > 0 && <Interps ints={ints} />}
          </div>
        );
      })}
    </div>
  );
}

export default function DateCalc() {
  const [view, setView] = useState("list");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState(null);
  const [base, setBase] = useState(todayKST);
  useBack(!!selId, () => setSelId(null)); // 휴대폰 뒤로가기 → 목록
  const s = q.trim();
  const list = s ? LIST.filter((i) => [i.dispName, i.baseLabel, LAW_NAME[i.lawKey], i.topic].some((x) => x.includes(s))) : LIST;
  const item = selId && LIST.find((i) => i.id === selId);
  const open = (id) => {
    setSelId(id);
    window.scrollTo(0, 0);
  };
  return (
    <div className="tl-body dc">
      <TopWarn />
      {item ? (
        <Detail
          key={item.id}
          item={item}
          base={base}
          setBase={setBase}
          onClose={() => {
            setSelId(null);
            window.scrollTo(0, 0);
          }}
        />
      ) : (
        <>
          <div className="dc-laws">
            <button type="button" className={view === "list" ? "on" : ""} onClick={() => setView("list")}>
              기한 계산
            </button>
            <button type="button" className={view === "concept" ? "on" : ""} onClick={() => setView("concept")}>
              셈 방식 정리
            </button>
          </div>
          {view === "concept" ? (
            <Concepts open={open} />
          ) : (
            <>
              <input className="dc-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색(예: 선임신고, 자체점검, 위험물)" />
              {TOPICS.map((t) => {
                const rows = list.filter((i) => i.topic === t);
                if (!rows.length) return null;
                return (
                  <div key={t} className="dc-group">
                    <div className="dc-sec-t">{t}</div>
                    <div className="dc-list">
                      {rows.map((i) => (
                        <button key={i.id} type="button" className={`dc-row${i.status === "확인필요" ? " need" : ""}`} onClick={() => open(i.id)}>
                          <span className="dc-row-t">
                            <b>{i.dispName}</b>
                            <Badges item={i} />
                          </span>
                          <span className="dc-mini">
                            {LAW_NAME[i.lawKey]} · {period(i)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </>
      )}
      <div className="dc-foot">
        공휴일 {HOL.coveredYears.join("·")}년 반영(그 밖의 해는 토·일만) · 근거 자료 {DATA.meta.builtAt}
      </div>
    </div>
  );
}
