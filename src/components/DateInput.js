import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// ------------------------------------------------------------
// (v2.38.42) 날짜 칸 — 휴대폰 기본 날짜 창(type=date) 대신 앱 안 달력 + 직접 입력
//  · 주인 신고: 안드로이드 앱·폴드에서 기본 날짜 창으로 고르고 「확인」을 누르면 첫 번째는 반영 안 되고 두 번째는 됨
//    (v2.38.41 대응으로도 안 고쳐짐) → 분야 선택(v2.38.33)처럼 기본 창을 아예 쓰지 않음
//  · 직접 입력: 2026-12-19 · 20261219 · 2026.12.19 · 2026/12/19 · 2026년 12월 19일 모두 받음
//    (날짜가 완성되는 순간 바로 반영, 칸을 떠나면 2026-12-19 모양으로 정리)
//  · 📅 → 앱 안 달력: 날짜를 누르면 바로 반영되고 닫힘(「확인」 단추 없음)
//  · 값은 지금까지처럼 "YYYY-MM-DD" 글자(빈 값은 "")
// ------------------------------------------------------------

const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** 한국 시간 오늘 */
export function todayIso() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function valid(y, m, d) {
  if (!(y >= 1000 && y <= 9999 && m >= 1 && m <= 12 && d >= 1)) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 적은 글자 → "YYYY-MM-DD"(못 읽으면 null) */
export function parseDate(s) {
  const t = String(s == null ? "" : s).trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) m = t.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/);
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2];
  const d = +m[3];
  return valid(y, mo, d) ? iso(y, mo, d) : null;
}

const inRange = (v, min, max) => (!min || v >= min) && (!max || v <= max);
const WD = ["일", "월", "화", "수", "목", "금", "토"];

/** 앱 안 달력(보기 전용 아님 — 누르면 고름) */
function CalPop({ value, min, max, label, onPick, onClose }) {
  const base = parseDate(value) || todayIso();
  const [ym, setYm] = useState({ y: +base.slice(0, 4), m: +base.slice(5, 7) });
  const [years, setYears] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const key = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    if (box.current) box.current.focus();
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  const move = (dm) => {
    let m = ym.m + dm;
    let y = ym.y;
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    setYm({ y, m });
  };
  const today = todayIso();
  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let d = 1; d <= last; d++) cells.push(d);
  const y0 = ym.y - (((ym.y % 12) + 12) % 12);
  const pop = (
    <div className="di-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="di-pop" role="dialog" aria-modal="true" aria-label={`${label || "날짜"} 달력`} tabIndex={-1} ref={box}>
        <div className="di-head">
          <button type="button" className="di-nav" aria-label={years ? "이전 12년" : "이전 해"} onClick={() => (years ? setYm({ ...ym, y: ym.y - 12 }) : setYm({ ...ym, y: ym.y - 1 }))}>
            «
          </button>
          {!years && (
            <button type="button" className="di-nav" aria-label="이전 달" onClick={() => move(-1)}>
              ‹
            </button>
          )}
          <button type="button" className="di-title" aria-label="연도 고르기" onClick={() => setYears(!years)}>
            {years ? `${y0}~${y0 + 11}년` : `${ym.y}년 ${ym.m}월`} <i aria-hidden="true">{years ? "▴" : "▾"}</i>
          </button>
          {!years && (
            <button type="button" className="di-nav" aria-label="다음 달" onClick={() => move(1)}>
              ›
            </button>
          )}
          <button type="button" className="di-nav" aria-label={years ? "다음 12년" : "다음 해"} onClick={() => (years ? setYm({ ...ym, y: ym.y + 12 }) : setYm({ ...ym, y: ym.y + 1 }))}>
            »
          </button>
        </div>
        {years ? (
          <div className="di-years">
            {Array.from({ length: 12 }, (_, i) => y0 + i).map((y) => (
              <button
                key={y}
                type="button"
                className={y === ym.y ? "on" : ""}
                onClick={() => {
                  setYm({ ...ym, y });
                  setYears(false);
                }}
              >
                {y}
              </button>
            ))}
          </div>
        ) : (
          <div className="di-grid">
            {WD.map((w, i) => (
              <span key={w} className={`di-wd${i === 0 ? " sun" : i === 6 ? " sat" : ""}`}>
                {w}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} />;
              const v = iso(ym.y, ym.m, d);
              const off = !inRange(v, min, max);
              const cls = ["di-day", v === value ? "on" : "", v === today ? "today" : "", i % 7 === 0 ? "sun" : i % 7 === 6 ? "sat" : ""].filter(Boolean).join(" ");
              return (
                <button key={v} type="button" data-edit="" data-date={v} className={cls} disabled={off} aria-label={`${ym.y}년 ${ym.m}월 ${d}일`} aria-pressed={v === value} onClick={() => onPick(v)}>
                  {d}
                </button>
              );
            })}
          </div>
        )}
        <div className="di-foot">
          <button type="button" data-edit="" className="di-fb" disabled={!inRange(today, min, max)} onClick={() => onPick(today)}>
            오늘
          </button>
          <button type="button" className="di-fb" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
  // 화면 맨 위에 띄움(고정 탭 줄·스크롤 상자 안에서 잘리지 않게) — React 이벤트는 그대로 탭까지 올라가 「초기화」 표시도 켜짐
  return typeof document !== "undefined" ? createPortal(pop, document.body) : pop;
}

