import { useEffect, useMemo, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem, calcFine, calcByCode, toD, fmt, addDays, diffDays } from "../law/dateCalc";
import {
  effective,
  dayMarks,
  monthCells,
  relatedPrinciples,
  relatedInterps,
  TOPICS,
  curatedItems,
  sanctionInfo,
  prettyRef,
  METHODS,
  methodOf,
  plainText,
  delayFines,
  taskList,
  findCase,
  spanText,
  briefLine,
  fineAmountText,
  fineLabel,
  METHOD_COLS,
  METHOD_ROWS,
  DELAY_RULES,
} from "../law/dateCalcView";
import { useBack } from "../lib/backNav";

// ============================================================
// 보조 계산기 › 민원 날짜계산기(관리자 전용, 검증 중)
// (v2.76.0~v2.80.0) 목록 → 항목 화면, 「기간 계산 원칙」 탭에 과태료 지연기간 계산
// (v2.82.0) 달력 중심으로 다시 만듦
//  · 맨 위 달력 → 그 아래 분야·업무·기준일 선택만으로 자동 계산 → 결과는 크게 한 줄, 계산 과정·근거는 눌러서 펼침
//  · 같은 업무(예: 소방안전관리자 선임 신규·증축·양수·재선임)는 하나로 묶고 기준일을 고름(묶음은 dateCalcView.js TASKS)
//  · 과태료 지연기간은 결과 바로 아래(이행일 입력 → 지연일수·구간·금액, 달력에 지연 구간 표시)
//  · 「계산 원칙」 탭은 계산 없이 비교표·비교 도구·구간표로만
//  · 근거·계산 규칙은 모두 src/law/data/dateCalcData.json(수정 금지), 공휴일은 holidaysKR.json
// ============================================================

const cal = makeCalendar(HOL);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const LIST = curatedItems(DATA.items);
const TASKS = taskList(LIST);
const SANCTION = Object.fromEntries(LIST.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
const DELAYS = delayFines(LIST, DATA.fines);
const FINES = new Map(DATA.fines.map((f) => [f.id, f]));

const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const mIdx = (s) => {
  const d = toD(s);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
const mOf = (k) => ({ y: Math.floor(k / 12), m: k % 12 });
/** 2027. 1. 4.(월) */
const dot = (s) => {
  if (!s) return "";
  const d = toD(s);
  return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${WD[d.getUTCDay()]})`;
};
const md = (s) => {
  const d = toD(s);
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${WD[d.getUTCDay()]})`;
};
/** 엔진·데이터 문구의 계산 기호·§ 표기·날짜를 실무 표기로 */
const tidy = (s, lawKey) =>
  prettyRef(plainText(s), lawKey)
    .replace(/(\d{4})-(\d{2})-(\d{2})\(([일월화수목금토])\)/g, (m, y, mo, d, w) => `${y}. ${+mo}. ${+d}.(${w})`)
    .replace(/항가 /g, "항이 ")
    .replace(/했습니다/g, "함")
    .replace(/합니다/g, "함")
    .replace(/됩니다/g, "됨")
    .replace(/셉니다/g, "셈")
    .replace(/입니다/g, "임");

/** 화면 폭 — 넓으면(펼친 폴드·태블릿·PC) 달력 두 달을 나란히 */
function useWide() {
  const q = "(min-width: 760px)";
  const get = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(q).matches;
  const [w, setW] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(q);
    const on = () => setW(mq.matches);
    if (mq.addEventListener) mq.addEventListener("change", on);
    else if (mq.addListener) mq.addListener(on);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", on);
      else if (mq.removeListener) mq.removeListener(on);
    };
  }, []);
  return w;
}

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
      {k && <span className={`dcx-b ${k === "벌금" ? "pen" : "fine"}`}>{k}</span>}
      {item.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
    </>
  );
}

// ------------------------------------------------------------
// 달력
// ------------------------------------------------------------
const LEGEND = [
  ["base", "기준일"],
  ["count", "산입"],
  ["skip", "불산입(휴일)"],
  ["ext", "말일 연장"],
  ["dl", "만료일"],
];

