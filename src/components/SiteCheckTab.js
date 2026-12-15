// (v2.73.1) 현장 확인(v2.74.2부터 일반용에도) — 지적사항 기록(현장 검사) · 소방용품 확인(기타 자료에서 옮김)
import { useEffect, useState } from "react";
import FieldTab from "./FieldTab";
import KfiCheckTab from "./KfiCheckTab";
import { useBackHistory } from "../lib/backNav";

const KEY = "hfls_site_sub";
const SUBS = [
  ["record", "지적사항 기록"],
  ["kfi", "소방용품 확인"],
];

export default function SiteCheckTab() {
  const [sub, setSub] = useState(() => {
    try {
      const v = localStorage.getItem(KEY);
      return SUBS.some((s) => s[0] === v) ? v : SUBS[0][0];
    } catch (e) {
      return SUBS[0][0];
    }
  });
  const goSub = useBackHistory(sub, setSub); // (v2.74.0) 휴대폰 뒤로가기 → 직전 하위 탭
  useEffect(() => {
    try {
      localStorage.setItem(KEY, sub);
    } catch (e) {
      /* 저장 불가 환경 */
    }
  }, [sub]);
  return (
    <div className="etc">
      <nav className="grp-tabs" role="tablist">
        {SUBS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className={sub === k ? "on" : ""} onClick={() => goSub(k)}>
            {l}
          </button>
        ))}
      </nav>
      {sub === "record" && <FieldTab />}
      {sub === "kfi" && <KfiCheckTab />}
    </div>
  );
}
