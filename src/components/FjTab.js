import { useEffect, useState } from "react";
import { FJ_INTRO, FJ_APPS } from "../law/fjApps";
import { loadDownloads, countDownload } from "../lib/remote";
import { useBack } from "../lib/backNav";
import { useCloseWhenHidden } from "../lib/panel";
import { askLink } from "../lib/download";

// ============================================================
// (v2.59.0) 기타 자료 › FJ 프로젝트 — 업무 효율 도구 내려받기(첫 화면 미리보기·내려받기 횟수)
// ============================================================
export default function FjTab() {
  const [dl, setDl] = useState(null); // 내려받기 횟수 — 저장소 미설정이면 표시 안 함
  const [big, setBig] = useState(null); // 미리보기 크게 보기
  useBack(!!big, () => setBig(null)); // (v2.74.0) 휴대폰 뒤로가기 → 크게 보기 닫기
  useCloseWhenHidden(() => setBig(null)); // (v2.38.25) 다른 탭으로 가면 크게 보기 닫음
  useEffect(() => {
    let on = true;
    loadDownloads().then((c) => on && setDl(c));
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => {
    if (!big) return undefined;
    const k = (e) => e.key === "Escape" && setBig(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [big]);
  const hit = (k) => {
    countDownload(k);
    setDl((p) => (p ? { ...p, [k]: (p[k] || 0) + 1 } : p));
  };
  return (
    <div className="fj">
      <header className="fj-hero">
        <div className="fj-keys" aria-hidden="true">
          <span className="fj-key">
            F<i />
          </span>
          <span className="fj-key">
            J<i />
          </span>
        </div>
        <div>
          <h3>{FJ_INTRO.title}</h3>
          <p>{FJ_INTRO.lead}</p>
          <p>{FJ_INTRO.body}</p>
        </div>
      </header>
      <div className="fj-list">
        {FJ_APPS.map((a, i) => (
          <article key={a.key} className="fj-card">
            <button type="button" className="fj-thumb" onClick={() => setBig(a)} title="첫 화면 크게 보기">
              <img src={a.img} alt={`${a.t} 첫 화면`} loading="lazy" width="480" height="322" />
              {a.sample && <span className="fj-sample">예시 자료</span>}
            </button>
            <div className="fj-body">
              <div className="fj-t">
                <span className="fj-no">{i + 1}</span>
                {a.t} <small>{a.ver}</small>
              </div>
              <p className="fj-what">{a.what}</p>
              <div className="fj-btns">
                <a className="btn small fj-dl" href={a.dl} onClick={askLink(a.dl, a.file, { onDone: () => hit(a.key) })}>
                  ⬇ 내려받기
                </a>
                {dl && (
                  <span className="pr-dl" title="내려받기 횟수(같은 사람은 하루 1회)">
                    내려받기 {(dl[a.key] || 0).toLocaleString()}회
                  </span>
                )}
              </div>
              <div className="fj-hint">내려받은 HTML 파일을 PC 브라우저로 열어 씁니다(설치 없음).</div>
            </div>
          </article>
        ))}
      </div>
      {big && (
        <div className="modal-bg no-print" onClick={() => setBig(null)}>
          <div className="fj-big" role="dialog" aria-modal="true" aria-label={`${big.t} 첫 화면`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-h">
              <b>
                {big.t} — 첫 화면{big.sample ? " (가상의 예시 자료)" : ""}
              </b>
              <button type="button" className="modal-x" onClick={() => setBig(null)} aria-label="닫기">
                ×
              </button>
            </div>
            <img src={big.img} alt={`${big.t} 첫 화면`} />
          </div>
        </div>
      )}
    </div>
  );
}
