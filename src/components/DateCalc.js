import { useEffect, useMemo, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem, calcByCode, toD, fmt, addDays, diffDays } from "../law/dateCalc";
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
  groupTitle,
  caseName,
  guideLines,
  MONTH_END,
  ARRIVAL,
  needsArrival,
  monthEnd,
  verdict,
} from "../law/dateCalcView";
import { useBack } from "../lib/backNav";

// ============================================================
// 보조 계산기 › 민원 날짜계산기(관리자 전용, 검증 중)
// (v2.76.0~v2.80.0) 목록 → 항목 화면, 「기간 계산 원칙」 탭에 과태료 지연기간 계산
// (v2.82.0~v2.86.1) 달력 중심 · 묶음 · 선임 → 선임신고 이어서 · 과태료 지연기간 분야 · 검토의견 반영 · 빈 값으로 시작
// (v2.38.30) 주인 지시(12/19)로 단순 판정기로 다시 짬
//  · 분야 → 업무(→ 계산이 다를 때만 구분) → 기준일 하나 → 바로 아래 결과(만료일·산정 내역) → 그 아래 달력
//  · 기준일 종류(사용승인일·권리 취득일·해임일 …)·대상(관리자·보조자)·선임 안내 수령일은 고르지 않음 — 계산이 같으면 한 화면
//  · 달력은 보기 전용(눌러도 아무것도 안 바뀜) — 실제 날짜를 넣어 기한을 넘기면 넘긴 날을 적색으로
//  · 실제 신고일(선임일·제출일 …)을 넣었을 때만 판정: 기한 내면 적합, 넘겼을 때만 과태료·벌금
//  · 「과태료 지연기간」 분야는 없앰 — 각 업무에서 실제 날짜를 넣으면 지연일수·구간·금액이 바로 나옴
//  · 근거·계산 규칙은 모두 src/law/data/dateCalcData.json(값 수정 없음), 공휴일은 holidaysKR.json
// ============================================================

const cal = makeCalendar(HOL);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const LIST = curatedItems(DATA.items);
const TASKS = taskList(LIST);
const SANCTION = Object.fromEntries(LIST.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
const DELAYS = delayFines(LIST, DATA.fines);
const FINES = new Map(DATA.fines.map((f) => [f.id, f]));
const TOPIC_LIST = TOPICS.filter((t) => TASKS.some((x) => x.topic === t));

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

// ------------------------------------------------------------
// 달력 — 보기 전용(눌러도 기준일·날짜가 바뀌지 않음)
// ------------------------------------------------------------
const LEGEND = [
  ["base", "기준일"],
  ["count", "산입"],
  ["skip", "불산입(휴일)"],
  ["ext", "말일 연장"],
  ["dl", "만료일"],
];

function Month({ k, marks, ring }) {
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
          const cls = ["dcx-cell", mk && mk.k, r && r.cls, hol || w === 0 ? "red" : w === 6 ? "blue" : "", hol && hol.status === "예정" ? "plan" : "", ds === today ? "today" : ""].filter(Boolean).join(" ");
          const tag = r ? r.tag : mk && mk.k === "base" ? "기준" : hol ? hol.name.replace(/\(.*\)/, "") : null;
          return (
            <span key={ds} role="gridcell" className={cls} aria-label={`${dot(ds)}${hol ? ` ${hol.name}${hol.status === "예정" ? "(예정)" : ""}` : ""}${tag ? ` ${tag}` : ""}`}>
              <b>{d.getUTCDate()}</b>
              {tag && <small>{tag}</small>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function CalendarBox({ vm, setVm, side, setSide, wide, marks, ring, info, legend }) {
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
    <section className="dcx-cal view">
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
            <Month k={k} marks={marks} ring={ring} />
          </div>
        ))}
      </div>
      <div className="dcx-legend">
        {legend.map(([k, t]) => (
          <span key={k}>
            <i className={`dcx-sw ${k}`} />
            {t}
          </span>
        ))}
      </div>
    </section>
  );
}

/** 달력 위치 — 처음 날짜·마지막 날짜가 보이게 맞춤(휴대폰은 마지막 날짜의 달을 보여 줌) */
function useMonthView(first, last, key) {
  const [vm, setVm] = useState(() => mIdx(first));
  const [side, setSide] = useState(0);
  useEffect(() => {
    const b = mIdx(first);
    const e = mIdx(last);
    if (e - b <= 1) {
      setVm(b);
      setSide(e - b);
    } else {
      setVm(e - 1);
      setSide(1);
    }
  }, [key, first, last]);
  return { vm, setVm, side, setSide };
}