/**
 * 날짜 칸 — <input type="date">를 대신함
 * @param value "YYYY-MM-DD" 또는 ""
 * @param onChange (새 값) => void — 날짜가 완성될 때·지울 때만 부름
 */
export default function DateInput({ value, onChange, label, min, max, className = "", onEnter, invalid, id, placeholder = "YYYY-MM-DD" }) {
  const v = value || "";
  const [draft, setDraft] = useState(v);
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  const last = useRef(v);
  // 바깥에서 값이 바뀌면(오늘·지우기·불러오기·초기화) 칸 글자도 맞춤
  useEffect(() => {
    if (v !== last.current) {
      last.current = v;
      setDraft(v);
      setBad(false);
    }
  }, [v]);
  const commit = (nv) => {
    last.current = nv;
    setDraft(nv);
    setBad(false);
    if (nv !== v) onChange(nv);
  };
  const typed = (s) => {
    setDraft(s);
    if (!s.trim()) {
      setBad(false);
      if (v) {
        last.current = "";
        onChange("");
      }
      return;
    }
    const p = parseDate(s);
    if (p && inRange(p, min, max)) {
      last.current = p;
      setBad(false);
      if (/^\d{8}$/.test(s.trim())) setDraft(p); // 숫자 8자리는 다 적은 것 — 바로 2026-12-19 모양으로
      if (p !== v) onChange(p);
    }
  };
  const leave = () => {
    const s = draft.trim();
    if (!s) return;
    const p = parseDate(s);
    if (p && inRange(p, min, max)) {
      setDraft(p);
      setBad(false);
    } else setBad(true);
  };
  return (
    <span className={`di${className ? ` ${className}` : ""}`}>
      <input
        id={id}
        type="text"
        className={`di-in${bad || invalid ? " err" : ""}`}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={bad || undefined}
        value={draft}
        maxLength={14}
        onChange={(e) => typed(e.target.value)}
        onBlur={leave}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            leave();
            if (onEnter) onEnter();
          }
        }}
      />
      <button type="button" className="di-cal" aria-label={`${label || "날짜"} 달력 열기`} title="달력에서 고르기" onClick={() => setOpen(true)}>
        📅
      </button>
      {bad && (
        <span className="di-bad" role="alert">
          날짜 형식 확인(예: 2026-03-05){min || max ? ` · ${min || ""}~${max || ""}` : ""}
        </span>
      )}
      {open && (
        <CalPop
          value={v}
          min={min}
          max={max}
          label={label}
          onClose={() => setOpen(false)}
          onPick={(nv) => {
            setOpen(false);
            commit(nv);
          }}
        />
      )}
    </span>
  );
}