function Month({ k, marks, ring, onPick }) {
  const { y, m } = mOf(k);
  const today = todayKST();
  return (
    <div className="dcx-month">
      <div className="dcx-grid" role="grid" aria-label={`${y}년 ${m + 1}월`}>
        {WD.map((w, j) => (
          <span key={w} className={`dcx-wd${j === 0 ? " sun" : j === 6 ? " sat" : ""}`}>
            {w}
          </span>
        ))}
        {monthCells(y, m).map((ds, j) => {
          if (!ds) return <span key={`e${j}`} className="dcx-cell empty" />;
          const d = toD(ds);
          const hol = cal.holiday(d);
          const w = d.getUTCDay();
          const mk = marks.get(ds);
          const r = ring[ds];
          const cls = ["dcx-cell", mk && mk.k, r, hol || w === 0 ? "red" : w === 6 ? "blue" : "", ds === today ? "today" : ""].filter(Boolean).join(" ");
          const tag = r === "dl" ? "만료" : r === "act" || r === "act ok" ? "이행" : mk && mk.k === "base" ? "기준" : hol ? hol.name.replace(/\(.*\)/, "") : null;
          return (
            <button key={ds} type="button" className={cls} onClick={() => onPick(ds)} aria-label={`${dot(ds)}${hol ? ` ${hol.name}` : ""}${tag ? ` ${tag}` : ""}`}>
              <b>{d.getUTCDate()}</b>
              {tag && <small>{tag}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CalendarBox({ vm, setVm, side, setSide, wide, marks, ring, onPick, pickMode, setPickMode, canAct, info }) {
  const months = wide ? [vm, vm + 1] : [vm + side];
  const label = (k) => `${mOf(k).y}년 ${mOf(k).m + 1}월`;
  const prev = () => {
    if (!wide && side === 1) setSide(0);
    else setVm(vm - 1);
  };
  const next = () => {
    if (!wide && side === 0) setSide(1);
    else setVm(vm + 1);
  };
  return (
    <section className="dcx-cal">
      <div className="dcx-cal-h">
        <button type="button" className="dcx-nav" onClick={prev} aria-label="이전 달">
          ‹
        </button>
        <div className="dcx-cal-t">{wide ? <span className="dcx-mini">‹ › 로 달 이동</span> : <b>{label(months[0])}</b>}</div>
        <button type="button" className="dcx-nav" onClick={next} aria-label="다음 달">
          ›
        </button>
      </div>
      {!wide && (
        <div className="dcx-mswitch">
          {[0, 1].map((s) => (
            <button key={s} type="button" className={side === s ? "on" : ""} onClick={() => setSide(s)}>
              {mOf(vm + s).m + 1}월{info[vm + s] ? <em>{info[vm + s]}</em> : null}
            </button>
          ))}
        </div>
      )}
      <div className={`dcx-months${wide ? " two" : ""}`}>
        {months.map((k) => (
          <div key={k}>
            {wide && <div className="dcx-mt">{label(k)}</div>}
            <Month k={k} marks={marks} ring={ring} onPick={onPick} />
          </div>
        ))}
      </div>
      <div className="dcx-legend">
        {LEGEND.map(([k, t]) => (
          <span key={k}>
            <i className={`dcx-sw ${k}`} />
            {t}
          </span>
        ))}
        {canAct && (
          <span>
            <i className="dcx-sw late" />
            지연
          </span>
        )}
      </div>
      <div className="dcx-pick">
        <span>날짜를 누르면</span>
        {canAct ? (
          <div className="dcx-seg sm" role="radiogroup" aria-label="달력에서 고를 날짜">
            {[
              ["base", "기준일"],
              ["act", "이행일"],
            ].map(([k, t]) => (
              <button key={k} type="button" role="radio" aria-checked={pickMode === k} className={pickMode === k ? "on" : ""} onClick={() => setPickMode(k)}>
                {t}
              </button>
            ))}
          </div>
        ) : (
          <b>기준일</b>
        )}
        <span>로 정함</span>
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// 선택(분야 → 업무 → 기준일·구분)
// ------------------------------------------------------------
function Picker({ topic, setTopic, task, setTask, who, setWho, cases, ci, setCi, item, base, setBase }) {
  const tasks = TASKS.filter((t) => t.topic === topic);
  return (
    <section className="dcx-pickers">
      <div className="dcx-step">
        <span className="dcx-step-k">분야</span>
        <div className="dcx-chips scroll" role="radiogroup" aria-label="분야">
          {TOPICS.filter((t) => TASKS.some((x) => x.topic === t)).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={t === topic} className={t === topic ? "on" : ""} onClick={() => setTopic(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {tasks.length > 0 && (
        <div className="dcx-step">
          <span className="dcx-step-k">업무</span>
          <div className="dcx-chips" role="radiogroup" aria-label="업무">
            {tasks.map((t) => (
              <button key={t.key} type="button" role="radio" aria-checked={t.key === task.key} className={t.key === task.key ? "on" : ""} onClick={() => setTask(t.key)}>
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {task.who && (
        <div className="dcx-step">
          <span className="dcx-step-k">대상</span>
          <div className="dcx-seg" role="radiogroup" aria-label="대상">
            {task.who.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={w === who} className={w === who ? "on" : ""} onClick={() => setWho(w)}>
                {w}
              </button>
            ))}
          </div>
        </div>
      )}
      {cases.length > 1 && (
        <div className="dcx-step">
          <span className="dcx-step-k">{task.ask}</span>
          <div className="dcx-opts" role="radiogroup" aria-label={task.ask}>
            {cases.map((c, k) => (
              <button key={c.id} type="button" role="radio" aria-checked={k === ci} className={`dcx-opt${k === ci ? " on" : ""}`} onClick={() => setCi(k)}>
                <b>{c.label}</b>
                {c.sub && <small>{c.sub}</small>}
                <em>{spanText(c.item)}</em>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="dcx-step">
        <span className="dcx-step-k">날짜</span>
        <label className="dcx-date">
          <span>{item.baseLabel}</span>
          <input type="date" value={base} onChange={(e) => e.target.value && setBase(e.target.value)} />
          <button type="button" className="dcx-today" onClick={() => setBase(todayKST())}>
            오늘
          </button>
        </label>
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// 결과 · 상세 · 과태료
// ------------------------------------------------------------
function dday(deadline) {
  const n = diffDays(toD(todayKST()), toD(deadline));
  return n > 0 ? `D-${n}` : n === 0 ? "D-day" : `${-n}일 지남`;
}

function Result({ item, base, res, marks, open, setOpen }) {
  const m = methodOf(item);
  if (!res.ok)
    return (
      <section className="dcx-res">
        <div className="dcx-warn">{res.reason}</div>
      </section>
    );
  const past = diffDays(toD(todayKST()), toD(res.deadline)) < 0;
  return (
    <section className="dcx-res">
      <div className="dcx-res-k">
        <span>{item.dispName} 기한</span>
        <Badges item={item} />
      </div>
      <div className="dcx-res-date">
        <b>{dot(res.deadline)}</b>
        <span className={`dcx-dday${past ? " past" : ""}`}>{dday(res.deadline)}</span>
      </div>
      <div className="dcx-res-line">{briefLine(item, item.baseLabel, marks)}</div>
      <div className="dcx-res-meta">
        <span>{dot(base)} 기준</span>
        <span>{spanText(item)}</span>
        {m && <span>{m.title.split(" — ")[0]}</span>}
      </div>
      {item.status === "확인필요" && <div className="dcx-warn sm">확인필요 항목 — 확정 기한으로 쓰지 말 것</div>}
      <button type="button" className="dcx-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "계산 과정·근거 접기 ▴" : "계산 과정·근거 보기 ▾"}
      </button>
      {open && <Detail item={item} res={res} />}
    </section>
  );
}

function Detail({ item, res }) {
  const eff = effective(item, null);
  const m = methodOf(item);
  const prins = relatedPrinciples(item, eff, DATA.principles);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  const s = SANCTION[item.id];
  const others = (item.fineIds || []).map((id) => FINES.get(id)).filter((f) => f && f.kind === "과태료");
  const warns = [...(res.warnings || []), ...(item.status === "확인필요" ? (item.issues || []).map((x) => x.detail) : [])].filter(Boolean);
  return (
    <div className="dcx-detail">
      <div className="dcx-dsec">
        <div className="dcx-dh">계산 과정</div>
        <ol className="dcx-steps">
          {res.steps.map((x, i) => (
            <li key={i}>{tidy(x, item.lawKey)}</li>
          ))}
        </ol>
      </div>
      {warns.length > 0 && (
        <div className="dcx-warn sm">
          {warns.map((w, i) => (
            <div key={i}>{tidy(w, item.lawKey)}</div>
          ))}
        </div>
      )}
      <div className="dcx-dsec">
        <div className="dcx-dh">근거 조문</div>
        <div className="dcx-kv">{prettyRef(item.basis, item.lawKey)}</div>
        {item.sourceQuote && <div className="dcx-q">{prettyRef(item.sourceQuote, item.lawKey)}</div>}
        {item.url && (
          <a className="dcx-link" href={item.url} target="_blank" rel="noopener noreferrer">
            법령 원문 ↗
          </a>
        )}
      </div>
      {m && (
        <div className="dcx-dsec">
          <div className="dcx-dh">계산 방식 — {m.title}</div>
          <ul className="dcx-rules">
            {m.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div className="dcx-mini">근거: {m.basis}</div>
        </div>
      )}
      {s && s.kind && (
        <div className="dcx-dsec">
          <div className="dcx-dh">제재</div>
          {s.lines.map((l) => (
            <div key={l} className="dcx-kv">
              {l}
            </div>
          ))}
          {others.map((f) => (
            <div key={f.id} className="dcx-kv">
              {fineLabel(f)} · {fineAmountText(f) || "금액 원문 확인"}
              {f.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
            </div>
          ))}
        </div>
      )}
      {ints.length > 0 && <Interps ints={ints} />}
    </div>
  );
}

/** 관련 해석례·판례 */
function Interps({ ints }) {
  return (
    <details className="dcx-fold">
      <summary>관련 해석례·판례 {ints.length}건</summary>
      {ints.map((x) => (
        <div key={x.id} className="dcx-int">
          <b>
            {x.kind} {x.ref}
          </b>
          {x.target && <div className="dcx-mini">{x.target}</div>}
          <div className="dcx-q">{x.summary}</div>
          {x.calcImpact && <div className="dcx-mini">산정 영향: {x.calcImpact}</div>}
          {x.url && (
            <a className="dcx-link" href={x.url} target="_blank" rel="noopener noreferrer">
              원문 ↗
            </a>
          )}
        </div>
      ))}
    </details>
  );
}

/** 지연기간 구간표 — 해당 구간 강조 */
function TierTable({ fine, hit }) {
  return (
    <table className="dcx-tier">
      <tbody>
        {fine.tiers.map((t) => (
          <tr key={t.label} className={hit === t.label ? "on" : ""}>
            <td>{t.label}</td>
            <td>{t.amount}만원</td>
          </tr>
        ))}
        {(fine.outcomes || []).map((o) => (
          <tr key={o.label} className="oc">
            <td>{o.label}</td>
            <td>{o.amount}만원</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 기한을 넘기면 — 지연기간 과태료는 이행일로 바로 계산, 그 밖의 제재는 한 줄 */
function Penalty({ item, base, deadline, actual, setActual }) {
  const s = SANCTION[item.id];
  if (!s || !s.kind) return null;
  const delay = s.fines.filter((f) => f.scheme === "delay" && f.tiers && f.tiers.length);
  const rest = s.fines.filter((f) => !delay.includes(f));
  return (
    <section className="dcx-pen" id="dcx-pen">
      <div className="dcx-pen-h">
        기한을 넘기면 <span className={`dcx-b ${s.kind === "벌금" ? "pen" : "fine"}`}>{s.kind}</span>
      </div>
      {s.kind === "벌금" && <div className="dcx-pen-big">{s.headline || "벌금"}</div>}
      {delay.length > 0 && (
        <>
          <label className="dcx-date act">
            <span>{delay[0].measure === "elapsedFromStart" ? "실제 보수일" : "실제 이행일"}</span>
            <input type="date" value={actual} onChange={(e) => setActual(e.target.value)} />
            {actual && (
              <button type="button" className="dcx-today" onClick={() => setActual("")}>
                지우기
              </button>
            )}
          </label>
          {delay.map((f) => (
            <DelayFine key={f.id} fine={f} base={base} deadline={deadline} actual={actual} />
          ))}
        </>
      )}
      {(delay.length ? [] : rest).map((f) => (
        <div key={f.id} className="dcx-kv sm">
          {fineLabel(f)} · {fineAmountText(f) || "금액 원문 확인"}
        </div>
      ))}
    </section>
  );
}

function DelayFine({ fine, base, deadline, actual }) {
  const fromStart = fine.measure === "elapsedFromStart";
  const from = fromStart ? base : deadline;
  let r = null;
  if (from && actual) {
    try {
      r = calcFine(fine, fromStart ? { start: from, actual } : { deadline: from, actual });
    } catch (e) {
      r = { ok: false, reason: e.message };
    }
  }
  return (
    <div className="dcx-delay">
      {r && r.ok && (
        <div className="dcx-delay-r">
          <span className="dcx-kpi">
            <em>{fromStart ? "경과" : "지연"}</em>
            <b>{r.delayDays > 0 ? `${r.delayDays}일` : "없음"}</b>
          </span>
          <span className="dcx-kpi">
            <em>구간</em>
            <b>{r.label}</b>
          </span>
          <span className="dcx-kpi amt">
            <em>과태료</em>
            <b>{r.amount}만원</b>
          </span>
        </div>
      )}
      {r && !r.ok && <div className="dcx-warn sm">{r.reason}</div>}
      {!r && <div className="dcx-mini">이행일을 넣거나 달력에서 고르면 지연일수·과태료가 바로 나옴</div>}
      {r && r.ok && r.delayDays > 0 && <div className="dcx-mini">{fromStart ? `${md(from)} 다음 날부터 ${r.delayDays}일 경과` : `만료일 ${md(from)} 다음 날이 지연 1일째 · 휴일 포함`}</div>}
      <TierTable fine={fine} hit={r && r.ok ? r.label : null} />
      {fine.status === "확인필요" && <div className="dcx-warn sm">{tidy(fine.statusNote || "과태료 산정 방법 확인필요", fine.lawKey)}</div>}
    </div>
  );
}

// ------------------------------------------------------------
// 계산기 화면
// ------------------------------------------------------------
function Calculator({ st, set, wide }) {
  const task = TASKS.find((t) => t.key === st.task) || TASKS[0];
  const who = task.who ? (task.who.includes(st.who) ? st.who : task.who[0]) : null;
  const cases = task.cases.filter((c) => !who || c.who === who);
  const ci = Math.min(st.ci, cases.length - 1);
  const item = cases[ci].item;
  const { base, actual } = st;
  const eff = effective(item, null);

  const calc = useMemo(() => {
    let res;
    try {
      res = calcItem(item, { base }, cal);
    } catch (e) {
      res = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    const marks = res.ok ? dayMarks(eff, { base, amount: eff.amount, unit: eff.unit }, res, cal) : new Map();
    return { res, marks };
  }, [item, base, eff]);
  const { res, marks } = calc;

  const s = SANCTION[item.id];
  const delayF = s && s.fines.find((f) => f.scheme === "delay" && f.tiers && f.tiers.length);
  const canAct = !!delayF;
  const fromStart = delayF && delayF.measure === "elapsedFromStart";
  const act = canAct ? actual : "";

  // 달력 표시 — 지연 구간·이행일·만료일
  const { allMarks, ring } = useMemo(() => {
    const mm = new Map(marks);
    const rg = {};
    if (res.ok) rg[res.deadline] = "dl";
    if (act && res.ok) {
      const from = fromStart ? base : res.deadline;
      if (act > from) for (let d = addDays(toD(from), 1); fmt(d) < act; d = addDays(d, 1)) if (!rg[fmt(d)] && (!mm.get(fmt(d)) || fmt(d) > res.deadline)) mm.set(fmt(d), { k: "late" });
      rg[act] = act > res.deadline ? "act" : "act ok";
    }
    return { allMarks: mm, ring: rg };
  }, [marks, res, act, base, fromStart]);

  // 달력 위치 — 기준일·만료일(이행일)이 보이게 맞춤
  const [vm, setVm] = useState(() => mIdx(base));
  const [side, setSide] = useState(0);
  const [pickMode, setPickMode] = useState("base");
  const last = res.ok ? (act && act > res.deadline ? act : res.deadline) : base;
  useEffect(() => {
    const b = mIdx(base);
    const e = mIdx(last);
    if (e - b <= 1) {
      setVm(b);
      setSide(e - b);
    } else {
      setVm(e - 1);
      setSide(1);
    }
  }, [item.id, base, last]);
  useEffect(() => {
    if (!canAct && pickMode !== "base") setPickMode("base");
  }, [canAct, pickMode]);

  const info = {};
  const addInfo = (s0, t) => {
    if (!s0) return;
    const k = mIdx(s0);
    info[k] = info[k] ? `${info[k]}·${t}` : t;
  };
  addInfo(base, "기준");
  if (res.ok) addInfo(res.deadline, "만료");
  if (act) addInfo(act, "이행");

  const onPick = (ds) => {
    if (pickMode === "act" && canAct) set({ actual: ds });
    else set({ base: ds });
  };
  const topic = task.topic;
  return (
    <div className={`dcx-main${wide ? " wide" : ""}`}>
      <CalendarBox vm={vm} setVm={setVm} side={side} setSide={setSide} wide={wide} marks={allMarks} ring={ring} onPick={onPick} pickMode={pickMode} setPickMode={setPickMode} canAct={canAct} info={info} />
      <div className="dcx-panel">
        <Picker
          topic={topic}
          setTopic={(t) => set({ task: TASKS.find((x) => x.topic === t).key, ci: 0, who: null })}
          task={task}
          setTask={(k) => set({ task: k, ci: 0, who: null })}
          who={who}
          setWho={(w) => set({ who: w, ci: 0 })}
          cases={cases}
          ci={ci}
          setCi={(k) => set({ ci: k })}
          item={item}
          base={base}
          setBase={(b) => set({ base: b })}
        />
        <Result item={item} base={base} res={res} marks={marks} open={st.open} setOpen={(o) => set({ open: o })} />
        <Penalty item={item} base={base} deadline={res.ok ? res.deadline : null} actual={act} setActual={(a) => set({ actual: a })} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// 계산 원칙 화면 — 비교표 · 비교 도구 · 지연기간 구간표
// ------------------------------------------------------------
function MethodTable({ open }) {
  return (
    <section className="dcx-card">
      <div className="dcx-ct">기간 계산 방식 한눈에</div>
      <div className="dcx-tablewrap">
        <table className="dcx-mtable">
          <thead>
            <tr>
              <th />
              {METHOD_COLS.map((c) => (
                <th key={c.key}>
                  {c.name}
                  <small>{c.tag}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METHOD_ROWS.map(([row, cells]) => (
              <tr key={row}>
                <th>{row}</th>
                {cells.map(([t, k], j) => (
                  <td key={j} className={k}>
                    {t}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th>이 계산기 업무</th>
              {METHOD_COLS.map((c) => {
                const its = LIST.filter((i) => i.code === c.key);
                return (
                  <td key={c.key} className="x">
                    {its.length ? <span className="dcx-mini">{its.length}건</span> : <span className="dcx-mini">없음</span>}
                    {c.key === "SP_23③" &&
                      its.map((i) => (
                        <button key={i.id} type="button" className="dcx-link-btn" onClick={() => open(i.id)}>
                          {i.dispName}
                        </button>
                      ))}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="dcx-mini">초록 = 세거나 늦춰 주는 쪽 · 빨강 = 빼거나 늦춰 주지 않는 쪽</div>
    </section>
  );
}

const CMP = [
  ["MB", "민법 방식", "초일 불산입 · 휴일 산입 · 말일 휴일 연장"],
  ["SP_23③", "근무일 계산", "초일 불산입 · 휴일 불산입"],
  ["HJ", "초일 산입", "당일이 1일째 · 말일 휴일이어도 그날"],
];

/** 같은 날·같은 기간을 방식별로 — 만료일이 어떻게 달라지는지 띠로 */
function CompareTool() {
  const [base, setBase] = useState("2027-01-29");
  const [n, setN] = useState("10");
  const N = Math.max(1, Math.min(60, parseInt(n, 10) || 0));
  const rows = CMP.map(([code, name, note]) => {
    let res;
    try {
      res = calcByCode(code, { base, amount: N, unit: "D" }, cal);
    } catch (e) {
      res = { ok: false };
    }
    const marks = res.ok ? dayMarks({ code }, { base, amount: N, unit: "D" }, res, cal) : new Map();
    return { code, name, note, res, marks };
  });
  const end = rows.reduce((a, r) => (r.res.ok && r.res.deadline > a ? r.res.deadline : a), base);
  const days = [];
  for (let d = toD(base); fmt(d) <= end; d = addDays(d, 1)) days.push(fmt(d));
  const first = rows[0].res.ok ? rows[0].res.deadline : null;
  return (
    <section className="dcx-card">
      <div className="dcx-ct">방식 비교 도구</div>
      <div className="dcx-mini">같은 기준일·같은 기간이라도 방식에 따라 만료일이 달라짐</div>
      <div className="dcx-cmp-in">
        <label className="dcx-date">
          <span>기준일</span>
          <input type="date" value={base} onChange={(e) => e.target.value && setBase(e.target.value)} />
        </label>
        <label className="dcx-date">
          <span>기간(일)</span>
          <input type="number" inputMode="numeric" min="1" max="60" value={n} onChange={(e) => setN(e.target.value)} />
        </label>
      </div>
      <div className="dcx-strips">
        <div className="dcx-strip head">
          <span className="dcx-strip-n" />
          <div className="dcx-strip-d">
            {days.map((ds) => {
              const d = toD(ds);
              const off = cal.isOff(d);
              return (
                <span key={ds} className={`dcx-sd h${off ? " off" : ""}`} title={dot(ds)}>
                  <b>{d.getUTCDate()}</b>
                  <small>{WD[d.getUTCDay()]}</small>
                </span>
              );
            })}
          </div>
        </div>
        {rows.map((r) => (
          <div key={r.code} className="dcx-strip">
            <span className="dcx-strip-n">
              <b>{r.name}</b>
              <small>{r.res.ok ? md(r.res.deadline) : "—"}</small>
            </span>
            <div className="dcx-strip-d">
              {days.map((ds) => {
                const mk = r.marks.get(ds);
                const dl = r.res.ok && r.res.deadline === ds;
                return <span key={ds} className={`dcx-sd${mk ? ` ${mk.k}` : ""}${dl ? " dl" : ""}`} title={`${r.name} ${dot(ds)}`} />;
              })}
            </div>
          </div>
        ))}
      </div>
      <table className="dcx-cmp">
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <th>{r.name}</th>
              <td>
                <b>{r.res.ok ? dot(r.res.deadline) : "—"}</b>
                {r.res.ok && first && r.res.deadline !== first && <small> 민법보다 {Math.abs(diffDays(toD(first), toD(r.res.deadline)))}일 {r.res.deadline > first ? "늦음" : "빠름"}</small>}
              </td>
              <td className="dcx-mini">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** 과태료 지연기간 — 원칙 표 + 유형별 구간표(계산은 계산기에서) */
function DelayRules({ open }) {
  return (
    <section className="dcx-card">
      <div className="dcx-ct">과태료 지연기간</div>
      <div className="dcx-flow" aria-label="지연기간 흐름">
        <span className="f base">기준일</span>
        <span className="f line">법정 기간</span>
        <span className="f dl">만료일</span>
        <span className="f late">지연 1일째 →</span>
        <span className="f act">이행일</span>
      </div>
      <table className="dcx-rtable">
        <tbody>
          {DELAY_RULES.map(([q, a]) => (
            <tr key={q}>
              <th>{q}</th>
              <td>{a}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="dcx-warn sm">지연기간 산정 방법은 별표에 규정 없음(해석 기준) — 확인필요</div>
      <div className="dcx-dh">유형별 구간 — 누르면 계산기로</div>
      <div className="dcx-tablewrap">
        <table className="dcx-dtable">
          <tbody>
            {DELAYS.map((d) => (
              <tr key={d.fine.id}>
                <th>
                  <button type="button" className="dcx-link-btn" onClick={() => open(d.items[0].id, true)}>
                    {d.name}
                  </button>
                  {d.fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
                </th>
                <td>
                  {d.fine.tiers.map((t) => (
                    <span key={t.label} className="dcx-tchip">
                      {t.label} <b>{t.amount}</b>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dcx-mini">금액 단위 만원</div>
    </section>
  );
}

function Principles({ open }) {
  const ints = relatedInterps({}, DATA.principles.filter((p) => METHODS.some((m) => m.prins.includes(p.id))), DATA.interpretations);
  return (
    <div className="dcx-rules-tab">
      <MethodTable open={open} />
      <CompareTool />
      <DelayRules open={open} />
      {ints.length > 0 && (
        <section className="dcx-card">
          <Interps ints={ints} />
        </section>
      )}
    </div>
  );
}

const TABS = [
  ["calc", "기한 계산"],
  ["rule", "계산 원칙"],
];

export default function DateCalc() {
  const [view, setView] = useState("calc");
  const [st, setSt] = useState(() => ({ task: TASKS[0].key, who: null, ci: 0, base: todayKST(), actual: "", open: false }));
  const wide = useWide();
  const set = (p) =>
    setSt((s) => {
      const n = { ...s, ...p };
      // 업무·기준일이 바뀌면 이행일은 비움(만료일이 달라짐), 상세는 접음
      if (p.task !== undefined || p.ci !== undefined || p.who !== undefined) {
        n.actual = "";
        n.open = false;
      }
      return n;
    });
  useBack(view === "rule", () => setView("calc"));
  const tab = (k) => {
    setView(k);
    window.scrollTo(0, 0);
  };
  /** 원칙 화면에서 업무 열기 — toFine이면 과태료(이행일) 칸으로 */
  const open = (id, toFine) => {
    const f = findCase(TASKS, id);
    if (!f) return;
    const c = f.task.cases[f.index];
    const sameWho = f.task.cases.filter((x) => !c.who || x.who === c.who);
    setSt((s) => ({ ...s, task: f.task.key, who: c.who || null, ci: sameWho.indexOf(c), actual: "", open: false }));
    setView("calc");
    window.scrollTo(0, 0);
    if (toFine)
      setTimeout(() => {
        const el = document.getElementById("dcx-pen");
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
      }, 0);
  };
  return (
    <div className="tl-body dc dcx">
      <TopWarn />
      <div className="dc-tabs" role="tablist">
        {TABS.map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => tab(k)}>
            {t}
          </button>
        ))}
      </div>
      {view === "rule" ? <Principles open={open} /> : <Calculator st={st} set={set} wide={wide} />}
      <div className="dc-foot">
        공휴일 반영: {HOL.coveredYears.join("·")}년(그 외 연도는 토·일만) · 자료 기준 {DATA.meta.builtAt} · 업무 {TASKS.length}개·기한 {LIST.length}건
      </div>
    </div>
  );
}
