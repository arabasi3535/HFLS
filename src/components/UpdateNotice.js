// (v2.75.0) 큰 업데이트 안내 팝업 — 직원용·일반용 모두, 문구는 src/notice.json
//  (v2.75.2) 첫 화면 버전 옆 배지를 누르면 다시 뜸(「다시 보지 않기」를 눌렀어도) — openNotice()
import { useEffect, useState } from "react";
import NOTICE from "../notice.json";
import { readRec, writeRec, shouldShow, markShown, markOff } from "../lib/notice";
import { useBack } from "../lib/backNav";

const OPEN_EVENT = "hfls:notice-open";
/** 안내 팝업 다시 열기(버전 옆 배지) */
export const openNotice = () => window.dispatchEvent(new Event(OPEN_EVENT));

export default function UpdateNotice({ cfg = NOTICE }) {
  const [open, setOpen] = useState(() => shouldShow(cfg, readRec()));
  useEffect(() => {
    if (open) writeRec(markShown(cfg, readRec()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  const close = () => setOpen(false);
  const never = () => {
    writeRec(markOff(cfg, readRec()));
    setOpen(false);
  };
  useBack(open, close);
  if (!open) return null;
  return (
    <div className="qs-bg un-bg no-print" onClick={close}>
      <div className="qs un" role="dialog" aria-modal="true" aria-labelledby="un-t" onClick={(e) => e.stopPropagation()}>
        <h3 id="un-t" className="un-t">
          {cfg.title}
        </h3>
        {cfg.intro && <p className="un-intro">{cfg.intro}</p>}
        {cfg.steps && cfg.steps.length > 0 && (
          <>
            {cfg.stepsTitle && <div className="un-h">■ {cfg.stepsTitle}</div>}
            <ol className="un-steps">
              {cfg.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </>
        )}
        {cfg.note && <p className="un-note">{cfg.note}</p>}
        <div className="un-acts">
          <button type="button" className="btn on" onClick={close} autoFocus>
            확인
          </button>
          <button type="button" className="btn" onClick={never}>
            다시 보지 않기
          </button>
        </div>
      </div>
    </div>
  );
}
