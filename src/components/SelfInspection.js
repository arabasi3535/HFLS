import { useEffect, useState } from "react";
import InspectionReport from "./InspectionReport";
import { VARIANTS } from "../law/report";
import { useBackHistory } from "../lib/backNav";

// ============================================================
// 자체점검 보고서 탭 — 작동점검(관계인) · 작동점검(관리업) · 종합점검(최초점검) · 종합점검(그 밖의 종합점검)
// 보고서마다 입력값을 따로 저장
// ============================================================

const KEY = "hfls_selfinsp_sub";
const SUBS = Object.values(VARIANTS);

export default function SelfInspection({ seed, onGoExisting }) {
  const [sub, setSub] = useState(() => {
    try {
      return (seed && (seed.variant || "owner")) || localStorage.getItem(KEY) || "owner";
    } catch (e) {
      return "owner";
    }
  });
  const goSub = useBackHistory(sub, setSub); // (v2.74.0) 휴대폰 뒤로가기 → 직전 하위 탭
  useEffect(() => {
    if (seed && seed.at) setSub(VARIANTS[seed.variant] ? seed.variant : "owner");
  }, [seed]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, sub);
    } catch (e) {
      /* 저장 불가 */
    }
  }, [sub]);
  return (
    <div className="si">
      <nav className="tl-tabs no-print">
        {SUBS.map((v) => (
          <button key={v.id} type="button" className={sub === v.id ? "on" : ""} onClick={() => goSub(v.id)}>
            {v.tab}
          </button>
        ))}
      </nav>
      <InspectionReport key={sub} variant={sub} seed={seed && (seed.variant || "owner") === sub ? seed : null} onGoExisting={onGoExisting} />
    </div>
  );
}
