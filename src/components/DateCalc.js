import { useMemo, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem, calcFine, toD, fmtK, addDays } from "../law/dateCalc";
import { effective, dayMarks, monthsToShow, monthCells, relatedPrinciples, relatedInterps, MARK_K, TOPICS, LAW_NAME, curatedItems, sanctionInfo, prettyRef, METHODS, methodOf, plainText, delayFines } from "../law/dateCalcView";
import { useBack } from "../lib/backNav";

// ============================================================
// (v2.76.0) 보조 계산기 › 민원 날짜계산기(관리자 전용, 검증 중)
// (v2.77.0) 과태료·벌금 대상 중 날짜 셈이 쟁점인 기한만, 설명은 짧게, 계산 방식 정리 화면 추가
// (v2.78.0) 상단 고정 탭 「기한 산정」·「기간 계산 원칙」(항목 화면에서도 표시), 개조식 문체·실무 용어,
//           과태료 지연기간 산정(구간표 + 계산), 화면 배치·글자 크기 위계 정리
//  · 근거·계산 규칙은 모두 src/law/data/dateCalcData.json(수정 금지), 공휴일은 holidaysKR.json
//  · 고른 항목·표시 이름·기산 사건일 칸 이름은 src/law/dateCalcView.js의 CURATED 표
//  · 이 파일은 Tools에서 lazy로 불러 첫 화면 용량에 들어가지 않음
// ============================================================

