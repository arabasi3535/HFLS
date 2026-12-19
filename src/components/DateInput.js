// (v2.38.42) 날짜 칸 — 휴대폰 기본 날짜 선택 창(<input type="date">) 대신 앱 안 달력
//  · 주인 신고: 폴드·안드로이드 앱에서 기본 날짜 창으로 고르고 「확인」을 누르면 첫 번째는 반영되지 않고 두 번째부터 됨
//    (분야 선택도 기본 선택 창에서 같은 증상 → 앱 안 목록으로 바꾼 뒤 해결, v2.38.33) — 원인을 재현하지 못해 기본 창을 쓰지 않음
//  · 글자로 바로 입력: 2026-12-19 · 2026.12.19 · 2026/12/19 · 20261219 — 올바른 날짜가 되는 순간 반영
//  · 📅 단추 → 앱 안 달력(달 넘기기·연도 바꾸기·오늘) — 날짜를 누르면 바로 반영되고 닫힘
//  · 값 형식은 그대로 「YYYY-MM-DD」(빈 값은 "")
import { useEffect, useRef, useState } from "react";

const two = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${two(m)}-${two(d)}`;
const todayIso = () => {
  const k = new Date(Date.now() + 9 * 3600 * 1000);
  return iso(k.getUTCFullYear(), k.getUTCMonth() + 1, k.getUTCDate());
};
const valid = (y, m, d) => {
  if (!(y >= 1900 && y <= 2199 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** 글자 → 「YYYY-MM-DD」(날짜가 아니면 null, 빈 글자는 "") */
export function parseDate(s) {
  const t = String(s == null ? "" : s).trim();
  if (!t) return "";
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
  if (!m) m = /^(\d{4})\s*[-./년\s]\s*(\d{1,2})\s*[-./월\s]\s*(\d{1,2})\s*[.일]?$/.exec(t);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return valid(y, mo, d) ? iso(y, mo, d) : null;
}

const WK = ["일", "월", "화", "수", "목", "금", "토"];

function Cal({ value, onPick, onClose, wrapRef }) {
  const base = value || todayIso();
  const [ym, setYm] = useState(() => ({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) }));
  const ref = useRef(null);
  useEffect(() => {
    const off = (e) => {
      const w = (wrapRef && wrapRef.current) || ref.current;
      if (w && !w.contains(e.target)) onClose();
    };
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", off, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", off, true);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose, wrapRef]);
  const go = (dm) => setYm(({ y, m }) => {
    const t = (y * 12 + (m - 1) + dm);
    return { y: Math.floor(t / 12), m: (t % 12) + 1 };
  });
  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = todayIso();
  const years = [];
  for (let y = ym.y - 30; y <= ym.y + 10; y++) years.push(y);
  return (
    <div className="di-cal" ref={ref} role="dialog" aria-label="날짜 고르기">
      <div className="di-cal-h">
        <button type="button" className="di-nav" aria-label="이전 달" onClick={() => go(-1)}>
          ‹
        </button>
        <select aria-label="연도" value={ym.y} onChange={(e) => setYm({ ...ym, y: Number(e.target.value) })}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
        <select aria-label="월" value={ym.m} onChange={(e) => setYm({ ...ym, m: Number(e.target.value) })}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}월
            </option>
          ))}
        </select>
        <button type="button" className="di-nav" aria-label="다음 달" onClick={() => go(1)}>
          ›
        </button>
      </div>
      <div className="di-grid">
        {WK.map((w, i) => (
          <span key={w} className={`di-wk${i === 0 ? " sun" : i === 6 ? " sat" : ""}`}>
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const v = iso(ym.y, ym.m, d);
          const wd = (first + d - 1) % 7;
          return (
            <button
              key={v}
              type="button"
              className={`di-day${v === value ? " on" : ""}${v === today ? " today" : ""}${wd === 0 ? " sun" : wd === 6 ? " sat" : ""}`}
              aria-label={`${ym.y}년 ${ym.m}월 ${d}일`}
              aria-pressed={v === value}
              onClick={() => onPick(v)}
            >
              {d}
            </button>
          );
        })}
      </div>
      <div className="di-cal-f">
        <button type="button" onClick={() => onPick(today)}>
          오늘
        </button>
        <button type="button" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}

/**
 * 날짜 칸
 * @param {{ value: string, onChange: (v: string) => void, label?: string, className?: string, invalid?: boolean, onEnter?: () => void }} p
 *  onChange는 올바른 날짜(YYYY-MM-DD) 또는 지웠을 때 ""로만 불림
 */
export default function DateInput({ value, onChange, label, className = "", invalid, onEnter }) {
  const [text, setText] = useState(value || "");
  const [open, setOpen] = useState(false);
  const last = useRef(value || "");
  const wrap = useRef(null);
  useEffect(() => {
    if ((value || "") !== last.current) {
      last.current = value || "";
      setText(value || "");
    }
  }, [value]);
  const emit = (v) => {
    last.current = v;
    onChange(v);
  };
  const type = (s) => {
    setText(s);
    const v = parseDate(s);
    if (v !== null && v !== (value || "")) emit(v);
  };
  const blur = () => {
    const v = parseDate(text);
    if (v === null) return; // 틀린 글자는 그대로 두고 빨간 테두리
    setText(v);
    if (v !== (value || "")) emit(v);
  };
  const bad = parseDate(text) === null;
  return (
    <span ref={wrap} className={`di ${className}${bad || invalid ? " err" : ""}`}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-date=""
        aria-label={label}
        placeholder="YYYY-MM-DD"
        maxLength={12}
        value={text}
        onChange={(e) => type(e.target.value)}
        onBlur={blur}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            blur();
            if (onEnter) onEnter();
          }
        }}
      />
      <button type="button" className="di-btn" aria-label={`${label || "날짜"} 달력에서 고르기`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <Cal
          wrapRef={wrap}
          value={parseDate(text) || value || ""}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            setText(v);
            setOpen(false);
            if (v !== (value || "")) emit(v);
          }}
        />
      )}
    </span>
  );
}