/** 달별 작은 표시(휴대폰 월 전환 단추) */
function monthInfo(list) {
  const info = {};
  for (const [s0, t] of list) {
    if (!s0) continue;
    const k = mIdx(s0);
    info[k] = info[k] ? `${info[k]}·${t}` : t;
  }
  return info;
}

/** 예정 공휴일(월력요항 발표 전) 연도가 계산에 걸리면 한 줄 안내 */
function planNote(dates) {
  const ys = [...new Set(dates.filter(Boolean).map((s) => +s.slice(0, 4)))].filter((y) => HOL.coveredYears.includes(y) && !(HOL.confirmedYears || []).includes(y));
  return ys.length ? `${ys.join("·")}년 공휴일은 법정 규칙으로 산정한 예정일 — 월력요항 발표 전으로 임시공휴일 미반영` : null;
}

// ------------------------------------------------------------
// 선택(분야 → 업무 → 구분 → 기준일)
// ------------------------------------------------------------
/** (v2.86.0) 선택지 5개 이상 — 눌러서 펼친 목록에서 스크롤해 고름(휴대폰은 기본 선택 창), 4개 이하는 칩 */
export const MANY = 5;
function Choose({ label, value, onPick, items }) {
  if (items.length >= MANY)
    return (
      <select className="w-big dcx-select" aria-label={label} value={value || ""} onChange={(e) => e.target.value && onPick(e.target.value)}>
        {!value && (
          <option value="" disabled>
            {label} 선택
          </option>
        )}
        {items.map((x) => (
          <option key={x.key} value={x.key}>
            {x.label}
          </option>
        ))}
      </select>
    );
  return (
    <div className="dcx-chips" role="radiogroup" aria-label={label}>
      {items.map((x) => (
        <button key={x.key} type="button" role="radio" aria-checked={x.key === value} className={x.key === value ? "on" : ""} onClick={() => onPick(x.key)}>
          {x.label}
        </button>
      ))}
    </div>
  );
}

function Picker({ topic, setTopic, task, setTask, children }) {
  const tasks = topic ? TASKS.filter((t) => t.topic === topic) : [];
  return (
    <section className="dcx-pickers">
      <div className="dcx-step">
        <span className="dcx-step-k">분야</span>
        <Choose label="분야" value={topic} onPick={setTopic} items={TOPIC_LIST.map((t) => ({ key: t, label: t }))} />
      </div>
      {tasks.length > 0 && (
        <div className="dcx-step">
          <span className="dcx-step-k">업무</span>
          <Choose label="업무" value={task ? task.key : ""} onPick={setTask} items={tasks.map((t) => ({ key: t.key, label: t.name }))} />
        </div>
      )}
      {children}
    </section>
  );
}

/** (v2.84.0) 기준일을 넣기 전 — 결과·달력 대신 한 줄 안내 */
function Waiting({ label, what, verb = "입력" }) {
  return (
    <div className="dcx-wait" role="status">
      <b>{label}</b> {verb} 시 {what} 표시
    </div>
  );
}

function DateStep({ k, label, value, set, clear, cls = "" }) {
  return (
    <div className="dcx-step">
      <span className="dcx-step-k">{k}</span>
      <label className={`dcx-date ${cls}`.trim()}>
        <span>{label}</span>
        <input type="date" value={value} onChange={(e) => (e.target.value || clear) && set(e.target.value)} />
        <button type="button" className="dcx-today" onClick={() => set(todayKST())}>
          오늘
        </button>
        {clear && value && (
          <button type="button" className="dcx-today" onClick={() => set("")}>
            지우기
          </button>
        )}
      </label>
    </div>
  );
}

// ------------------------------------------------------------
// 결과(만료일·산정 내역) · 판정(실제 날짜 → 적합/과태료·벌금) · 근거
// ------------------------------------------------------------
function dday(deadline) {
  const n = diffDays(toD(todayKST()), toD(deadline));
  return n > 0 ? `D-${n}` : n === 0 ? "D-day" : `${-n}일 경과`;
}

