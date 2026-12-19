// (v2.38.43) 보조 계산기 결과서 — 「미리보기」·「PDF 저장」·「공유하기」(현장 확인 지적사항 기록과 같은 세 단추)
//  · build(): 지금 입력으로 만든 결과서 내용(src/lib/calcReport.js) — 결과가 아직 없으면 null(단추는 눌리지 않고 안내만)
//  · PDF 저장은 앱 공통 내려받기 확인 창(src/lib/download.js), 공유하기는 기기 공유창(src/lib/sendPdf.js) — 없으면 PDF 저장으로
import { useState } from "react";
import { saveBlob } from "../lib/download";
import { sharePdf } from "../lib/sendPdf";
import { useBack } from "../lib/backNav";

export default function CalcShare({ build, wait = "결과가 나오면 결과서를 만들 수 있습니다." }) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState(null);
  const [ready, setReady] = useState(null);
  useBack(!!preview, () => setPreview(null));
  let rep = null;
  try {
    rep = build();
  } catch (e) {
    rep = null;
  }
  const flash = (t) => {
    setMsg(t);
    setTimeout(() => setMsg(""), 3500);
  };
  const make = async (pages) => {
    const r = build();
    if (!r) return null;
    setBusy("결과서 만드는 중…");
    try {
      const { makeCalcPdf, calcFileName } = await import("../lib/calcPdf");
      const at = new Date();
      const out = await makeCalcPdf(r, { pages, at });
      return pages ? { ...out, name: calcFileName(r, at), title: r.title } : { blob: out, name: calcFileName(r, at), title: r.title };
    } catch (e) {
      flash("결과서를 만들지 못했습니다.");
      return null;
    } finally {
      setBusy("");
    }
  };
  const shareNow = async (m) => {
    const r = await sharePdf(m.blob, m.name, m.title, undefined, "결과서 PDF 보내기");
    if (r === "blocked") return setReady(m);
    setReady(null);
    if (r === "none" || r === "fail") {
      flash(r === "none" ? "이 브라우저는 공유를 지원하지 않아 PDF 저장으로 받습니다." : "공유하지 못해 PDF 저장으로 받습니다.");
      saveBlob(m.blob, m.name);
    }
  };
  const doPreview = async () => {
    const m = await make(true);
    if (m) setPreview(m);
  };
  const doSave = async () => {
    const m = await make(false);
    if (m) saveBlob(m.blob, m.name);
  };
  const doShare = async (made) => {
    const m = made || (await make(false));
    if (m) shareNow(m);
  };
  const off = !rep || !!busy;
  return (
    <div className="cs-bar no-print">
      <div className="cs-h">
        <b>결과서</b>
        <span>{busy || (rep ? `${rep.title} — 입력값·산정 과정·근거가 담긴 A4 PDF` : wait)}</span>
      </div>
      <div className="fd-acts cs-acts">
        <button type="button" className="btn" disabled={off} onClick={doPreview}>
          미리보기
        </button>
        <button type="button" className="btn on" disabled={off} onClick={doSave}>
          PDF 저장
        </button>
        <button type="button" className="btn on" disabled={off} onClick={() => doShare()}>
          공유하기
        </button>
      </div>
      {msg && <div className="cs-msg">{msg}</div>}
      {preview && (
        <div className="fd-pv-bg" onClick={() => setPreview(null)}>
          <div className="fd-pv" role="dialog" aria-modal="true" aria-label="결과서 미리보기" onClick={(e) => e.stopPropagation()}>
            <div className="fd-pv-h">
              <span>{preview.name}</span>
              <button type="button" className="linklike" onClick={() => setPreview(null)}>
                닫기
              </button>
            </div>
            <div className="fd-pv-pages">
              {preview.pages.map((src, k) => (
                <img key={k} src={src} alt={`${k + 1}쪽`} />
              ))}
            </div>
            <div className="fd-acts">
              <button type="button" className="btn on" onClick={() => saveBlob(preview.blob, preview.name)}>
                PDF 저장
              </button>
              <button type="button" className="btn on" onClick={() => doShare(preview)}>
                공유하기
              </button>
              <button type="button" className="btn" onClick={() => setPreview(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {ready && (
        <div className="qs-bg fd-send-bg" onClick={() => setReady(null)}>
          <div className="qs fd-send" role="dialog" aria-modal="true" aria-label="결과서 공유" onClick={(e) => e.stopPropagation()}>
            <div className="fd-send-h">
              <b>PDF가 준비되었습니다</b>
              <span>{ready.name}</span>
            </div>
            <div className="fd-acts">
              <button type="button" className="btn on" onClick={() => shareNow(ready)} autoFocus>
                공유하기
              </button>
              <button type="button" className="btn" onClick={() => setReady(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
