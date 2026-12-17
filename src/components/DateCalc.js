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
  groupCases,
  groupHint,
  groupTitle,
  caseName,
  optName,
  DELAY_TOPIC,
  guideLines,
  MONTH_END,
  NO_SANCTION,
  monthEnd,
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
// (v2.83.1) 고르기 → 달력 → 결과 순서, 「초기화」 단추, 관련 해석례·판례 글자 강조
// (v2.83.0) 분야 칩 줄바꿈, 공휴일 2026~2035년(2028~ 예정), 같은 일수·같은 제재는 한 묶음(기준일 칸 하나 + 안내),
//  선임 → 선임신고 이어서 계산, 과태료 지연기간은 「기한 계산」의 분야 칩 하나로(원칙은 「계산 원칙」에)
// (v2.85.0) 주인 검토의견 반영 — 선임 기준일·선임 연기·교육 추가, 실무교육 처분 기준일(달의 말일),
//  양수·경매 등은 선임 안내 수령일도 입력, 결과 아래 안내 문구, 성명 등 게시 과태료 별도 한 줄, 관련 행정처분 접기
// (v2.86.1) 처음 열 때·초기화 때 분야·업무·대상·기준일(구분)·지연 유형 모두 비움 — 고른 만큼만 다음 단계 표시
// ============================================================

