import { useEffect, useMemo, useRef, useState } from "react";
import DATA from "../law/data/dateCalcData.json";
import DateInput from "./DateInput";
import CalcShare from "./CalcShare";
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
  QUIET_TOPICS,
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
/** (v2.86.0) 선택지 5개 이상 — 눌러서 펼친 목록에서 고름, 4개 이하는 칩
 *  (v2.38.33) 휴대폰 기본 선택 창(<select>) 대신 앱 안에서 펼치는 목록 — 휴대폰에서 맨 처음 고른 분야가 반영되지 않던 문제(두 번째부터 됨).
 *   v2.38.32의 빈 항목 수정으로도 남아, 기본 선택 창을 쓰지 않고 누르면 바로 고르는 단추 목록으로 바꿈(고르면 접힘, 바깥을 누르면 접힘) */
export const MANY = 5;
function DropList({ label, value, onPick, items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", off, true);
    return () => document.removeEventListener("pointerdown", off, true);
  }, [open]);
  const cur = items.find((x) => x.key === value);
  return (
    <div className="dcx-dd" ref={ref}>
      <button type="button" className={`dcx-dd-btn${cur ? "" : " blank"}`} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        <span>{cur ? cur.label : `${label} 선택`}</span>
        <i aria-hidden="true">{open ? "▴" : "▾"}</i>
      </button>
      {open && (
        <div className="dcx-dd-list" role="listbox" aria-label={label}>
          {items.map((x) => (
            <button
              key={x.key}
              type="button"
              role="option"
              aria-selected={x.key === value}
              className={x.key === value ? "on" : ""}
              onClick={() => {
                setOpen(false);
                if (x.key !== value) onPick(x.key);
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Choose({ label, value, onPick, items }) {
  if (items.length >= MANY) return <DropList label={label} value={value} onPick={onPick} items={items} />;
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

/** (v2.38.32) 날짜 칸 하나 — 이름은 칸 위, 칸들은 옆으로 나란히(.dcx-dates) */
function DateField({ label, value, set, clear, hint }) {
  // (v2.38.42) 휴대폰 기본 날짜 창 대신 앱 안 달력 + 직접 입력(DateInput) — 기본 창은 첫 「확인」이 반영 안 됐음(v2.38.41로도 안 고쳐짐)
  const pick = (v) => {
    if (v !== value && (v || clear)) set(v);
  };
  return (
    <div className="dcx-df">
      <span className="dcx-df-k">{label}</span>
      <DateInput label={label} value={value} onChange={pick} />
      <div className="dcx-df-b">
        <button type="button" className="dcx-today" onClick={() => set(todayKST())}>
          오늘
        </button>
        {clear && value && (
          <button type="button" className="dcx-today" onClick={() => set("")}>
            지우기
          </button>
        )}
      </div>
      {hint && <div className="dcx-hint">{hint}</div>}
    </div>
  );
}

// ------------------------------------------------------------
// 결과(단계마다 만료일·산정 내역) · 판정(실제 날짜 → 적합/과태료·벌금) · 근거
// ------------------------------------------------------------
function dday(deadline) {
  const n = diffDays(toD(todayKST()), toD(deadline));
  return n > 0 ? `D-${n}` : n === 0 ? "D-day" : `${-n}일 경과`;
}
/** 확인필요 문구 빼기(소방안전관리자 분야) */
const unNeed = (s) => s.replace(/\s*[—-]\s*확인\s?필요/g, "").replace(/\s*\(확인\s?필요\)/g, "").replace(/,\s*확인\s?필요/g, "");

function Result({ title, stage, from, base, res, marks, dispo, note, open, setOpen, quiet }) {
  const item = stage.item;
  const m = methodOf(item);
  if (!res.ok)
    return (
      <section className="dcx-res">
        <div className="dcx-warn">{res.reason}</div>
      </section>
    );
  const need = quiet ? [] : stage.cases.filter((c) => c.item.status === "확인필요");
  const all = need.length > 0 && need.length === stage.cases.length;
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
        <span>
          {from} {dot(base)} 기준
        </span>
        <span>{spanText(item)}</span>
        {m && <span>{m.title.split(" — ")[0]}</span>}
      </div>
      <div className="dcx-res-line">{briefLine(item, from, marks)}</div>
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
            <li key={i}>{quiet ? unNeed(tidy(x, item.lawKey)) : tidy(x, item.lawKey)}</li>
          ))}
        </ol>
      </div>
      {all && <div className="dcx-warn sm">확인필요 항목 — 확정 기한으로 사용 금지</div>}
      {note && <div className="dcx-res-note">{note}</div>}
      <button type="button" className="dcx-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "근거 접기 ▴" : "근거·참고 보기 ▾"}
      </button>
      {open && <Detail group={stage} res={res} quiet={quiet} />}
    </section>
  );
}

function Detail({ group, res, quiet }) {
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
    const lines = [...(s && s.kind ? s.lines : []), ...(c.item.fineIds || []).map((id) => FINES.get(id)).filter((f) => f && f.kind === "과태료").map((f) => `${fineLabel(f)} · ${fineAmountText(f) || "금액 원문 확인"}${!quiet && f.status === "확인필요" ? " (확인필요)" : ""}`)];
    for (const l of lines) {
      if (seen.has(l)) continue;
      seen.add(l);
      sanc.push(l);
    }
  }
  const disp = [...new Set(cases.flatMap((c) => c.item.fineIds || []))].map((id) => FINES.get(id)).filter((f) => f && f.kind === "행정처분");
  const need = quiet ? [] : cases.filter((c) => c.item.status === "확인필요");
  const issues = need.flatMap((c) => (c.item.issues || []).map((x) => (multi ? `${caseName(c)}: ${x.detail}` : x.detail)));
  const warns = [...(res.warnings || []), ...issues].filter(Boolean).filter((w) => !quiet || !/확인필요|확인 필요/.test(w));
  const guides = guideLines(cases).filter((g) => g !== ARRIVAL && (!quiet || !/확인필요|확인 필요/.test(g)));
  return (
    <div className="dcx-detail">
      {multi && (
        <div className="dcx-dsec">
          <div className="dcx-dh">이 화면의 업무({cases.length}건, 모두 {spanText(item)})</div>
          <ul className="dcx-rules">
            {cases.map((c) => (
              <li key={c.id}>
                {caseName(c)}
                {!quiet && c.item.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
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
      {ints.length > 0 && <Interps ints={ints} quiet={quiet} />}
    </div>
  );
}

/** 관련 해석례·판례 */

function Interps({ ints, quiet }) {
  const q = (t) => (quiet && t ? unNeed(t) : t);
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
          <div className="dcx-q">{q(x.summary)}</div>
          {x.calcImpact && <div className="dcx-mini">산정 영향: {q(x.calcImpact)}</div>}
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

/** 늦었을 때 제재 — 지연기간 과태료는 금액까지, 그 밖의 과태료는 금액표, 벌금은 문구 */
function LateSanction({ v, stage, quiet }) {
  const s = SANCTION[stage.item.id];
  const none = stage.cases.filter((c) => !(SANCTION[c.id] && SANCTION[c.id].kind));
  if (!v.kind) {
    const txt = stage.cases.map((c) => c.item.sanction || "").find((t) => /예고안|미공포/.test(t));
    return <div className="dcx-kv sm">{txt || (quiet ? "자료에 제재 조항 없음" : "자료에 제재 조항 없음 — 확인필요")}</div>;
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
            {!quiet && fine.status === "확인필요" && <div className="dcx-warn sm">{tidy(fine.statusNote || "과태료 산정 방법 확인필요", fine.lawKey)}</div>}
          </div>
        ) : (
          <div key={fine.id} className="dcx-pen-big">
            과태료 {text || "금액 원문 확인"}
            {!quiet && fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
          </div>
        )
      )}
      {none.length > 0 && (
        <div className="dcx-mini">
          {none.map(caseName).join(" · ")}: 자료에 제재 조항 없음{quiet ? "" : "(확인필요)"}
        </div>
      )}
    </>
  );
}

/** 판정 — 그 단계의 실제 날짜를 넣었을 때만 */
function Judge({ stage, base, res, actual, quiet }) {
  const grace = stage.cases.every((c) => MONTH_END.has(c.id));
  const v = verdict({ base, deadline: res.deadline, actual, s: SANCTION[stage.item.id], grace });
  return (
    <section className={`dcx-judge ${v.state}`}>
      <div className="dcx-judge-k">
        {stage.act} {dot(actual)}
      </div>
      {v.state === "ok" && (
        <div className="dcx-verdict ok">
          <b>적합 — 기한 내</b>
          <span>{v.early > 0 ? `만료일 ${v.early}일 전` : "만료일 당일"}</span>
        </div>
      )}
      {v.state === "grace" && (
        <div className="dcx-verdict grace">
          <b>법정 기한 {v.days}일 경과</b>
          <span>처분 기준일 {md(v.dispo)} 전 — 과태료·행정처분 대상 아님(소방청 지침)</span>
        </div>
      )}
      {v.state === "late" && (
        <>
          <div className="dcx-verdict late">
            <b>기한 경과 {v.days}일</b>
            <span>{v.kind ? `${v.kind} 대상` : quiet ? "제재 조항 없음" : "제재 확인필요"}</span>
          </div>
          <LateSanction v={v} stage={stage} quiet={quiet} />
        </>
      )}
    </section>
  );
}


/** (v2.38.43) 결과서(미리보기·PDF 저장·공유하기) 내용 — 화면에 보이는 단계별 만료일·산정 내역·판정·근거를 그대로 옮김 */
function judgeText(stage, r, quiet) {
  const grace = stage.cases.every((c) => MONTH_END.has(c.id));
  const v = verdict({ base: r.from, deadline: r.res.deadline, actual: r.actual, s: SANCTION[stage.item.id], grace });
  if (v.state === "ok") return { tone: "ok", text: `적합 — 기한 내(${v.early > 0 ? `만료일 ${v.early}일 전` : "만료일 당일"})` };
  if (v.state === "grace") return { tone: "warn", text: `법정 기한 ${v.days}일 경과 — 처분 기준일 ${dot(v.dispo)} 전이라 과태료·행정처분 대상 아님(소방청 지침)` };
  const pen = [];
  if (v.kind === "벌금") pen.push(`벌금 — ${v.headline || "벌금"}`);
  v.fines.forEach(({ fine, delay, text }) => pen.push(delay ? `과태료 ${delay.amount}만원(${fine.measure === "elapsedFromStart" ? "기준일부터 경과" : "지연"} ${delay.delayDays}일 · 구간 ${delay.label})` : `과태료 ${text || "금액 원문 확인"}`));
  return { tone: "bad", text: `기한 경과 ${v.days}일 — ${pen.length ? pen.join(" / ") : v.kind ? `${v.kind} 대상` : quiet ? "제재 조항 없음" : "제재 확인필요"}` };
}
export function dateReport({ task, g, runs, base, quiet }) {
  const ok = runs.filter((r) => r.res.ok);
  if (!ok.length) return null;
  const head = ok[0];
  const judged = ok.filter((r) => r.actual).map((r) => ({ r, j: judgeText(r.stage, r, quiet) }));
  const bad = judged.some((x) => x.j.tone === "bad");
  const m0 = methodOf(head.stage.item);
  const blocks = [];
  ok.forEach((r, n) => {
    const item = r.stage.item;
    const m = methodOf(item);
    const kv = [
      [`${r.fromLabel}`, dot(r.from)],
      ["기간 · 계산 방식", `${spanText(item)}${m ? ` · ${m.title.split(" — ")[0]}` : ""}`],
      ["만료일", `${dot(r.res.deadline)} (${dday(r.res.deadline)}, 작성일 기준)`],
    ];
    if (r.dispo) kv.push(["처분 기준일", `${dot(r.dispo)} — 기한이 속한 달의 말일(소방청 지침)`]);
    if (r.actual) {
      const j = judgeText(r.stage, r, quiet);
      kv.push([r.stage.act, dot(r.actual)], ["판정", j.text]);
    }
    const t = groupTitle(task, g, r.stage);
    blocks.push({ h: `${ok.length > 1 ? `${n + 1}단계 · ` : ""}${t}`, kv });
    blocks.push({ h: `${ok.length > 1 ? `${n + 1}단계 ` : ""}산정 내역`, steps: r.res.steps.map((x) => (quiet ? unNeed(tidy(x, item.lawKey)) : tidy(x, item.lawKey))) });
  });
  const basis = [];
  const seen = new Set();
  const add = (x) => x && !seen.has(x) && (seen.add(x), basis.push(x));
  ok.forEach((r) => {
    const q = (t) => (quiet ? unNeed(t) : t);
    r.stage.cases.forEach((c) => add(q(`${r.stage.cases.length > 1 ? `${caseName(c)}: ` : ""}${prettyRef(c.item.basis, c.item.lawKey)}`)));
    const m = methodOf(r.stage.item);
    if (m) add(`계산 방식 — ${m.title}${m.basis ? ` (${m.basis})` : ""}`);
    r.stage.cases.forEach((c) => {
      const s = SANCTION[c.id];
      if (s && s.kind) (s.lines || []).forEach((l) => add(q(`제재: ${l}`)));
      (c.item.fineIds || [])
        .map((id) => FINES.get(id))
        .filter((f) => f && f.kind === "과태료")
        .forEach((f) => add(q(`제재: ${fineLabel(f)} · ${fineAmountText(f) || "금액 원문 확인"}`)));
    });
  });
  const need = !quiet && ok.some((r) => r.stage.cases.some((c) => c.item.status === "확인필요"));
  return {
    kind: "민원 기한 산정",
    title: "민원 처리기한 산정 결과서",
    sub: `${task.topic} · ${task.name}${task.groups.length > 1 && g.label ? ` · ${g.label}` : ""}`,
    result: {
      label: `${groupTitle(task, g, head.stage)} 만료일`,
      value: dot(head.res.deadline),
      tone: bad ? "bad" : judged.length && judged.every((x) => x.j.tone === "ok") ? "ok" : "",
      note: `${head.fromLabel} ${dot(head.from)}부터 ${spanText(head.stage.item)}${judged.length ? ` · ${judged.map((x) => x.j.text.split(" — ")[0]).join(" / ")}` : ""}`,
    },
    kpis: [
      ["기준일", dot(base)],
      ["기간", spanText(head.stage.item)],
      ["계산 방식", m0 ? m0.title.split(" — ")[0] : "—"],
      ok.length > 1 ? ["마지막 단계 만료일", dot(ok[ok.length - 1].res.deadline)] : head.dispo ? ["처분 기준일", dot(head.dispo)] : ["남은 기간", dday(head.res.deadline)],
    ],
    blocks,
    basis,
    warn: `${need ? "확인필요 항목이 포함되어 있습니다 — 확정 기한으로 사용하지 마십시오. " : ""}민원 날짜계산기는 검증 중인 참고용 도구로 법적 근거로 사용할 수 없습니다. 공휴일(임시공휴일 제외)·근거 데이터 기준이며 최종 기한은 법령 원문·질의회신으로 확인하십시오.`,
  };
}

// ------------------------------------------------------------
// 계산기 화면 — 기준일 → 단계마다 실제 날짜(선임일·신고일 …)
// ------------------------------------------------------------
/** 단계 차례로 — 첫 단계는 기준일부터, 다음 단계는 앞 단계 실제 날짜부터(없으면 거기서 멈춤) */
function runStages(stages, base, acts) {
  const out = [];
  let from = base;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (i > 0) from = acts[i - 1] || "";
    if (!from) break;
    const eff = effective(s.item, null);
    let res;
    try {
      res = calcItem(s.item, { base: from }, cal);
    } catch (e) {
      res = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    const marks = res.ok ? dayMarks(eff, { base: from, amount: eff.amount, unit: eff.unit }, res, cal) : new Map();
    const dispo = res.ok && s.cases.every((c) => MONTH_END.has(c.id)) ? monthEnd(res.deadline) : null;
    out.push({ i, stage: s, from, fromLabel: i ? stages[i - 1].act : "기준일", res, marks, dispo, actual: acts[i] || "" });
    if (!res.ok) break;
  }
  return out;
}

function DeadlineCalc({ task, st, set, wide, pick }) {
  const many = task.groups.length > 1;
  const needGi = many && st.gi == null;
  const g = task.groups[needGi ? 0 : Math.min(st.gi || 0, task.groups.length - 1)];
  const stages = g.stages;
  const quiet = QUIET_TOPICS.has(task.topic);
  const has = !needGi && !!st.base;
  const acts = st.acts;
  const runs = useMemo(() => (has ? runStages(stages, st.base, acts) : []), [has, stages, st.base, acts]);
  const setAct = (i, v) => {
    const a = stages.map((_, k) => acts[k] || "");
    a[i] = v;
    set({ acts: a });
  };
  const pending = has && runs.length < stages.length && runs.every((r) => r.res.ok) ? stages[runs.length] : null;

  // 달력 — 첫 단계 산입·만료, 다음 단계 만료일, 실제 날짜(넘겼으면 만료일 다음 날부터 적색)
  const { allMarks, ring, dates } = useMemo(() => {
    const mm = new Map(runs[0] ? runs[0].marks : []);
    const rg = {};
    const ds = [];
    for (const r of runs) {
      if (!r.res.ok) continue;
      ds.push(r.from, r.res.deadline);
      if (!rg[r.res.deadline]) rg[r.res.deadline] = { cls: r.i === 0 ? "dl" : "dl2", tag: "만료" };
      if (r.dispo && !rg[r.dispo]) rg[r.dispo] = { cls: "dl2", tag: "처분" };
      if (r.dispo) ds.push(r.dispo);
    }
    for (const r of runs) {
      if (!r.res.ok || !r.actual) continue;
      ds.push(r.actual);
      if (r.actual > r.res.deadline) for (let d = addDays(toD(r.res.deadline), 1); fmt(d) < r.actual; d = addDays(d, 1)) if (!rg[fmt(d)]) mm.set(fmt(d), { k: "over" });
      rg[r.actual] = { cls: r.actual > r.res.deadline ? "act" : "act ok", tag: r.stage.tag };
    }
    return { allMarks: mm, ring: rg, dates: ds.sort() };
  }, [runs]);
  const first = dates[0] || st.base || todayKST();
  const last = dates[dates.length - 1] || first;
  const view = useMonthView(first, last, `${task.key}|${g.id}`);
  const info = monthInfo([[st.base, "기준"], ...runs.filter((r) => r.res.ok).map((r) => [r.res.deadline, "만료"]), ...runs.filter((r) => r.actual).map((r) => [r.actual, r.stage.tag])]);
  const late = runs.some((r) => r.res.ok && r.actual && r.actual > r.res.deadline);
  const okAct = runs.some((r) => r.res.ok && r.actual && r.actual <= r.res.deadline);
  const legend = [
    ...LEGEND,
    ...(runs.length > 1 ? [["dl2", "다음 단계 만료일"]] : runs.some((r) => r.dispo) ? [["dl2", "처분 기준일"]] : []),
    ...(late ? [["over", "기한 경과"], ["act", "기한 넘긴 날짜"]] : []),
    ...(okAct ? [["act ok", "기한 내 날짜"]] : []),
  ];
  const note = planNote([st.base, ...dates]);
  const arrival = (s) => s.cases.some((c) => needsArrival(c.item));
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
                  <em>{x.stages.map((s) => spanText(s.item)).join(" → ")}</em>
                </button>
              ))}
            </div>
          </div>
        )}
        {!needGi && (
          <div className="dcx-step">
            <span className="dcx-step-k">날짜</span>
            <div className="dcx-dates">
              <DateField label="기준일" value={st.base} set={(b) => set({ base: b })} />
              {stages.map((s, i) => (
                <DateField key={i} label={s.act} value={acts[i] || ""} set={(v) => setAct(i, v)} clear hint={arrival(s) && acts[i] ? "우편은 도달일 기준" : null} />
              ))}
            </div>
          </div>
        )}
      </Picker>
      {has ? (
        <>
          <div className="dcx-stages">
            {runs.map((r) => (
              <div key={r.i} className="dcx-panel">
                <Result
                  title={groupTitle(task, g, r.stage)}
                  stage={r.stage}
                  from={r.fromLabel}
                  base={r.from}
                  res={r.res}
                  marks={r.marks}
                  dispo={r.dispo}
                  note={r.i === 0 ? note : null}
                  open={st.open === r.i}
                  setOpen={(o) => set({ open: o ? r.i : -1 })}
                  quiet={quiet}
                />
                {r.res.ok && r.actual && <Judge stage={r.stage} base={r.from} res={r.res} actual={r.actual} quiet={quiet} />}
              </div>
            ))}
            {pending && (
              <div className="dcx-wait sm" role="status">
                <b>{stages[runs.length - 1].act}</b> 입력 시 {pending.name} 만료일 표시
              </div>
            )}
          </div>
          {runs[0] && runs[0].res.ok && <CalendarBox {...view} wide={wide} marks={allMarks} ring={ring} info={info} legend={legend} />}
          <CalcShare build={() => dateReport({ task, g, runs, base: st.base, quiet })} wait="기준일을 넣으면 결과서를 만들 수 있습니다." />
        </>
      ) : needGi ? (
        <Waiting label="구분" verb="선택" what="다음 단계" />
      ) : (
        <Waiting label="기준일" what="만료일·산정 내역" />
      )}
    </div>
  );
}

function Calculator({ st, set, wide }) {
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
  return <DeadlineCalc key={task.key} task={task} st={st} set={set} wide={wide} pick={pick} />;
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
          <DateInput value={baseIn} label="기준일" onChange={setBase} placeholder={`예: ${CMP_EX.label}`} />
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

/** 과태료 지연기간 — 원칙 표(계산은 「기한 산정」에서 실제 날짜를 넣으면 바로) · (v2.38.32) 유형 12개 바로가기는 뺌 */
function DelayRules() {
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
    </section>
  );
}

function Principles({ open }) {
  const ints = relatedInterps({}, DATA.principles.filter((p) => METHODS.some((m) => m.prins.includes(p.id))), DATA.interpretations);
  return (
    <div className="dcx-rules-tab">
      <MethodTable open={open} />
      <CompareTool />
      <DelayRules />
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
  const init = () => ({ topic: "", task: "", gi: null, base: "", acts: [], open: -1 });
  const [st, setSt] = useState(init);
  const wide = useWide();
  const set = (p) =>
    setSt((s) => {
      const n = { ...s, ...p };
      // 업무·구분이 바뀌면 실제 날짜는 비움(만료일이 달라짐), 근거는 접음
      if (p.topic !== undefined || p.task !== undefined || p.gi !== undefined) {
        n.acts = [];
        n.open = -1;
      }
      return n;
    });
  useBack(view === "rule", () => setView("calc"));
  const tab = (k) => {
    setView(k);
    window.scrollTo(0, 0);
  };
  /** 업무 열기(원칙 화면에서) */
  const openCase = (id) => {
    const f = findCase(TASKS, id);
    if (!f) return;
    setSt((s) => ({ ...s, topic: f.task.topic, task: f.task.key, gi: f.index, acts: [], open: -1 }));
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
      {view === "rule" ? <Principles open={(id) => openCase(id)} /> : <Calculator st={st} set={set} wide={wide} />}
      <div className="dc-foot">
        {holText()} · 자료 기준 {DATA.meta.builtAt} · 업무 {TASKS.length}개·기한 {LIST.length}건
      </div>
    </div>
  );
}
