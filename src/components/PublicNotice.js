// (v2.61.1) 일반용 안내 — 공무원용과의 차이, 소방공무원 이메일 신청
import { useState } from "react";
import { GOV_PLUS, PUBLIC_MAKER } from "../lib/edition";

const KEY = "hfls_pubnote_v1";

export function PublicInfo() {
  return (
    <>
      <p>
        이 화면은 <b>일반용</b>입니다. <b>공무원용</b>에는 실무에 바로 쓰는 기능이 더 있습니다.
      </p>
      <ul className="pub-plus">
        {GOV_PLUS.map(([t, d]) => (
          <li key={t}>
            <b>{t}</b> — {d}
          </li>
        ))}
      </ul>
      <p>
        건축물대장 등 공공데이터 API는 하루 조회 건수가 정해져 있어 모든 분께 열어 드리지 못하고, 우선 <b>소방공무원</b>께만 제공하고 있습니다. 너그러이 양해 부탁드립니다.
        <br />
        소방공무원이시면 소속·성함을 적어{" "}
        <a href={`mailto:${PUBLIC_MAKER.email}?subject=${encodeURIComponent("[소방시설 검토 시스템] 공무원용 사용 신청")}`}>{PUBLIC_MAKER.email}</a>로 편하게 신청해 주세요.
      </p>
    </>
  );
}

export default function PublicNotice() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== "closed";
    } catch (e) {
      return true;
    }
  });
  const toggle = () => {
    setOpen((v) => {
      try {
        localStorage.setItem(KEY, v ? "closed" : "open");
      } catch (e) {
        /* 저장 불가 */
      }
      return !v;
    });
  };
  return (
    <div className={`pub-note no-print${open ? " on" : ""}`}>
      <button type="button" className="pub-note-h" onClick={toggle} aria-expanded={open}>
        <span className="pub-note-chip">일반용</span>
        공무원용에는 실시간 건축물대장·연혁법 조회, 질의회신, 매뉴얼 등 실무 기능이 더 있습니다
        <span className="pub-note-more">{open ? "접기 ▴" : "자세히 ▾"}</span>
      </button>
      {open && (
        <div className="pub-note-b">
          <PublicInfo />
        </div>
      )}
    </div>
  );
}
