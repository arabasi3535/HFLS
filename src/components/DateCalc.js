import { useMemo, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem, calcFine, toD, fmtK, UNIT_K } from "../law/dateCalc";
import { effective, isHourCode, dayMarks, monthsToShow, monthCells, countSummary, relatedPrinciples, relatedInterps, searchItems, MARK_K } from "../law/dateCalcView";
import { useBack } from "../lib/backNav";

// ============================================================
// (v2.76.0) 보조 계산기 › 민원 날짜계산기(관리자 전용, 검증 중)
//  · 근거·계산 규칙은 모두 src/law/data/dateCalcData.json(수정 금지), 공휴일은 holidaysKR.json
//  · 이 파일은 Tools에서 lazy로 불러 첫 화면 용량에 들어가지 않음
// ============================================================

const cal = makeCalendar(HOL);
const LAWS = Object.entries(DATA.meta.laws);
const LAW_SHORT = { KS: "공사업법", SB: "소방시설법", HW: "화재예방법", DJ: "다중이용업소법", WH: "위험물법" };
const CODE = Object.fromEntries(DATA.codes.map((c) => [c.code, c]));
const FINE = Object.fromEntries(DATA.fines.map((f) => [f.id, f]));
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const AMOUNT_UNITS = ["D", "W", "M", "Q", "Y"];
const CIVIL_CODES = ["MB", "ORD", "MW_C", "HJ", "MB_R", "CYC", "SP_B9"]; // 개월·연 단위로 바꿀 수 있는 계산법
const NO_AMOUNT = ["EV_PRE", "SP_DS", "MW_I"]; // 기간 숫자를 받지 않는 계산법

const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const dK = (s) => (s ? fmtK(toD(s)) : "");

/** 맨 위 강조 문구(목록·결과 화면 모두) */
function TopWarn() {
  return (
    <div className="dc-top-warn" role="alert">
      <b>⚠ 참고용 계산기 — 법적 근거로 절대 사용하지 마세요</b>
      <span>계산 결과는 업무 참고용입니다. 기한·과태료는 법령 원문과 처분청 판단으로 확정합니다.</span>
    </div>
  );
}

function StatusBadge({ item }) {
  return (
    <>
      {item.status === "확인필요" ? <span className="dc-b need">확인필요</span> : <span className="dc-b ok">확정</span>}
      {!item.calculable && <span className="dc-b na">조문 안내</span>}
      {item.fineIds && item.fineIds.length > 0 && <span className="dc-b fine">과태료</span>}
    </>
  );
}

/** 달력 — 산입되는 날·산입 안 되는 날·기한 표시 */
function Calendar({ marks, res, extra }) {
  const keys = { [res.deadline]: "dl", ...(res.recommend ? { [res.recommend]: "rc" } : {}), ...(res.guidance ? { [res.guidance]: "gd" } : {}) };
  const { months, gap, gapAt } = monthsToShow([...marks.keys(), res.deadline, res.recommend, res.guidance, ...extra]);
  const sum = countSummary(marks);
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
      <div className="dc-sum">
        산입 {sum.count}일{sum.skip ? ` · 산입 안 됨 ${sum.skip}일` : ""}
        {sum.hours ? ` · 근무시간 ${sum.hours}시간` : ""}
      </div>
    </div>
  );
}