const cal = makeCalendar(HOL);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const LIST = curatedItems(DATA.items);
const TASKS = taskList(LIST);
const SANCTION = Object.fromEntries(LIST.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
const DELAYS = delayFines(LIST, DATA.fines);
const FINES = new Map(DATA.fines.map((f) => [f.id, f]));
/** 묶음 기준 — 같은 셈법·일수 + 같은 제재(과태료 ID, 없으면 벌금 문구)일 때만 하나로 */
const sanctionKey = (i) => (i.fineIds || []).slice().sort().join(",") || (SANCTION[i.id] && SANCTION[i.id].headline) || "";
/** 과태료 지연기간 — 「기한 계산」의 분야 하나(유형 = 업무) */
const DELAY_TASKS = DELAYS.map((d) => ({ key: `delay:${d.fine.id}`, topic: DELAY_TOPIC, name: d.name.replace(/ 지연$/, ""), delay: d }));
const ALL_TASKS = [...TASKS, ...DELAY_TASKS];
const TOPIC_LIST = [...TOPICS.filter((t) => TASKS.some((x) => x.topic === t)), DELAY_TOPIC];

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

function Badges({ item, need }) {
  const k = SANCTION[item.id] && SANCTION[item.id].kind;
  return (
    <>
      {k && <span className={`dcx-b ${k === "벌금" ? "pen" : "fine"}`}>{k}</span>}
      {(need || item.status === "확인필요") && <span className="dcx-b need">확인필요</span>}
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
          const cls = ["dcx-cell", mk && mk.k, r && r.cls, hol || w === 0 ? "red" : w === 6 ? "blue" : "", hol && hol.status === "예정" ? "plan" : "", ds === today ? "today" : ""].filter(Boolean).join(" ");
          const tag = r ? r.tag : mk && mk.k === "base" ? "기준" : hol ? hol.name.replace(/\(.*\)/, "") : null;
          return (
            <button key={ds} type="button" className={cls} onClick={() => onPick(ds)} aria-label={`${dot(ds)}${hol ? ` ${hol.name}${hol.status === "예정" ? "(예정)" : ""}` : ""}${tag ? ` ${tag}` : ""}`}>
              <b>{d.getUTCDate()}</b>
              {tag && <small>{tag}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CalendarBox({ vm, setVm, side, setSide, wide, marks, ring, onPick, pickMode, setPickMode, modes, info, legend }) {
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
        {legend.map(([k, t]) => (
          <span key={k}>
            <i className={`dcx-sw ${k}`} />
            {t}
          </span>
        ))}
      </div>
      <div className="dcx-pick">
        <span>날짜 선택 시</span>
        {modes.length > 1 ? (
          <div className="dcx-seg sm" role="radiogroup" aria-label="달력에서 고를 날짜">
            {modes.map(([k, t]) => (
              <button key={k} type="button" role="radio" aria-checked={pickMode === k} className={pickMode === k ? "on" : ""} onClick={() => setPickMode(k)}>
                {t}
              </button>
            ))}
          </div>
        ) : (
          <b>{modes[0][1]}</b>
        )}
        <span>로 지정</span>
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
// 선택(분야 → 업무 → 대상 → 기준일·구분 → 날짜)
// ------------------------------------------------------------
/** (v2.86.0) 선택지 5개 이상 — 신축 건축물 탭처럼 눌러서 펼친 목록에서 스크롤해 고름(휴대폰은 기본 선택 창), 4개 이하는 칩 */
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
        <button key={x.key} type="button" role="radio" aria-checked={x.key === value} className={`${x.key === value ? "on" : ""}${x.fine ? " fine" : ""}`} onClick={() => onPick(x.key)}>
          {x.label}
        </button>
      ))}
    </div>
  );
}

function Picker({ topic, setTopic, task, setTask, onReset, children }) {
  const tasks = topic ? ALL_TASKS.filter((t) => t.topic === topic) : [];
  return (
    <section className="dcx-pickers">
      <div className="dcx-pick-top">
        <b>조건 선택</b>
        <button type="button" className="dcx-reset" onClick={onReset}>
          ↺ 초기화
        </button>
      </div>
      <div className="dcx-step">
        <span className="dcx-step-k">분야</span>
        <Choose label="분야" value={topic} onPick={setTopic} items={TOPIC_LIST.map((t) => ({ key: t, label: t, fine: t === DELAY_TOPIC }))} />
      </div>
      {tasks.length > 0 && (
        <div className="dcx-step">
          <span className="dcx-step-k">{topic === DELAY_TOPIC ? "유형" : "업무"}</span>
          <Choose label={topic === DELAY_TOPIC ? "유형" : "업무"} value={task ? task.key : ""} onPick={setTask} items={tasks.map((t) => ({ key: t.key, label: t.name }))} />
        </div>
      )}
      {children}
    </section>
  );
}

/** (v2.84.0) 기준일을 넣기 전 — 달력·결과 대신 한 줄 안내 */
function Waiting({ label, what, verb = "입력" }) {
  return (
    <div className="dcx-wait" role="status">
      <b>{label}</b> {verb} 시 {what} 표시
    </div>
  );
}

function DateStep({ k, label, value, set, hint, today = true, clear }) {
  return (
    <div className="dcx-step">
      <span className="dcx-step-k">{k}</span>
      <label className="dcx-date">
        <span>{label}</span>
        <input type="date" value={value} onChange={(e) => (e.target.value || clear) && set(e.target.value)} />
        {today && (
          <button type="button" className="dcx-today" onClick={() => set(todayKST())}>
            오늘
          </button>
        )}
        {clear && value && (
          <button type="button" className="dcx-today" onClick={() => set("")}>
            지우기
          </button>
        )}
      </label>
      {hint && <div className="dcx-hint">{hint}</div>}
    </div>
  );
}

// ------------------------------------------------------------
// 결과 · 상세 · 이어서(선임 → 선임신고) · 과태료
// ------------------------------------------------------------
function dday(deadline) {
  const n = diffDays(toD(todayKST()), toD(deadline));
  return n > 0 ? `D-${n}` : n === 0 ? "D-day" : `${-n}일 경과`;
}

function Result({ title, item, cases, baseLabel, base, res, marks, open, setOpen, note, extras = [] }) {
  const m = methodOf(item);
  if (!res.ok)
    return (
      <section className="dcx-res">
        <div className="dcx-warn">{res.reason}</div>
      </section>
    );
  const past = diffDays(toD(todayKST()), toD(res.deadline)) < 0;
  const multi = cases.length > 1;
  const need = cases.filter((c) => c.item.status === "확인필요");
  const guides = guideLines(cases);
  return (
    <section className="dcx-res">
      <div className="dcx-res-k">
        <span>{title} 기한</span>
        <Badges item={item} need={need.length > 0} />
      </div>
      <div className="dcx-res-date">
        <b>{dot(res.deadline)}</b>
        <span className={`dcx-dday${past ? " past" : ""}`}>{dday(res.deadline)}</span>
      </div>
      <div className="dcx-res-line">{briefLine(item, baseLabel, marks)}</div>
      {extras.map((x) => (
        <div key={x.k} className="dcx-res-x">
          <span>{x.k}</span> <b>{dot(x.date)}</b>
          {x.note && <small> {x.note}</small>}
        </div>
      ))}
      <div className="dcx-res-meta">
        <span>{dot(base)} 기준</span>
        <span>{spanText(item)}</span>
        {m && <span>{m.title.split(" — ")[0]}</span>}
      </div>
      {need.length > 0 &&
        (multi ? (
          need.map((c) => (
            <div key={c.id} className="dcx-warn sm">
              {caseName(c)} 기준은 확인필요 — {c.item.baseLabel}
            </div>
          ))
        ) : (
          <div className="dcx-warn sm">확인필요 항목 — 확정 기한으로 사용 금지</div>
        ))}
      {guides.length > 0 && (
        <ul className="dcx-guide">
          {guides.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}
      {note && <div className="dcx-res-note">{note}</div>}
      <button type="button" className="dcx-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "산정 과정·근거 접기 ▴" : "산정 과정·근거 보기 ▾"}
      </button>
      {open && <Detail item={item} cases={cases} res={res} />}
    </section>
  );
}

function Detail({ item, cases, res }) {
  const eff = effective(item, null);
  const m = methodOf(item);
  const prins = relatedPrinciples(item, eff, DATA.principles, DATA.fines);
  const ints = relatedInterps(item, prins, DATA.interpretations);
  const s = SANCTION[item.id];
  const others = (item.fineIds || []).map((id) => FINES.get(id)).filter((f) => f && f.kind === "과태료");
  // (v2.85.0) 검토의견 D6 — 행정처분은 「관련 행정처분」 접기 영역에
  const disp = [...new Set(cases.flatMap((c) => c.item.fineIds || []))].map((id) => FINES.get(id)).filter((f) => f && f.kind === "행정처분");
  const issues = cases.flatMap((c) => (c.item.status === "확인필요" ? (c.item.issues || []).map((x) => x.detail) : []));
  const warns = [...(res.warnings || []), ...issues].filter(Boolean);
  const multi = cases.length > 1;
  return (
    <div className="dcx-detail">
      <div className="dcx-dsec">
        <div className="dcx-dh">산정 과정</div>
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
        <div className="dcx-dh">근거 조문{multi ? ` — 기준일별(모두 ${spanText(item)})` : ""}</div>
        {multi ? (
          cases.map((c) => (
            <div key={c.id} className="dcx-kv">
              <b>{caseName(c)}</b>{" "}
              {prettyRef(c.item.basis, c.item.lawKey)}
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

/** 기한 경과 시 — 지연기간 과태료는 이행일로 바로 계산, 그 밖의 제재는 한 줄 */
function Penalty({ item, base, deadline, actual, setActual }) {
  const s = SANCTION[item.id];
  if (!s || !s.kind) {
    if (!NO_SANCTION.has(item.id)) return null;
    return (
      <section className="dcx-pen" id="dcx-pen">
        <div className="dcx-pen-h">
          기한 경과 시 <span className="dcx-b need">확인필요</span>
        </div>
        <div className="dcx-kv sm">{/예고안|미공포/.test(item.sanction || "") ? item.sanction : "제재 조항 미기재 — 근거 자료 확인필요"}</div>
      </section>
    );
  }
  const delay = s.fines.filter((f) => f.scheme === "delay" && f.tiers && f.tiers.length);
  const rest = s.fines.filter((f) => !delay.includes(f));
  return (
    <section className="dcx-pen" id="dcx-pen">
      <div className="dcx-pen-h">
        기한 경과 시 <span className={`dcx-b ${s.kind === "벌금" ? "pen" : "fine"}`}>{s.kind}</span>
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
      {rest.map((f) => (
        <div key={f.id} className="dcx-kv sm">
          {delay.length > 0 && <span className="dcx-b fine">별도</span>} {fineLabel(f)} · {fineAmountText(f) || "금액 원문 확인"}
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
      {!r && <div className="dcx-mini">이행일 입력(또는 달력에서 선택) 시 지연일수·과태료 자동 산정</div>}
      {r && r.ok && r.delayDays > 0 && <div className="dcx-mini">{fromStart ? `${md(from)} 다음 날부터 ${r.delayDays}일 경과` : `만료일 ${md(from)} 다음 날부터 지연 1일째 기산 · 토·일·공휴일 산입`}</div>}
      <TierTable fine={fine} hit={r && r.ok ? r.label : null} />
      {fine.status === "확인필요" && <div className="dcx-warn sm">{tidy(fine.statusNote || "과태료 산정 방법 확인필요", fine.lawKey)}</div>}
    </div>
  );
}

// ------------------------------------------------------------
// 계산기 화면 — 기한 계산(업무) · 과태료 지연기간(분야 칩 하나)
// ------------------------------------------------------------
/** 선임 → 선임신고처럼 이어지는 기한 — 실제 선임일(없으면 선임 만료일)부터 다음 기한 */
function Chain({ nextItem, mainDeadline, sel, setSel, chain, openCase }) {
  const s = SANCTION[nextItem.id];
  const late = sel && mainDeadline && sel > mainDeadline;
  return (
    <section className="dcx-chain">
      <div className="dcx-res-k">
        <span>이어서 {nextItem.dispName}</span>
        <Badges item={nextItem} />
      </div>
      <label className="dcx-date">
        <span>실제 {nextItem.baseLabel}</span>
        <input type="date" value={sel} onChange={(e) => setSel(e.target.value)} />
        {sel && (
          <button type="button" className="dcx-today" onClick={() => setSel("")}>
            지우기
          </button>
        )}
      </label>
      {!sel && mainDeadline && <div className="dcx-hint">{nextItem.baseLabel} 미입력 시 만료일 {md(mainDeadline)}에 선임한 것으로 보아 산정</div>}
      {late && <div className="dcx-warn sm">{nextItem.baseLabel}이 선임 기한 {dot(mainDeadline)} 경과 — 선임 지연은 위 제재 대상</div>}
      {chain && chain.res.ok && (
        <>
          <div className="dcx-res-date sm">
            <b>{dot(chain.res.deadline)}</b>
            <span className={`dcx-dday${diffDays(toD(todayKST()), toD(chain.res.deadline)) < 0 ? " past" : ""}`}>{dday(chain.res.deadline)}</span>
          </div>
          <div className="dcx-res-line">{briefLine(nextItem, nextItem.baseLabel, chain.marks)}</div>
        </>
      )}
      {chain && !chain.res.ok && <div className="dcx-warn sm">{chain.res.reason}</div>}
      <button type="button" className="dcx-link-btn" onClick={() => openCase(nextItem.id, true, chain ? chain.from : null)}>
        {nextItem.dispName} 기한 산정·{s && s.kind ? s.kind : "제재"} 보기 →
      </button>
    </section>
  );
}

function DeadlineCalc({ task, st, set, wide, openCase, pick }) {
  // (v2.86.1) 대상·기준일(구분)도 고르기 전에는 비움 — 고른 만큼만 다음 단계
  const who = task.who ? (task.who.includes(st.who) ? st.who : null) : null;
  const needWho = !!task.who && !who;
  const groups = useMemo(() => groupCases(task.cases.filter((c) => !who || c.who === who), sanctionKey), [task, who]);
  const needCi = !needWho && groups.length > 1 && st.ci == null;
  const ready = !needWho && !needCi;
  const gi = st.ci == null ? 0 : Math.min(st.ci, groups.length - 1);
  const g = groups[gi];
  const item = g.item;
  const multi = g.cases.length > 1;
  const baseLabel = multi ? "기준일" : item.baseLabel;
  const title = groupTitle(task, g, who, groups.length);
  const nextId = g.next || task.next || null;
  const nextItem = nextId ? LIST.find((i) => i.id === nextId) : null;
  const { actual, sel } = st;
  const alt = st.alt || "";
  const hasAlt = g.cases.some((c) => c.id === "HW-060"); // (v2.85.0) 양수·경매 등 — 선임 안내 수령일도 입력
  const grace = g.cases.every((c) => MONTH_END.has(c.id)); // (v2.85.0) 실무교육 — 처분 기준일(달의 말일)
  const has = ready && !!st.base; // (v2.84.0) 기준일을 넣기 전에는 달력·결과를 숨김
  const base = st.base || todayKST();
  const eff = effective(item, null);

  const { res, marks } = useMemo(() => {
    let r;
    try {
      r = calcItem(item, { base }, cal);
    } catch (e) {
      r = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    return { res: r, marks: r.ok ? dayMarks(eff, { base, amount: eff.amount, unit: eff.unit }, r, cal) : new Map() };
  }, [item, base, eff]);

  const altRes = useMemo(() => {
    if (!hasAlt || !alt) return null;
    try {
      return calcItem(item, { base: alt }, cal);
    } catch (e) {
      return null;
    }
  }, [hasAlt, alt, item]);
  const dispo = grace && res.ok ? monthEnd(res.deadline) : null;
  const extras = [
    ...(dispo ? [{ k: "처분 기준일", date: dispo, note: "법정 기한이 속한 달의 말일(소방청 지침)" }] : []),
    ...(altRes && altRes.ok ? [{ k: "선임 안내 수령일 기준", date: altRes.deadline, note: `${dot(alt)} 수령 · 양수·경매 등` }] : []),
  ];

  // 이어지는 기한(선임 → 선임신고)
  const chain = useMemo(() => {
    if (!nextItem || !res.ok) return null;
    const from = sel || res.deadline;
    let r;
    try {
      r = calcItem(nextItem, { base: from }, cal);
    } catch (e) {
      r = { ok: false, reason: e.message, steps: [], warnings: [] };
    }
    const ne = effective(nextItem, null);
    return { from, res: r, marks: r.ok ? dayMarks(ne, { base: from, amount: ne.amount, unit: ne.unit }, r, cal) : new Map() };
  }, [nextItem, res, sel]);

  const s = SANCTION[item.id];
  const delayF = s && s.fines.find((f) => f.scheme === "delay" && f.tiers && f.tiers.length);
  const canAct = !!delayF;
  const fromStart = delayF && delayF.measure === "elapsedFromStart";
  const act = canAct ? actual : "";

  // 달력 표시 — 만료일·이행일(지연 구간)·선임일·신고기한
  const { allMarks, ring } = useMemo(() => {
    const mm = new Map(marks);
    const rg = {};
    if (res.ok) rg[res.deadline] = { cls: "dl", tag: "만료" };
    if (dispo && !rg[dispo]) rg[dispo] = { cls: "dl2", tag: "처분" };
    if (altRes && altRes.ok && !rg[altRes.deadline]) rg[altRes.deadline] = { cls: "dl2", tag: "안내" };
    if (chain && chain.res.ok) {
      if (sel) rg[sel] = { cls: "sel", tag: "선임" };
      if (!rg[chain.res.deadline]) rg[chain.res.deadline] = { cls: "dl2", tag: "신고" };
    }
    if (act && res.ok) {
      const from = fromStart ? base : res.deadline;
      if (act > from) for (let d = addDays(toD(from), 1); fmt(d) < act; d = addDays(d, 1)) if (!rg[fmt(d)] && (!mm.get(fmt(d)) || fmt(d) > res.deadline)) mm.set(fmt(d), { k: "late" });
      rg[act] = act > res.deadline ? { cls: "act", tag: "이행" } : { cls: "act ok", tag: "이행" };
    }
    return { allMarks: mm, ring: rg };
  }, [marks, res, act, base, fromStart, chain, sel, dispo, altRes]);

  const ends = [res.ok ? res.deadline : base, act, chain && chain.res.ok ? chain.res.deadline : null, dispo, altRes && altRes.ok ? altRes.deadline : null].filter(Boolean).sort();
  const last = ends[ends.length - 1];
  const view = useMonthView(base, last, `${task.key}|${g.id}`);
  const modes = [["base", "기준일"], ...(nextItem ? [["sel", `${nextItem.baseLabel}`]] : []), ...(canAct ? [["act", "이행일"]] : [])];
  const [pickMode, setPickMode] = useState("base");
  const modeKeys = modes.map(([k]) => k).join(",");
  useEffect(() => {
    if (!modeKeys.split(",").includes(pickMode)) setPickMode("base");
  }, [modeKeys, pickMode]);
  const info = monthInfo([
    [base, "기준"],
    [res.ok && res.deadline, "만료"],
    [sel, "선임"],
    [chain && chain.res.ok && chain.res.deadline, "신고"],
    [act, "이행"],
  ]);
  const onPick = (ds) => {
    if (pickMode === "act" && canAct) set({ actual: ds });
    else if (pickMode === "sel" && nextItem) set({ sel: ds });
    else set({ base: ds });
  };
  const legend = [...LEGEND, ...(nextItem ? [["dl2", "신고 기한"]] : dispo ? [["dl2", "처분 기준일"]] : altRes ? [["dl2", "안내 기준 만료"]] : []), ...(canAct ? [["late", "지연"]] : [])];
  const note = planNote([base, res.ok && res.deadline, sel, chain && chain.res.ok && chain.res.deadline, act]);
  return (
    <div className={`dcx-main${wide ? " wide" : ""}`}>
      <Picker {...pick}>
        {task.who && (
          <div className="dcx-step">
            <span className="dcx-step-k">대상</span>
            <div className="dcx-seg" role="radiogroup" aria-label="대상">
              {task.who.map((w) => (
                <button key={w} type="button" role="radio" aria-checked={w === who} className={w === who ? "on" : ""} onClick={() => set({ who: w, ci: null })}>
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}
        {!needWho && groups.length > 1 && (
          <div className="dcx-step">
            <span className="dcx-step-k">{task.ask}</span>
            <div className="dcx-opts" role="radiogroup" aria-label={task.ask}>
              {groups.map((x, k) => (
                <button key={x.id} type="button" role="radio" aria-checked={k === st.ci} className={`dcx-opt${k === st.ci ? " on" : ""}`} onClick={() => set({ ci: k })}>
                  <b>{optName(x.cases)}</b>
                  {x.cases.length === 1 && x.cases[0].sub && <small>{x.cases[0].sub}</small>}
                  <em>{spanText(x.item)}</em>
                </button>
              ))}
            </div>
          </div>
        )}
        {ready && <DateStep k="날짜" label={baseLabel} value={st.base} set={(b) => set({ base: b })} hint={multi ? `${groupHint(task, g)} (모두 ${spanText(item)})` : null} />}
        {hasAlt && has && <DateStep k="안내" label="선임 안내 수령일(양수·경매 등, 선택)" value={alt} set={(a) => set({ alt: a })} today={false} clear hint="두 기산점(권리 취득일·선임 안내 수령일) 중 적용 기준은 확인필요 — 각각 산정" />}
      </Picker>
      {has ? (
        <>
          <CalendarBox {...view} wide={wide} marks={allMarks} ring={ring} onPick={onPick} pickMode={pickMode} setPickMode={setPickMode} modes={modes} info={info} legend={legend} />
          <div className="dcx-panel">
            <Result title={title} item={item} cases={g.cases} baseLabel={baseLabel} base={base} res={res} marks={marks} open={st.open} setOpen={(o) => set({ open: o })} note={note} extras={extras} />
            <Penalty item={item} base={base} deadline={res.ok ? res.deadline : null} actual={act} setActual={(a) => set({ actual: a })} />
            {nextItem && res.ok && <Chain nextItem={nextItem} mainDeadline={res.deadline} sel={sel} setSel={(v) => set({ sel: v })} chain={chain} openCase={openCase} />}
          </div>
        </>
      ) : needWho ? (
        <Waiting label="대상" verb="선택" what="다음 단계" />
      ) : needCi ? (
        <Waiting label={task.ask} verb="선택" what="다음 단계" />
      ) : (
        <Waiting label={baseLabel} what="달력·만료일 산정 결과" />
      )}
    </div>
  );
}

/** 과태료 지연기간 — 만료일(또는 기산일)과 이행일만 넣으면 바로 계산 */
function DelayCalc({ task, st, set, wide, openCase, pick }) {
  const d = task.delay;
  const fine = d.fine;
  const fromStart = fine.measure === "elapsedFromStart";
  const has = !!st.base;
  const from = st.base || todayKST();
  const act = st.actual;
  const fromLabel = fromStart ? d.items[0].baseLabel : "만료일";
  const { marks, ring } = useMemo(() => {
    const mm = new Map();
    const rg = { [from]: { cls: "dl", tag: fromStart ? "기산" : "만료" } };
    if (act) {
      if (act > from) for (let x = addDays(toD(from), 1); fmt(x) < act; x = addDays(x, 1)) mm.set(fmt(x), { k: "late" });
      rg[act] = act > from ? { cls: "act", tag: "이행" } : { cls: "act ok", tag: "이행" };
    }
    return { marks: mm, ring: rg };
  }, [from, act, fromStart]);
  const last = act && act > from ? act : from;
  const view = useMonthView(from, last, task.key);
  const [pickMode, setPickMode] = useState("act");
  const modes = [
    ["base", fromLabel],
    ["act", "이행일"],
  ];
  const onPick = (ds) => (pickMode === "act" ? set({ actual: ds }) : set({ base: ds }));
  const info = monthInfo([
    [from, fromStart ? "기산" : "만료"],
    [act, "이행"],
  ]);
  const legend = [
    ["dl", fromLabel],
    ["late", "지연"],
    ["act", "이행일"],
  ];
  return (
    <div className={`dcx-main${wide ? " wide" : ""}`}>
      <Picker {...pick}>
        <DateStep k="날짜" label={fromStart ? fromLabel : "만료일(기한 마지막 날)"} value={st.base} set={(b) => set({ base: b })} hint={fromStart ? null : "만료일 미확인 시 아래 「기한부터 산정」에서 먼저 산정"} />
        {has && <DateStep k="이행" label={fromStart ? "실제 보수일" : "실제 이행일"} value={act} set={(a) => set({ actual: a })} clear today />}
      </Picker>
      {!has && <Waiting label={fromStart ? fromLabel : "만료일"} what="달력·지연일수·과태료" />}
      {has && <CalendarBox {...view} wide={wide} marks={marks} ring={ring} onPick={onPick} pickMode={pickMode} setPickMode={setPickMode} modes={modes} info={info} legend={legend} />}
      {has && <div className="dcx-panel">
        <section className="dcx-pen" id="dcx-pen">
          <div className="dcx-res-k">
            <span>{d.name}</span>
            <span className="dcx-b fine">과태료</span>
            {fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
          </div>
          <DelayFine fine={fine} base={from} deadline={from} actual={act} />
          <div className="dcx-dh">기한부터 산정</div>
          {d.items.map((i) => (
            <button key={i.id} type="button" className="dcx-link-btn" onClick={() => openCase(i.id, true)}>
              {i.dispName} 기한 산정 →
            </button>
          ))}
        </section>
      </div>}
    </div>
  );
}

function Calculator({ st, set, wide, openCase, onReset }) {
  const task = ALL_TASKS.find((t) => t.key === st.task) || null;
  const topic = task ? task.topic : st.topic;
  const pick = {
    topic,
    setTopic: (t) => set({ topic: t, task: "", ci: null, who: null }),
    task,
    setTask: (k) => set({ task: k, ci: null, who: null }),
    onReset,
  };
  // (v2.86.1) 아무것도 고르지 않은 채 시작 — 분야·업무를 고르기 전에는 선택 칸만
  if (!task)
    return (
      <div className={`dcx-main${wide ? " wide" : ""}`}>
        <Picker {...pick} />
        <Waiting label={topic ? (topic === DELAY_TOPIC ? "유형" : "업무") : "분야"} verb="선택" what="다음 단계" />
      </div>
    );
  return task.delay ? <DelayCalc key={task.key} task={task} st={st} set={set} wide={wide} openCase={openCase} pick={pick} /> : <DeadlineCalc task={task} st={st} set={set} wide={wide} openCase={openCase} pick={pick} />;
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

/** 과태료 지연기간 — 원칙 표(계산은 「기한 계산」의 「과태료 지연기간」 분야에서) */
function DelayRules({ openDelay }) {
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
      <div className="dcx-dh">유형 {DELAYS.length}개 — 선택 시 「기한 산정」에서 산정</div>
      <div className="dcx-dlist">
        {DELAYS.map((d) => (
          <button key={d.fine.id} type="button" className="dcx-dbtn" onClick={() => openDelay(d.fine.id)}>
            {d.name}
            {d.fine.status === "확인필요" && <span className="dcx-b need">확인필요</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

function Principles({ open, openDelay }) {
  const ints = relatedInterps({}, DATA.principles.filter((p) => METHODS.some((m) => m.prins.includes(p.id))), DATA.interpretations);
  return (
    <div className="dcx-rules-tab">
      <MethodTable open={open} />
      <CompareTool />
      <DelayRules openDelay={openDelay} />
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
  // (v2.84.0) 기준일은 비운 채 시작 · (v2.86.1) 분야·업무·대상·기준일(구분)도 고르지 않은 채 시작
  const init = () => ({ topic: "", task: "", who: null, ci: null, base: "", actual: "", sel: "", alt: "", open: false });
  const [st, setSt] = useState(init);
  const [rk, setRk] = useState(0); // 초기화 때 달력 선택 방식 등도 처음으로
  const reset = () => {
    setSt(init());
    setRk((k) => k + 1);
    window.scrollTo(0, 0);
  };
  const wide = useWide();
  const set = (p) =>
    setSt((s) => {
      const n = { ...s, ...p };
      // 업무·구분이 바뀌면 이행일·선임일은 비움(만료일이 달라짐), 상세는 접음
      if (p.topic !== undefined || p.task !== undefined || p.ci !== undefined || p.who !== undefined) {
        n.actual = "";
        n.sel = "";
        n.alt = "";
        n.open = false;
      }
      return n;
    });
  useBack(view === "rule", () => setView("calc"));
  const tab = (k) => {
    setView(k);
    window.scrollTo(0, 0);
  };
  const toPen = () =>
    setTimeout(() => {
      const el = document.getElementById("dcx-pen");
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
    }, 0);
  /** 업무 열기(원칙 화면·이어지는 기한·지연기간 화면에서) — base를 주면 그 날을 기준일로, toFine이면 제재 칸으로 */
  const openCase = (id, toFine, base) => {
    const f = findCase(TASKS, id);
    if (!f) return;
    const c = f.task.cases[f.index];
    const groups = groupCases(
      f.task.cases.filter((x) => !c.who || x.who === c.who),
      sanctionKey
    );
    const ci = Math.max(0, groups.findIndex((g) => g.cases.some((x) => x.id === id)));
    setSt((s) => ({ ...s, topic: f.task.topic, task: f.task.key, who: c.who || null, ci, base: base || s.base, actual: "", sel: "", alt: "", open: false }));
    setView("calc");
    window.scrollTo(0, 0);
    if (toFine) toPen();
  };
  /** 과태료 지연기간 유형 열기 */
  const openDelay = (fid) => {
    setSt((s) => ({ ...s, topic: DELAY_TOPIC, task: `delay:${fid}`, who: null, ci: 0, actual: "", sel: "", open: false }));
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
      {view === "rule" ? <Principles open={openCase} openDelay={openDelay} /> : <Calculator key={rk} st={st} set={set} wide={wide} openCase={openCase} onReset={reset} />}
      <div className="dc-foot">
        {holText()} · 자료 기준 {DATA.meta.builtAt} · 업무 {TASKS.length}개·기한 {LIST.length}건 · 과태료 지연 {DELAYS.length}유형
      </div>
    </div>
  );
}