function Result({ title, group, base, res, marks, dispo, note, open, setOpen }) {
  const item = group.item;
  const m = methodOf(item);
  if (!res.ok)
    return (
      <section className="dcx-res">
        <div className="dcx-warn">{res.reason}</div>
      </section>
    );
  const need = group.cases.filter((c) => c.item.status === "확인필요");
  const all = need.length === group.cases.length;
  return (
    <section className="dcx-res">
      <div className="dcx-res-k">
        <span>{title} 만료일</span>
        {need.length > 0 && <span className="dcx-b need">{all ? "확인필요" : "일부 확인필요"}</span>}
      </div>
      <div className="dcx-res-date">
        <b>{dot(res.deadline)}</b>
        <span className={`dcx-dday${res.deadline < todayKST() ? " past" : ""}`}>{dday(res.deadline)}</span>
      </div>
      <div className="dcx-res-meta">
        <span>{dot(base)} 기준</span>
        <span>{spanText(item)}</span>
        {m && <span>{m.title.split(" — ")[0]}</span>}
      </div>
      <div className="dcx-res-line">{briefLine(item, "기준일", marks)}</div>
      {dispo && (
        <div className="dcx-res-x">
          <span>처분 기준일</span> <b>{dot(dispo)}</b>
          <small> 기한이 속한 달의 말일(소방청 지침)</small>
        </div>
      )}
      <div className="dcx-calc" aria-label="산정 내역">
        <div className="dcx-calc-h">산정 내역</div>
        <ol className="dcx-steps">
          {res.steps.map((x, i) => (
            <li key={i}>{tidy(x, item.lawKey)}</li>
          ))}
        </ol>
      </div>
      {all && <div className="dcx-warn sm">확인필요 항목 — 확정 기한으로 사용 금지</div>}
      {note && <div className="dcx-res-note">{note}</div>}
      <button type="button" className="dcx-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "근거 접기 ▴" : "근거·참고 보기 ▾"}
      </button>
      {open && <Detail group={group} res={res} />}
    </section>
  );
}

