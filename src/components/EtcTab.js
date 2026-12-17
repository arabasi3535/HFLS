import { useEffect, useState } from "react";
import { Pane, useGo } from "../lib/panel";
import VideoTab from "./VideoTab";
import PaperTab from "./PaperTab";
import LawTab from "./LawTab";
import QaTab from "./QaTab";
import LawHistTab from "./LawHistTab";
import LawTimelineTab from "./LawTimelineTab";
import DefsTab from "./DefsTab";
import { GuideTab, SiteTab, PracticeTab } from "./RefLinksTab";
import FjTab from "./FjTab";
import HazTab from "./HazTab";
import { IS_PUBLIC } from "../lib/edition";
import { useBackHistory } from "../lib/backNav";

// ============================================================
// 기타 자료 탭 — 하위 탭으로 자료 종류를 늘려 감(현재: 영상 자료·법령 자료·법령 연혁(연혁법 찾기 + 법령 체계·개정 연혁)·용어 정의·질의회신·해설서·매뉴얼·논문 자료·관련 사이트·실무 자료·FJ 프로젝트)
//  새 자료: SUBS에 [id, 이름] 추가하고 아래에 화면 연결
// ============================================================
const KEY = "hfls_etc_sub";
const SUBS = [
  ["video", "영상 자료"],
  ["law", "법령 자료"],
  ["lawhist", "법령 연혁"],
  ["terms", "용어 정의"],
  ["qa", "질의회신"],
  ["guide", "해설서·매뉴얼"],
  ["haz", "위험물시설 기준"], // (v2.62.0) 위험물안전관리법 시행규칙 별표 4~16, 준용 문구 누르면 원문
  ["paper", "논문 자료"],
  ["site", "관련 사이트"],
  ["practice", "실무 자료"],
  ...(IS_PUBLIC ? [] : [["fj", "FJ 프로젝트"]]), // (v2.59.0) 업무 효율 도구 — (v2.61.0) 공무원 업무 도구라 일반용에서는 뺌
];

export default function EtcTab({ onGo }) {
  const [sub, setSub] = useState(() => {
    try {
      const v = localStorage.getItem(KEY);
      return SUBS.some((s) => s[0] === v) ? v : SUBS[0][0];
    } catch (e) {
      return SUBS[0][0];
    }
  });
  const goSub = useBackHistory(sub, setSub); // (v2.74.0) 휴대폰 뒤로가기 → 직전 하위 탭
  // (v2.38.25) 한 번 연 하위 탭은 감춰 둘 뿐 지우지 않음 — 다른 하위 탭·다른 탭에 다녀와도 입력·검색 결과 그대로(초기화 전까지)
  const [seen, setSeen] = useState(() => ({ [sub]: true }));
  useEffect(() => setSeen((p) => (p[sub] ? p : { ...p, [sub]: true })), [sub]);
  // 검토 결과의 「관련 질의회신 찾기」 등 — 이미 열려 있는 이 탭에도 하위 탭 이동을 전달
  useGo("etc", (d) => d.sub && SUBS.some((x) => x[0] === d.sub) && goSub(d.sub));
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
      {SUBS.map(([k]) =>
        seen[k] || sub === k ? (
          <Pane key={k} show={sub === k}>
            {k === "video" && <VideoTab onGo={onGo} />}
            {k === "law" && <LawTab />}
            {k === "terms" && <DefsTab />}
            {k === "lawhist" && (
              <div className="lt-merge">
                <LawHistTab />
                <LawTimelineTab />
              </div>
            )}
            {k === "qa" && <QaTab />}
            {k === "guide" && <GuideTab />}
            {k === "haz" && <HazTab />}
            {k === "paper" && <PaperTab />}
            {k === "site" && <SiteTab />}
            {k === "practice" && <PracticeTab />}
            {k === "fj" && <FjTab />}
          </Pane>
        ) : null
      )}
    </div>
  );
}
