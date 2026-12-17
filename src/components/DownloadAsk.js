// (v2.38.23) 내려받기 확인 창 — 앱 전체에서 같은 모양(삭제 확인 창과 같은 틀)
//  · src/lib/download.js의 saveBlob·saveUrl이 부르면 뜸 → 「내려받기」를 눌러야 받음
//  · 「취소」·바깥 누르기·휴대폰 뒤로가기 = 받지 않음
//  · 잘못 누르는 일을 막으려고 처음 손가락·키보드 초점은 「취소」에
import { useEffect, useState } from "react";
import { setDownloadHost } from "../lib/download";
import { useBack } from "../lib/backNav";

export default function DownloadAsk() {
  const [req, setReq] = useState(null);
  useEffect(() => {
    setDownloadHost((r) => setReq(r));
    return () => setDownloadHost(null);
  }, []);
  const close = (ok) => {
    if (!req) return;
    setReq(null);
    req.answer(ok);
  };
  useBack(!!req, () => close(false));
  if (!req) return null;
  return (
    <div className="qs-bg fd-send-bg dl-ask-bg no-print" onClick={() => close(false)}>
      <div className="qs fd-send dl-ask" role="dialog" aria-modal="true" aria-label="내려받기 확인" onClick={(e) => e.stopPropagation()}>
        <div className="fd-send-h">
          <b>파일을 내려받으시겠습니까?</b>
          <span className="dl-ask-name" title={req.name}>
            {req.name}
          </span>
        </div>
        <div className="dl-ask-info">
          {req.kind}
          {req.size ? ` · ${req.size}` : ""}
          {req.external ? " · 원본 사이트에서 받음(새 창)" : ""}
        </div>
        {req.note && <div className="dl-ask-note">{req.note}</div>}
        <div className="fd-acts">
          <button type="button" className="btn on" onClick={() => close(true)}>
            내려받기
          </button>
          <button type="button" className="btn" onClick={() => close(false)} autoFocus>
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