function Detail({ group, res }) {
  const item = group.item;
  const cases = group.cases;
  const eff = effective(item, null);
  const m = methodOf(item);
  const prins = relatedPrinciples(item, eff, DATA.principles, DATA.fines);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  const multi = cases.length > 1;
  // 제재 — 항목마다(같은 문구는 한 번), 행정처분은 따로 접기
  const sanc = [];
  const seen = new Set();
  for (const c of cases) {
    const s = SANCTION[c.id];
    const lines = [...(s && s.kind ? s.lines : []), ...(c.item.fineIds || []).map((id) => FINES.get(id)).filter((f) => f && f.kind === "과태료").map((f) => `${fineLabel(f)} · ${fineAmountText(f) || "금액 원문 확인"}${f.status === "확인필요" ? " (확인필요)" : ""}`)];
    for (const l of lines) {
      if (seen.has(l)) continue;
      seen.add(l);
      sanc.push(l);
    }
  }
  const disp = [...new Set(cases.flatMap((c) => c.item.fineIds || []))].map((id) => FINES.get(id)).filter((f) => f && f.kind === "행정처분");
  const need = cases.filter((c) => c.item.status === "확인필요");
  const issues = need.flatMap((c) => (c.item.issues || []).map((x) => (multi ? `${caseName(c)}: ${x.detail}` : x.detail)));
  const warns = [...(res.warnings || []), ...issues].filter(Boolean);
  const guides = guideLines(cases).filter((g) => g !== ARRIVAL);
  return (
    <div className="dcx-detail">
      {multi && (
        <div className="dcx-dsec">
          <div className="dcx-dh">이 화면의 업무({cases.length}건, 모두 {spanText(item)})</div>
          <ul className="dcx-rules">
            {cases.map((c) => (
              <li key={c.id}>
                {caseName(c)}
                {c.item.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {warns.length > 0 && (
        <div className="dcx-warn sm">
          {warns.map((w, i) => (
            <div key={i}>{tidy(w, item.lawKey)}</div>
          ))}
        </div>
      )}
      <div className="dcx-dsec">
        <div className="dcx-dh">근거 조문</div>
        {multi ? (
          cases.map((c) => (
            <div key={c.id} className="dcx-kv">
              <b>{caseName(c)}</b> {prettyRef(c.item.basis, c.item.lawKey)}
              {c.item.url && (
                <>
                  {" "}
                  <a className="dcx-link" href={c.item.url} target="_blank" rel="noopener noreferrer">
                    원문 ↗
                  </a>
                </>
              )}
            </div>
          ))
        ) : (
          <>
            <div className="dcx-kv">{prettyRef(item.basis, item.lawKey)}</div>
            {item.sourceQuote && <div className="dcx-q">{prettyRef(item.sourceQuote, item.lawKey)}</div>}
            {item.url && (
              <a className="dcx-link" href={item.url} target="_blank" rel="noopener noreferrer">
                법령 원문 ↗
              </a>
            )}
          </>
        )}
      </div>
      {m && (
        <div className="dcx-dsec">
          <div className="dcx-dh">계산 방식 — {m.title}</div>
          <ul className="dcx-rules">
            {m.rules.map((r) => (item.noHolidayExt && r.startsWith("말일이 토요일") ? "말일이 토요일·공휴일이어도 연장하지 않음(운영기준 — 민법 방식과 다름)" : r)).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div className="dcx-mini">근거: {m.basis}</div>
        </div>
      )}
      {sanc.length > 0 && (
        <div className="dcx-dsec">
          <div className="dcx-dh">제재</div>
          {sanc.map((l) => (
            <div key={l} className="dcx-kv">
              {l}
            </div>
          ))}
        </div>
      )}
      {guides.length > 0 && (
        <div className="dcx-dsec">
          <div className="dcx-dh">참고</div>
          <ul className="dcx-rules">
            {guides.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      )}
      {disp.length > 0 && (
        <details className="dcx-fold">
          <summary>
            <b>관련 행정처분</b> <span className="dcx-cnt">{disp.length}건</span>
          </summary>
          {disp.map((f) => (
            <div key={f.id} className="dcx-int">
              <div className="dcx-q">{prettyRef(String(f.violation || "").replace(/^"|"$/g, ""), f.lawKey)}</div>
              <div className="dcx-mini">
                1차 {f.raw.first || "-"} · 2차 {f.raw.second || "-"} · 3차 {f.raw.third || "-"}
              </div>
            </div>
          ))}
        </details>
      )}
      {ints.length > 0 && <Interps ints={ints} />}
    </div>
  );
}

/** 관련 해석례·판례 */
function Interps({ ints }) {
  return (
    <details className="dcx-fold hl">
      <summary>
        <b>관련 해석례·판례</b> <span className="dcx-cnt">{ints.length}건</span>
      </summary>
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

/** 늦었을 때 제재 — 지연기간 과태료는 금액까지, 그 밖의 과태료는 금액표, 벌금은 문구 */
function LateSanction({ v, group, base }) {
  const s = SANCTION[group.item.id];
  const none = group.cases.filter((c) => !(SANCTION[c.id] && SANCTION[c.id].kind));
  if (!v.kind) {
    const txt = group.cases.map((c) => c.item.sanction || "").find((t) => /예고안|미공포/.test(t));
    return <div className="dcx-kv sm">{txt || "자료에 제재 조항 없음 — 확인필요"}</div>;
  }
  return (
    <>
      {v.kind === "벌금" && (
        <>
          <div className="dcx-pen-big">벌금 — {v.headline || "벌금"}</div>
          {s.lines.slice(0, 1).map((l) => (
            <div key={l} className="dcx-kv sm">
              {l}
            </div>
          ))}
        </>
      )}
      {v.fines.map(({ fine, delay, text }) =>
        delay ? (
          <div key={fine.id} className="dcx-delay">
            <div className="dcx-delay-r">
              <span className="dcx-kpi">
                <em>{fine.measure === "elapsedFromStart" ? "기준일부터 경과" : "지연"}</em>
                <b>{delay.delayDays}일</b>
              </span>
              <span className="dcx-kpi">
                <em>구간</em>
                <b>{delay.label}</b>
              </span>
              <span className="dcx-kpi amt">
                <em>과태료</em>
                <b>{delay.amount}만원</b>
              </span>
            </div>
            <TierTable fine={fine} hit={delay.label} />
            {fine.status === "확인필요" && <div className="dcx-warn sm">{tidy(fine.statusNote || "과태료 산정 방법 확인필요", fine.lawKey)}</div>}
          </div>
        ) : (
          <div key={fine.id} className="dcx-pen-big">
            과태료 {text || "금액 원문 확인"}
            {fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
          </div>
        )
      )}
      {none.length > 0 && <div className="dcx-mini">{none.map(caseName).join(" · ")}: 자료에 제재 조항 없음(확인필요)</div>}
    </>
  );
}

/** 판정 — 실제 날짜를 넣었을 때만 */
function Judge({ group, base, res, actual, setActual, openNext }) {
  const arrival = group.cases.some((c) => needsArrival(c.item));
  const grace = group.cases.every((c) => MONTH_END.has(c.id));
  const v = actual && res.ok ? verdict({ base, deadline: res.deadline, actual, s: SANCTION[group.item.id], grace }) : null;
  const nextItem = group.next ? LIST.find((i) => i.id === group.next) : null;
  return (
    <section className={`dcx-judge${v ? ` ${v.state}` : ""}`} id="dcx-judge">
      <label className="dcx-date act">
        <span>{group.act}</span>
        <input type="date" value={actual} onChange={(e) => setActual(e.target.value)} />
        {actual && (
          <button type="button" className="dcx-today" onClick={() => setActual("")}>
            지우기
          </button>
        )}
      </label>
      {arrival && <div className="dcx-mini">우편은 접수기관 도달일 기준</div>}
      {!v && <div className="dcx-mini">입력 시 기한 준수 여부 판정</div>}
      {v && v.state === "ok" && (
        <div className="dcx-verdict ok">
          <b>적합 — 기한 내</b>
          <span>{v.early > 0 ? `만료일 ${v.early}일 전` : "만료일 당일"}</span>
        </div>
      )}
      {v && v.state === "grace" && (
        <div className="dcx-verdict grace">
          <b>법정 기한 {v.days}일 경과</b>
          <span>처분 기준일 {md(v.dispo)} 전 — 과태료·행정처분 대상 아님(소방청 지침)</span>
        </div>
      )}
      {v && v.state === "late" && (
        <>
          <div className="dcx-verdict late">
            <b>기한 경과 {v.days}일</b>
            <span>{v.kind ? `${v.kind} 대상` : "제재 확인필요"}</span>
          </div>
          <LateSanction v={v} group={group} base={base} />
        </>
      )}
      {nextItem && res.ok && (
        <button type="button" className="dcx-link-btn" onClick={() => openNext(nextItem.id, actual || res.deadline)}>
          이어서 {nextItem.dispName.replace(/^소방안전관리자·보조자 /, "")} 기한({md(actual || res.deadline)}부터) →
        </button>
      )}
    </section>
  );
}

// ------------------------------------------------------------
// 계산기 화면
// ------------------------------------------------------------
function DeadlineCalc({ task, st, set, wide, openCase, pick }) {
  const many = task.groups.length > 1;
  const needGi = many && st.gi == null;
  const g = task.groups[needGi ? 0 : Math.min(st.gi || 0, task.groups.length - 1)];
  const item = g.item;
  const title = groupTitle(task, g);
  const has = !needGi && !!st.base;
  const base = st.base || todayKST();
  const eff = effective(item, null);
  const act = st.actual;

  const { res, marks } = useMemo(() => {
    let r;
    try {
      r = calcItem(item, { base }, cal);
    } catch (e) {
      r = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    return { res: r, marks: r.ok ? dayMarks(eff, { base, amount: eff.amount, unit: eff.unit }, r, cal) : new Map() };
  }, [item, base, eff]);
  const dispo = g.cases.every((c) => MONTH_END.has(c.id)) && res.ok ? monthEnd(res.deadline) : null;
  const late = !!(act && res.ok && act > res.deadline);

  // 달력 표시 — 만료일 · 처분 기준일 · 실제 날짜(넘겼으면 만료일 다음 날부터 적색)
  const { allMarks, ring } = useMemo(() => {
    const mm = new Map(marks);
    const rg = {};
    if (res.ok) rg[res.deadline] = { cls: "dl", tag: "만료" };
    if (dispo && !rg[dispo]) rg[dispo] = { cls: "dl2", tag: "처분" };
    if (act && res.ok) {
      if (act > res.deadline) for (let d = addDays(toD(res.deadline), 1); fmt(d) < act; d = addDays(d, 1)) if (!rg[fmt(d)]) mm.set(fmt(d), { k: "over" });
      rg[act] = act > res.deadline ? { cls: "act", tag: g.tag } : { cls: "act ok", tag: g.tag };
    }
    return { allMarks: mm, ring: rg };
  }, [marks, res, act, dispo, g.tag]);

  const ends = [res.ok ? res.deadline : base, act, dispo].filter(Boolean).sort();
  const first = act && act < base ? act : base;
  const view = useMonthView(first, ends[ends.length - 1], `${task.key}|${g.id}`);
  const info = monthInfo([
    [base, "기준"],
    [res.ok && res.deadline, "만료"],
    [act, g.tag],
  ]);
  const legend = [...LEGEND, ...(dispo ? [["dl2", "처분 기준일"]] : []), ...(act ? (late ? [["over", "기한 경과"], ["act", g.act.replace(/^실제 /, "")]] : [["act ok", g.act.replace(/^실제 /, "")]]) : [])];
  const note = planNote([base, res.ok && res.deadline, act]);
  return (
    <div className={`dcx-main${wide ? " wide" : ""}`}>
      <Picker {...pick}>
        {many && (
          <div className="dcx-step">
            <span className="dcx-step-k">구분</span>
            <div className="dcx-opts" role="radiogroup" aria-label="구분">
              {task.groups.map((x, k) => (
                <button key={x.id} type="button" role="radio" aria-checked={k === st.gi} className={`dcx-opt${k === st.gi ? " on" : ""}`} onClick={() => set({ gi: k })}>
                  <b>{x.label}</b>
                  <em>{spanText(x.item)}</em>
                </button>
              ))}
            </div>
          </div>
        )}
        {!needGi && <DateStep k="날짜" label="기준일" value={st.base} set={(b) => set({ base: b })} />}
      </Picker>
      {has ? (
        <>
          <div className="dcx-panel">
            <Result title={title} group={g} base={base} res={res} marks={marks} dispo={dispo} note={note} open={st.open} setOpen={(o) => set({ open: o })} />
            {res.ok && <Judge group={g} base={base} res={res} actual={act} setActual={(a) => set({ actual: a })} openNext={(id, b) => openCase(id, b)} />}
          </div>
          {res.ok && <CalendarBox {...view} wide={wide} marks={allMarks} ring={ring} info={info} legend={legend} />}
        </>
      ) : needGi ? (
        <Waiting label="구분" verb="선택" what="다음 단계" />
      ) : (
        <Waiting label="기준일" what="만료일·산정 내역" />
      )}
    </div>
  );
}

function Calculator({ st, set, wide, openCase }) {
  const task = TASKS.find((t) => t.key === st.task) || null;
  const topic = task ? task.topic : st.topic;
  const pick = {
    topic,
    setTopic: (t) => set({ topic: t, task: "", gi: null }),
    task,
    setTask: (k) => set({ task: k, gi: null }),
  };
  // (v2.86.1) 아무것도 고르지 않은 채 시작 — 분야·업무를 고르기 전에는 선택 칸만
  if (!task)
    return (
      <div className={`dcx-main${wide ? " wide" : ""}`}>
        <Picker {...pick} />
        <Waiting label={topic ? "업무" : "분야"} verb="선택" what="다음 단계" />
      </div>
    );
  return <DeadlineCalc key={task.key} task={task} st={st} set={set} wide={wide} openCase={openCase} pick={pick} />;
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
      <div className="dcx-mini">초록 = 산입·연장 · 빨강 = 불산입·연장 없음</div>
    </section>
  );
}

const CMP = [
  ["MB", "민법 방식", "초일 불산입 · 휴일 산입 · 말일 휴일 연장"],
  ["SP_23③", "근무일 계산", "초일 불산입 · 휴일 불산입"],
  ["HJ", "초일 산입", "당일 기산 · 말일 휴일 연장 없음"],
];

/** 같은 날·같은 기간을 방식별로 — 만료일이 어떻게 달라지는지 띠로 */
// (v2.86.2) 기준일·기간 칸은 비워 두고 예시 값은 회색 글씨로 — 비어 있는 동안은 예시 값으로 띠·표를 흐리게 보여 줌
const CMP_EX = { base: "2027-01-29", n: "10", label: "2027. 1. 29." };

function CompareTool() {
  const [baseIn, setBase] = useState("");
  const [nIn, setN] = useState("");
  const example = !baseIn || !(parseInt(nIn, 10) > 0);
  const base = baseIn || CMP_EX.base;
  const n = parseInt(nIn, 10) > 0 ? nIn : CMP_EX.n;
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
    <section className={`dcx-card dcx-cmp-card${example ? " ex" : ""}`}>
      <div className="dcx-ct">방식 비교 도구</div>
      <div className="dcx-mini">같은 기준일·같은 기간이라도 방식에 따라 만료일이 달라짐</div>
      <div className="dcx-cmp-in">
        {/* (v2.38.20) 빈 칸 표시는 is-blank — 앱 공통 .empty(점선 상자·큰 여백)와 이름이 겹쳐 기준일 칸만 상자 안으로 밀렸음 */}
        <label className="dcx-cmp-f">
          <span>기준일</span>
          <span className={`dcx-ph-wrap${baseIn ? "" : " is-blank"}`}>
            <input type="date" value={baseIn} aria-label="기준일" onChange={(e) => setBase(e.target.value)} />
            {!baseIn && <span className="dcx-ph" aria-hidden="true">{CMP_EX.label}</span>}
          </span>
        </label>
        <label className="dcx-cmp-f">
          <span>기간(일)</span>
          <input type="number" inputMode="numeric" min="1" max="60" value={nIn} placeholder={CMP_EX.n} aria-label="기간(일)" onChange={(e) => setN(e.target.value)} />
        </label>
      </div>
      {example && (
        <div className="dcx-ex-note" role="status">
          예시 {CMP_EX.label} · {CMP_EX.n}일로 본 결과 — 기준일과 기간을 넣으면 바뀜
        </div>
      )}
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
                {r.res.ok && first && r.res.deadline !== first && <small> 민법 방식 대비 {Math.abs(diffDays(toD(first), toD(r.res.deadline)))}일 {r.res.deadline > first ? "연장" : "단축"}</small>}
              </td>
              <td className="dcx-mini">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** 과태료 지연기간 — 원칙 표(계산은 「기한 산정」에서 실제 날짜를 넣으면 바로) */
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
      <div className="dcx-dh">유형 {DELAYS.length}개 — 누르면 그 업무의 「기한 산정」으로</div>
      <div className="dcx-dlist">
        {DELAYS.map((d) => (
          <button key={d.fine.id} type="button" className="dcx-dbtn" onClick={() => open(d.items[0].id)}>
            {d.name}
            {d.fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
          </button>
        ))}
      </div>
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
  ["calc", "기한 산정"],
  ["rule", "계산 원칙"],
];

/** 공휴일 반영 범위 — 확정 연도·예정 연도 */
function holText() {
  const conf = HOL.confirmedYears || HOL.coveredYears;
  const plan = HOL.coveredYears.filter((y) => !conf.includes(y));
  const span = (ys) => (ys.length > 2 ? `${ys[0]}~${ys[ys.length - 1]}` : ys.join("·"));
  return `공휴일: ${span(conf)}년 확정${plan.length ? `, ${span(plan)}년 예정(법정 규칙 산정·임시공휴일 미반영)` : ""} · 그 밖의 연도는 토·일만 반영`;
}

export default function DateCalc() {
  const [view, setView] = useState("calc");
  // (v2.84.0) 기준일은 비운 채 시작 · (v2.86.1) 분야·업무·구분도 고르지 않은 채 시작
  const init = () => ({ topic: "", task: "", gi: null, base: "", actual: "", open: false });
  const [st, setSt] = useState(init);
  const wide = useWide();
  const set = (p) =>
    setSt((s) => {
      const n = { ...s, ...p };
      // 업무·구분이 바뀌면 실제 날짜는 비움(만료일이 달라짐), 근거는 접음
      if (p.topic !== undefined || p.task !== undefined || p.gi !== undefined) {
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
  /** 업무 열기(원칙 화면·이어지는 기한에서) — base를 주면 그 날을 기준일로 */
  const openCase = (id, base) => {
    const f = findCase(TASKS, id);
    if (!f) return;
    setSt((s) => ({ ...s, topic: f.task.topic, task: f.task.key, gi: f.index, base: base || s.base, actual: "", open: false }));
    setView("calc");
    window.scrollTo(0, 0);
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
      {view === "rule" ? <Principles open={(id) => openCase(id)} /> : <Calculator st={st} set={set} wide={wide} openCase={openCase} />}
      <div className="dc-foot">
        {holText()} · 자료 기준 {DATA.meta.builtAt} · 업무 {TASKS.length}개·기한 {LIST.length}건
      </div>
    </div>
  );
}