/** 결과 날짜(안내 기한·불이익 판단 기한 등) */
function ResultDates({ item, eff, res }) {
  const citizen = item.obligorType === "citizen" || eff.code === "SP_B9";
  if (res.recommend)
    return (
      <div className="dc-two">
        <div className="dc-date rc">
          <span>안내 기한{citizen ? "(민원인에게 안내)" : ""}</span>
          <b>{dK(res.recommend)}</b>
          {res.guidance && <em>휴일 → {dK(res.guidance)}까지 내도록 안내</em>}
        </div>
        <div className="dc-date dl">
          <span>{eff.code === "SP_B9" ? "과태료 판단 기한" : "불이익 판단 기한"}</span>
          <b>{res.deadlineK}</b>
        </div>
      </div>
    );
  const label =
    item.mbrMode === "notice"
      ? "통지·공고 기한(그날까지 도달)"
      : { SP_DS: "수리 간주일", CYC: "다음 주기 기준일(참고)", EV_PRE: "기한(사건일 전날)", MB_R: "역산 날짜" }[eff.code] || (isHourCode(eff.code) ? "처리 만료" : "만료일");
  return (
    <div className="dc-date dl one">
      <span>{label}</span>
      <b>
        {res.deadlineK}
        {res.time ? ` ${res.time}` : ""}
      </b>
      {res.guidance && <em>휴일 → 앞당겨 {dK(res.guidance)}까지 {item.mbrMode === "notice" ? "도달하게" : "내도록"} 안내</em>}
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
        <b>
          {fine.kind} {fine.annexItem || ""}
        </b>
        {fine.legalBasis && <span>법 {fine.legalBasis}</span>}
        {fine.status === "확인필요" && <span className="dc-b need">확인필요</span>}
      </div>
      <div className="dc-q">{fine.violation}</div>
      {rawTxt && <div className="dc-raw">원문 금액(만원): {rawTxt}</div>}
      {isDelay && fine.tiers && <div className="dc-raw">구간: {fine.tiers.map((t) => `${t.label} ${t.amount}`).join(" / ")}</div>}
      {fine.note && <div className="dc-raw">비고: {fine.note}</div>}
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
      {warn && <div className="dc-warn">{warn}</div>}
      <div className="dc-mini">근거: {fine.sourceSection}</div>
    </div>
  );
}

/** 근거 — 조문 원문·계산 원칙(초일 산입 등)·해석례 */
function Basis({ item, eff }) {
  const c = CODE[eff.code];
  const prins = relatedPrinciples(item, eff, DATA.principles);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  return (
    <div className="dc-basis">
      <details open>
        <summary>조문 원문</summary>
        <div className="dc-kv">
          <span>근거</span>
          <b>{item.basis}</b>
        </div>
        {item.periodText && (
          <div className="dc-kv">
            <span>기간</span>
            <b>{item.periodText}</b>
          </div>
        )}
        {item.sourceQuote && <div className="dc-q">{item.sourceQuote}</div>}
        <div className="dc-mini">
          {item.sourceVersion}
          {item.url && (
            <>
              {" · "}
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                원문 보기 ↗
              </a>
            </>
          )}
        </div>
      </details>
      <details>
        <summary>기간 계산 원칙(초일 산입·휴일)</summary>
        {c && (
          <div className="dc-kv-list">
            <div className="dc-kv">
              <span>계산법</span>
              <b>
                {c.code} {c.name}
              </b>
            </div>
            <div className="dc-kv">
              <span>첫날</span>
              <b>{item.firstDayRule || c.firstDay}</b>
            </div>
            <div className="dc-kv">
              <span>세는 날</span>
              <b>{item.countUnit || c.countUnit}</b>
            </div>
            <div className="dc-kv">
              <span>말일 휴일</span>
              <b>{item.endHolidayRule || c.endHoliday}</b>
            </div>
          </div>
        )}
        {item.rationale && <div className="dc-mini">판정 근거: {item.rationale}</div>}
        {prins.map((p) => (
          <div key={p.id} className="dc-prin">
            <b>
              {p.id} {p.title}
            </b>
            <div className="dc-q">{p.basisText}</div>
            <div className="dc-mini">
              {p.interpretations ? `해석례: ${p.interpretations} · ` : ""}
              {p.status}
            </div>
          </div>
        ))}
      </details>
      {ints.length > 0 && (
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
      )}
    </div>
  );
}