const cal = makeCalendar(HOL);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const UNIT = { D: "일", W: "주", M: "개월", Q: "분기", Y: "년" };
const LIST = curatedItems(DATA.items);
const SANCTION = Object.fromEntries(LIST.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
const DELAYS = delayFines(LIST, DATA.fines);
const DELAY_M = METHODS.find((m) => m.key === "DELAY");

const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const dK = (s) => (s ? fmtK(toD(s)) : "");
const nextK = (s) => (s ? fmtK(addDays(toD(s), 1)) : "");
const period = (i) => (i.code === "SP_23③" ? `${i.baseLabel}로부터 근무일 ${i.amount}일 이내` : `${i.baseLabel}로부터 ${i.amount}${UNIT[i.unit] || ""} 이내`);
/** 엔진·데이터 문구의 계산 기호·§ 표기를 실무 표기로 */
const tidy = (s, lawKey) =>
  prettyRef(plainText(s), lawKey)
    .replace(/항가 /g, "항이 ")
    .replace(/했습니다/g, "함")
    .replace(/합니다/g, "함")
    .replace(/됩니다/g, "됨")
    .replace(/셉니다/g, "셈")
    .replace(/입니다/g, "임");

/** 맨 위 강조 문구 */
function TopWarn() {
  return (
    <div className="dc-top-warn" role="alert">
      <b>⚠ 참고용 계산기 — 법적 근거로 절대 사용하지 마세요</b>
    </div>
  );
}

/** 구역 제목 */
function H({ children, aside }) {
  return (
    <div className="dc-h">
      <span>{children}</span>
      {aside != null && <small>{aside}</small>}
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

/** 달력 — 산입·불산입·만료일 표시 */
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
          불산입(토·일·공휴일)
        </span>
        <span>
          <i className="dc-sw base" />
          초일(불산입)
        </span>
        <span>
          <i className="dc-sw ext" />
          말일 연장
        </span>
        <span>
          <i className="dc-sw ring dl" />
          만료일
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
          {i === gapAt && gap > 0 && <div className="dc-gap">… {gap}개월 생략(전부 산입) …</div>}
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
                const tip = [mk && MARK_K[mk.k], hol && hol.name, ring === "dl" ? "만료일" : ring ? "안내 기한" : null, mk && mk.h ? `${mk.h}시간` : null].filter(Boolean).join(" · ");
                return (
                  <span key={ds} className={`dc-cell${mk ? ` ${mk.k}` : ""}${ring ? ` ring ${ring}` : ""}${hol || w === 0 ? " red" : w === 6 ? " blue" : ""}`} title={tip}>
                    <b>{d.getUTCDate()}</b>
                    {hol && <small>{hol.name.replace(/\(.*\)/, "")}</small>}
                    {mk && mk.h > 0 && <small className="h">{mk.h}h</small>}
                    {ring === "dl" && <small className="tag">만료</small>}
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

/** 지연기간 구간표 — 해당 구간 강조 */
function TierTable({ fine, hit }) {
  return (
    <table className="dc-tier">
      <thead>
        <tr>
          <th>지연기간 구간</th>
          <th>과태료</th>
        </tr>
      </thead>
      <tbody>
        {fine.tiers.map((t) => (
          <tr key={t.label} className={hit === t.label ? "on" : ""}>
            <td>{t.label}</td>
            <td>{t.amount}만원</td>
          </tr>
        ))}
        {(fine.outcomes || []).map((o) => (
          <tr key={o.label} className={hit === o.label ? "on" : ""}>
            <td>{o.label}</td>
            <td>{o.amount}만원</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 지연기간 산정 결과 */
function DelayResult({ r, fromStart }) {
  if (!r) return null;
  if (!r.ok) return <div className="dc-raw">{r.reason}</div>;
  return (
    <div className="dc-fine-r">
      {r.delayDays != null && (
        <span className="dc-kpi">
          <em>{fromStart ? "경과일수" : "지연일수"}</em>
          <b>{r.delayDays > 0 ? `${r.delayDays}일` : "없음"}</b>
        </span>
      )}
      <span className="dc-kpi">
        <em>해당 구간</em>
        <b>{r.label}</b>
      </span>
      <span className="dc-kpi amt">
        <em>과태료</em>
        <b>{r.amount}만원</b>
      </span>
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
      {isDelay && fine.tiers && <TierTable fine={fine} hit={r && r.ok ? r.label : null} />}
      <div className="dc-fine-in">
        {isDelay && (
          <>
            <span className="dc-mini">
              {fromStart ? "기산일" : "만료일"} <b>{dK(fromStart ? ctx.base : ctx.deadline) || "—"}</b>
            </span>
            <label>
              이행일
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
            위반 내용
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
            위반 유형
            <select value={v.outcome || ""} onChange={(e) => set({ ...v, outcome: e.target.value })}>
              <option value="">{isDelay ? "지연기간 기준" : "기본"}</option>
              {fine.outcomes.map((o) => (
                <option key={o.label} value={o.label}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {r && r.ok && isDelay && <DelayResult r={r} fromStart={fromStart} />}
      {r && r.ok && !isDelay && (
        <div className="dc-fine-r">
          <span className="dc-kpi">
            <em>구분</em>
            <b>{r.label}</b>
          </span>
          <span className="dc-kpi amt">
            <em>과태료</em>
            <b>{r.amount}만원</b>
          </span>
        </div>
      )}
      {r && !r.ok && <div className="dc-raw">{r.reason}</div>}
      {!r && isDelay && <div className="dc-mini">이행일 입력 시 {fromStart ? "경과일수" : "지연일수"}·과태료 산정</div>}
      {warn && <div className="dc-warn">{tidy(warn, fine.lawKey)}</div>}
    </div>
  );
}

/** 근거 — 근거 조문·기간 계산 방식·해석례 */
function Basis({ item, eff }) {
  const m = methodOf(item);
  const prins = relatedPrinciples(item, eff, DATA.principles);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  return (
    <div className="dc-sec">
      <H>근거</H>
      <details className="dc-fold" open>
        <summary>근거 조문</summary>
        <div className="dc-kv">
          <span>조항</span>
          <b>{prettyRef(item.basis, item.lawKey)}</b>
        </div>
        {item.sourceQuote && <div className="dc-q">{prettyRef(item.sourceQuote, item.lawKey)}</div>}
        {item.url && (
          <a className="dc-link" href={item.url} target="_blank" rel="noopener noreferrer">
            법령 원문 ↗
          </a>
        )}
      </details>
      {m && (
        <details className="dc-fold">
          <summary>기간 계산 방식 — {m.title}</summary>
          <Method m={m} />
        </details>
      )}
      {ints.length > 0 && <Interps ints={ints} />}
    </div>
  );
}

/** 계산 방식 설명(개조식 + 근거 법조문) */
function Method({ m }) {
  const prins = DATA.principles.filter((p) => m.prins.includes(p.id));
  return (
    <div className="dc-method">
      <ul>
        {m.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {m.note && <div className="dc-warn">{m.note}</div>}
      <div className="dc-kv">
        <span>근거</span>
        <b>{m.basis}</b>
      </div>
      {prins.length > 0 && (
        <details className="dc-fold sub">
          <summary>법조문</summary>
          {prins.map((p) => (
            <div key={p.id} className="dc-prin">
              <b>{tidy(p.title)}</b>
              <div className="dc-q">{tidy(p.basisText)}</div>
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
    <details className="dc-fold">
      <summary>관련 해석례·판례 {ints.length}건</summary>
      {ints.map((x) => (
        <div key={x.id} className="dc-prin">
          <b>
            {x.kind} {x.ref}
          </b>
          {x.target && <div className="dc-mini">{x.target}</div>}
          <div className="dc-q">{x.summary}</div>
          {x.calcImpact && <div className="dc-mini">산정 영향: {x.calcImpact}</div>}
          {x.url && (
            <a className="dc-link" href={x.url} target="_blank" rel="noopener noreferrer">
              원문 ↗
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
      <H>
        제재 <span className={`dc-b ${s.kind === "벌금" ? "pen" : "fine"}`}>{s.kind}</span>
        {s.headline && <b className="dc-headline">{s.headline.replace(/\s*벌금$/, "")}</b>}
      </H>
      {s.lines.length > 0 && (
        <ul className="dc-lines">
          {s.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {s.fines.map((f) => (
        <FineRow key={f.id} fine={f} ctx={{ base, deadline }} st={st[f.id]} set={(v) => setSt((p) => ({ ...p, [f.id]: v }))} />
      ))}
    </div>
  );
}

/** 항목 하나 — 기산 사건일 · 만료일 · 달력 · 산정 과정 · 제재 · 근거 */
function Detail({ item, base, setBase, onClose }) {
  const eff = effective(item, null);
  const m = methodOf(item);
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
        <button type="button" className="dc-back" onClick={onClose}>
          ← 목록
        </button>
        <span className="dc-crumb">
          {item.topic} · {LAW_NAME[item.lawKey]}
        </span>
      </div>
      <div className="dc-title">
        <b>{item.dispName}</b>
        <Badges item={item} />
      </div>
      <div className="dc-mini">{period(item)}</div>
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
            <span>만료일</span>
            <b>{res.deadlineK}</b>
            {m && <em>{m.short}</em>}
          </div>
          <div className="dc-sec">
            <H>산정 내역</H>
            <Calendar marks={calc.marks} res={res} extra={[base]} />
            <ol className="dc-steps">
              {res.steps.map((s, i) => (
                <li key={i}>{tidy(s, item.lawKey)}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
      {res && res.warnings && res.warnings.length > 0 && (
        <div className="dc-warn">
          {res.warnings.map((w, i) => (
            <div key={i}>{tidy(w, item.lawKey)}</div>
          ))}
        </div>
      )}
      {item.status === "확인필요" && item.issues && item.issues.length > 0 && (
        <div className="dc-warn">
          {item.issues.map((x, i) => (
            <div key={i}>{tidy(x.detail, item.lawKey)}</div>
          ))}
        </div>
      )}
      <Penalty item={item} base={base} deadline={res && res.ok ? res.deadline : null} />
      <Basis item={item} eff={eff} />
    </div>
  );
}

/** 과태료 지연기간 산정 — 유형을 누르면 그 바로 아래에 구간표·지연일수·금액 계산기가 펼쳐짐(v2.80.0) */
function DelayCard({ d, st, put, open }) {
  const f = d.fine;
  const fromStart = f.measure === "elapsedFromStart";
  let r = null;
  try {
    if (st.from && st.actual) r = calcFine(f, fromStart ? { start: st.from, actual: st.actual } : { deadline: st.from, actual: st.actual });
  } catch (e) {
    r = { ok: false, reason: e.message };
  }
  return (
    <div className="dc-dcard">
      <div className="dc-fine-h">
        <b>{d.name}</b>
        {f.status === "확인필요" && <span className="dc-b need">확인필요</span>}
      </div>
      <div className="dc-mini">{prettyRef(`법 ${f.legalBasis}`, f.lawKey)}</div>
      <TierTable fine={f} hit={r && r.ok ? r.label : null} />
      <div className="dc-in">
        <label>
          {fromStart ? "기산일(하자 통보 수령일)" : "만료일(법정 기한)"}
          <input type="date" value={st.from || ""} onChange={(e) => put("from", e.target.value)} />
        </label>
        <label>
          이행일
          <input type="date" value={st.actual || ""} onChange={(e) => put("actual", e.target.value)} />
        </label>
      </div>
      {st.from && <div className="dc-mini">기산: {nextK(st.from)}부터 역일 산입</div>}
      <DelayResult r={r} fromStart={fromStart} />
      {!r && <div className="dc-mini">{fromStart ? "기산일" : "만료일"}·이행일 입력 시 산정</div>}
      {f.statusNote && <div className="dc-warn">{tidy(f.statusNote, f.lawKey)}</div>}
      <div className="dc-chips">
        <span className="dc-mini">만료일 산정:</span>
        {d.items.map((i) => (
          <button key={i.id} type="button" onClick={() => open(i.id)}>
            {i.dispName}
          </button>
        ))}
      </div>
    </div>
  );
}

function DelayCalc({ sel, setSel, open }) {
  const [v, setV] = useState({});
  if (!DELAYS.length) return null;
  return (
    <div className="dc-delay" id="dc-delay">
      <div className="dc-mini">유형을 누르면 바로 아래에 계산기가 펼쳐짐</div>
      <div className="dc-dlist" aria-label="지연기간 과태료 유형">
        {DELAYS.map((x) => {
          const id = x.fine.id;
          const on = id === sel;
          const st = v[id] || {};
          const put = (k, val) => setV((p) => ({ ...p, [id]: { ...(p[id] || {}), [k]: val } }));
          return (
            <div key={id} className={`dc-ditem${on ? " on" : ""}`}>
              <button type="button" className={`dc-dopt${on ? " on" : ""}`} aria-expanded={on} onClick={() => setSel(on ? null : id)}>
                <span className="dc-dl-n">
                  <span className="dc-dl-arr" aria-hidden="true">{on ? "▾" : "▸"}</span> {x.name}
                </span>
                <span className="dc-dl-t">{x.fine.tiers.map((t) => `${t.amount}`).join(" · ")}만원</span>
              </button>
              {on && <DelayCard d={x} st={st} put={put} open={open} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 기간 계산 원칙 — 방식별 개조식 원칙, 적용 기한, 해석례 + 과태료 지연기간 산정 */
function Principles({ open, delaySel, setDelaySel }) {
  return (
    <div className="dc-concepts">
      {METHODS.map((m) => {
        const items = LIST.filter((i) => i.code === m.key);
        const ints = relatedInterps({}, DATA.principles.filter((p) => m.prins.includes(p.id)), DATA.interpretations);
        return (
          <section key={m.key} className={`dc-concept${m.key === "DELAY" ? " wide" : ""}`}>
            <div className="dc-ct">{m.title}</div>
            <div className="dc-kv">
              <span>적용</span>
              <b>{m.who}</b>
            </div>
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
            {m.key === "DELAY" && <DelayCalc sel={delaySel} setSel={setDelaySel} open={open} />}
            {ints.length > 0 && <Interps ints={ints} />}
          </section>
        );
      })}
    </div>
  );
}

/** 기한 산정 목록 */
function List({ q, setQ, open, toDelay }) {
  const s = q.trim();
  const list = s ? LIST.filter((i) => [i.dispName, i.baseLabel, LAW_NAME[i.lawKey], i.topic].some((x) => x.includes(s))) : LIST;
  return (
    <>
      <input className="dc-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="민원명 검색(예: 선임신고, 자체점검, 위험물)" />
      {TOPICS.map((t) => {
        const rows = list.filter((i) => i.topic === t);
        if (!rows.length) return null;
        return (
          <div key={t} className="dc-group">
            <H aside={`${rows.length}건`}>{t}</H>
            <div className="dc-list">
              {rows.map((i) => (
                <button key={i.id} type="button" className={`dc-row${i.status === "확인필요" ? " need" : ""}`} onClick={() => open(i.id)}>
                  <span className="dc-row-t">
                    <b>{i.dispName}</b>
                    <Badges item={i} />
                  </span>
                  <span className="dc-row-s">
                    {LAW_NAME[i.lawKey]} · {period(i)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {!s && DELAYS.length > 0 && (
        <div className="dc-group">
          <H aside={`${DELAYS.length}유형`}>과태료 지연기간</H>
          <button type="button" className="dc-row go" onClick={toDelay}>
            <span className="dc-row-t">
              <b>과태료 지연기간 산정</b>
              <span className="dc-b fine">과태료</span>
            </span>
            <span className="dc-row-s">만료일·이행일 → 지연일수·구간·금액 · {DELAY_M.short}</span>
          </button>
        </div>
      )}
    </>
  );
}

const TABS = [
  ["list", "기한 산정"],
  ["rule", "기간 계산 원칙"],
];

export default function DateCalc() {
  const [view, setView] = useState("list");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState(null);
  const [base, setBase] = useState(todayKST);
  const [delaySel, setDelaySel] = useState(null); // (v2.80.0) 처음엔 모두 접힘 — 누른 유형만 펼침
  useBack(!!selId, () => setSelId(null)); // 휴대폰 뒤로가기 → 목록
  const item = selId && LIST.find((i) => i.id === selId);
  const open = (id) => {
    setView("list");
    setSelId(id);
    window.scrollTo(0, 0);
  };
  const tab = (k) => {
    setView(k);
    setSelId(null);
    window.scrollTo(0, 0);
  };
  const toDelay = () => {
    tab("rule");
    setTimeout(() => {
      const el = document.getElementById("dc-delay");
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" });
    }, 0);
  };
  return (
    <div className="tl-body dc">
      <TopWarn />
      <div className="dc-tabs" role="tablist">
        {TABS.map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => tab(k)}>
            {t}
          </button>
        ))}
      </div>
      {view === "rule" ? (
        <Principles open={open} delaySel={delaySel} setDelaySel={setDelaySel} />
      ) : item ? (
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
        <List q={q} setQ={setQ} open={open} toDelay={toDelay} />
      )}
      <div className="dc-foot">
        공휴일 반영: {HOL.coveredYears.join("·")}년(그 외 연도는 토·일만) · 자료 기준 {DATA.meta.builtAt}
      </div>
    </div>
  );
}