/** 항목 하나 — 입력 · 결과 · 달력 · 과태료 · 근거 */
function Detail({ item, base, setBase, onClose }) {
  const [opt, setOpt] = useState(item.options ? 0 : null);
  const [time, setTime] = useState("09:00");
  const [amt, setAmt] = useState(null); // null = 법정 기간 그대로
  const [unit, setUnit] = useState(null);
  const [insp, setInsp] = useState("");
  const [fines, setFines] = useState({});
  const eff = effective(item, opt);
  const hour = isHourCode(eff.code);
  const needInsp = eff.addInput === "actualInspectDays";
  const changed = (amt !== null && String(amt) !== String(eff.amount)) || (unit !== null && unit !== eff.unit);

  const calc = useMemo(() => {
    if (!item.calculable || !base) return null;
    const inp = { base, time, optionIndex: opt };
    if (needInsp && insp !== "") inp.actualInspectDays = parseInt(insp, 10);
    if (changed) {
      inp.amount = Number(amt ?? eff.amount);
      inp.unit = unit || eff.unit;
    }
    let res;
    try {
      res = calcItem(item, inp, cal);
    } catch (e) {
      res = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    const n = changed ? inp.amount : needInsp ? (inp.actualInspectDays || 0) + eff.amount : eff.amount;
    const marks = res.ok ? dayMarks(eff, { base, time, amount: n, unit: changed ? inp.unit : eff.unit, direction: item.b9Direction, mbrMode: item.mbrMode }, res, cal) : new Map();
    return { res, marks };
  }, [item, base, time, opt, insp, amt, unit, changed, needInsp, eff]);

  const res = calc && calc.res;
  const fineList = (item.fineIds || []).map((id) => FINE[id]).filter(Boolean);
  const showAmount = item.calculable && !NO_AMOUNT.includes(eff.code) && eff.amount != null && !needInsp;
  return (
    <div className="dc-detail">
      <div className="dc-dh">
        <button type="button" className="w-link" onClick={onClose}>
          ← 목록
        </button>
        <span className="dc-id">
          {item.id} · {LAW_SHORT[item.lawKey]}
        </span>
      </div>
      <div className="dc-title">
        <b>{item.name}</b>
        <StatusBadge item={item} />
      </div>
      <div className="dc-mini">
        {item.basis}
        {item.periodText ? ` · ${item.periodText}` : ""}
      </div>

      {item.calculable ? (
        <div className="dc-in">
          {item.options && (
            <label className="wide">
              {needInsp || item.options.some((o) => o.code) ? "검사 종류" : "기간 선택"}
              <select
                value={opt ?? 0}
                onChange={(e) => {
                  setOpt(+e.target.value);
                  setAmt(null);
                  setUnit(null);
                }}
              >
                {item.options.map((o, i) => (
                  <option key={i} value={i}>
                    {o.label || `${o.amount}${UNIT_K[o.unit] || ""}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {item.startLabel || "기준일"}
            <input type="date" value={base} onChange={(e) => setBase(e.target.value)} />
          </label>
          {hour && (
            <label>
              접수 시각
              <input type="time" step="600" value={time} onChange={(e) => setTime(e.target.value || "09:00")} />
            </label>
          )}
          {needInsp && (
            <label>
              실제검사기간(일)
              <input type="number" inputMode="numeric" min="0" value={insp} onChange={(e) => setInsp(e.target.value)} placeholder="예: 3" />
            </label>
          )}
          {showAmount && (
            <label>
              기간
              <span className="dc-amt">
                <input type="number" inputMode="numeric" min="1" value={amt ?? eff.amount} onChange={(e) => setAmt(e.target.value)} />
                {CIVIL_CODES.includes(eff.code) ? (
                  <select value={unit || eff.unit} onChange={(e) => setUnit(e.target.value)}>
                    {AMOUNT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {UNIT_K[u]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>일</span>
                )}
              </span>
              {hour && <small className="dc-mini">= {(Number(amt ?? eff.amount) || 0) * 8}근무시간</small>}
            </label>
          )}
          {eff.code === "MW_I" && <span className="dc-mini">즉시 = 3근무시간</span>}
          {changed && (
            <span className="dc-diff">
              법정 기간과 다름(법정 {eff.amount}
              {UNIT_K[eff.unit]}){" "}
              <button
                type="button"
                className="w-link"
                onClick={() => {
                  setAmt(null);
                  setUnit(null);
                }}
              >
                되돌리기
              </button>
            </span>
          )}
        </div>
      ) : (
        <div className="dc-na">
          조문 안내 — 날짜를 계산하지 않는 항목입니다{CODE[item.code] ? `(${CODE[item.code].name})` : ""}.
        </div>
      )}

      {res && !res.ok && <div className="dc-warn">{res.reason}</div>}
      {res && res.ok && (
        <div className="dc-res">
          <ResultDates item={item} eff={eff} res={res} />
          <Calendar marks={calc.marks} res={res} extra={[base]} />
          <details className="dc-steps" open>
            <summary>계산 과정</summary>
            <ol>
              {res.steps.map((s, i) => (
                <li key={i}>{s}</li>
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
            <div key={i}>
              <b>{x.topic}</b> {x.detail}
            </div>
          ))}
        </div>
      )}
      {res && <div className="dc-disc">{DATA.meta.disclaimer}</div>}

      {(fineList.length > 0 || item.sanction) && (
        <div className="dc-sec">
          <div className="dc-sec-t">위반 시 제재 · 과태료</div>
          {item.sanction && <div className="dc-mini">{item.sanction}</div>}
          {fineList.map((f) => (
            <FineRow key={f.id} fine={f} ctx={{ base, deadline: res && res.ok ? res.deadline : null }} st={fines[f.id]} set={(v) => setFines((p) => ({ ...p, [f.id]: v }))} />
          ))}
          {fineList.length > 0 && <div className="dc-mini">위반 차수·감경·가중은 직접 판단합니다(일반기준은 원문 참고).</div>}
        </div>
      )}

      <Basis item={item} eff={eff} />
    </div>
  );
}

export default function DateCalc() {
  const [law, setLaw] = useState("");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState(null);
  const [base, setBase] = useState(todayKST);
  useBack(!!selId, () => setSelId(null)); // 휴대폰 뒤로가기 → 목록
  const list = useMemo(() => searchItems(DATA.items, law, q), [law, q]);
  const item = selId && DATA.items.find((i) => i.id === selId);
  const src = DATA.meta.source;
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
            <button type="button" className={!law ? "on" : ""} onClick={() => setLaw("")}>
              전체
            </button>
            {LAWS.map(([k, name]) => (
              <button key={k} type="button" className={law === k ? "on" : ""} onClick={() => setLaw(k)} title={name}>
                {LAW_SHORT[k] || name}
              </button>
            ))}
          </div>
          <input className="dc-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="민원명·조문·ID 검색(예: 선임신고, §26, HW-071)" />
          <div className="dc-mini">{list.length}건</div>
          <div className="dc-list">
            {list.map((i) => (
              <button
                key={i.id}
                type="button"
                className={`dc-row${i.status === "확인필요" ? " need" : ""}`}
                onClick={() => {
                  setSelId(i.id);
                  window.scrollTo(0, 0);
                }}
              >
                <span className="dc-row-t">
                  <b>{i.name}</b>
                  <StatusBadge item={i} />
                </span>
                <span className="dc-mini">
                  {i.id} · {i.basis}
                  {i.amount != null && i.unit ? ` · ${i.amount}${UNIT_K[i.unit] || ""}` : ""}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="dc-foot">
        근거 데이터: 원본 수정 {src.mtimeUTC.slice(0, 16)}(UTC) · 생성 {DATA.meta.builtAt} · 기간 {DATA.meta.counts.items}건(확인필요 {DATA.meta.counts.needCheck}) · 과태료 등 {DATA.meta.counts.fines}행
        <br />
        공휴일 {HOL.coveredYears.join("·")}년 반영(목록에 없는 해는 토·일만) · 「관공서의 공휴일에 관한 규정」 기준
      </div>
    </div>
  );
}
