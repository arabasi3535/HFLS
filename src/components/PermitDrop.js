// (v2.63.0) 신축 건축물 › 허가서 PDF로 채우기 — 파일을 넣기 전에는 한 줄만 보임
//  · PDF는 이 브라우저 안에서만 읽음(서버로 보내거나 저장하지 않음)
import { useMemo, useRef, useState } from "react";
import { rowsOf } from "../lib/pdfRows";
import { parsePermit, permitToInput } from "../law/permitPdf";
import { EMPTY } from "./Wizard";

const fmt = (n) => (n == null ? "-" : Number(n).toLocaleString("ko-KR", { maximumFractionDigits: 2 }));

async function readPdf(file) {
  const pdfjs = await import("pdfjs-dist/build/pdf");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
  // (v2.63.1) isEvalSupported:false — 악성 PDF 글꼴로 스크립트를 실행하는 pdf.js 취약점(GHSA-wgrm-67xf-hhpq) 차단, 글자만 읽으므로 글꼴 렌더링 불필요
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push(rowsOf((await (await doc.getPage(i)).getTextContent()).items));
  doc.destroy();
  return pages;
}

export default function PermitDrop({ onApply, hasInput }) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [P, setP] = useState(null);
  const [pick, setPick] = useState([]);
  const [done, setDone] = useState(false);
  const fileRef = useRef(null);

  const load = async (file) => {
    setErr("");
    setDone(false);
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return setErr("PDF 파일만 넣을 수 있습니다.");
    setBusy(true);
    try {
      const r = parsePermit(await readPdf(file));
      if (r.error) throw new Error(r.error);
      if (!r.dongs.length) throw new Error("동별 개요를 찾지 못했습니다 — 세움터에서 받은 PDF인지 확인하십시오(스캔본은 읽을 수 없음).");
      setP(r);
      setPick(r.dongs.length ? [r.dongs[0].name] : []);
    } catch (e) {
      setP(null);
      setErr(e.message || "PDF를 읽지 못했습니다.");
    }
    setBusy(false);
  };
  const res = useMemo(() => (P && (P.form === "house" || pick.length) ? permitToInput(P, pick, EMPTY) : null), [P, pick]);

  if (!P)
    return (
      <div
        className={`pd-bar no-print${drag ? " on" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          load(e.dataTransfer.files && e.dataTransfer.files[0]);
        }}
      >
        <button type="button" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}>
          {busy ? "허가서 읽는 중…" : "허가서 PDF로 채우기"}
        </button>
        <span>끌어다 놓거나 눌러서 선택 · 세움터 건축허가·주택사업계획 신청서</span>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => load(e.target.files[0])} />
        {err && <div className="pd-err">{err}</div>}
      </div>
    );

  const house = P.form === "house";
  const toggle = (n) => setPick((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  const apply = () => {
    if (!res) return;
    if (hasInput && !window.confirm("지금 입력한 내용을 허가서 내용으로 바꿀까요?")) return;
    onApply(res.input);
    setDone(true);
  };
  const ug = Math.max(0, ...P.dongs.map((d) => d.ug || 0));
  const gf = Math.max(0, ...P.dongs.map((d) => d.gf || 0));

  return (
    <div className="card pd no-print">
      <div className="pd-h">
        <b>{house ? "주택건설사업계획 승인 신청서" : "건축허가 신청서"}</b>
        <span className="muted small">{P.site}</span>
        <button type="button" className="pd-x" onClick={() => setP(null)} aria-label="닫기">
          ✕
        </button>
      </div>

      {house ? (
        <div className="pd-sum">
          <b>단지 전체</b> · {P.dongs.length}개 동 · {ug ? `지하 ${ug}층 / ` : ""}지상 {gf}층 · {fmt(P.total)}㎡{P.hhld ? ` · ${fmt(P.hhld)}세대` : ""}
          <div className="muted small">공동주택은 부대·복리시설 동을 포함한 전체 층·면적으로 산정합니다.</div>
        </div>
      ) : (
        <>
          {P.dongs.length > 1 && <div className="muted small pd-cap">체크한 동을 하나의 대상물로 산정 — 연결통로 등으로 하나로 볼 때만 여러 동 체크</div>}
          <table className="pd-tb">
            <thead>
              <tr>
                <th />
                <th>동</th>
                <th>주용도</th>
                <th>층수</th>
                <th>연면적(㎡)</th>
              </tr>
            </thead>
            <tbody>
              {P.dongs.map((d) => (
                <tr key={d.name} className={pick.includes(d.name) ? "on" : ""} onClick={() => toggle(d.name)}>
                  <td>
                    <input type="checkbox" checked={pick.includes(d.name)} readOnly aria-label={`${d.name} 선택`} />
                  </td>
                  <td>{d.name}</td>
                  <td>{d.use}</td>
                  <td>{d.ug ? `B${d.ug}/` : ""}{d.gf}F</td>
                  <td className={d.ok ? "" : "pd-bad"} title={d.ok ? "층별 면적 합계 일치" : `층별 합계 ${fmt(d.sum)}㎡`}>
                    {fmt(d.area)}
                    {d.ok ? "" : " ⚠"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {res && [...res.warn, ...res.unsure.map((u) => `용도 확인: ${u}`), ...res.notes].length > 0 && (
        <ul className="pd-warn">
          {[...res.warn, ...res.unsure.map((u) => `용도 확인: ${u}`), ...res.notes].map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div className="pd-acts">
        <button type="button" className="btn pd-go" disabled={!res} onClick={apply}>
          {house ? "단지 전체로 입력" : pick.length > 1 ? `${pick.length}개 동 합산해 입력` : "이 동으로 입력"}
        </button>
        {done && <span className="pd-ok">입력했습니다 — 아래 내용을 확인하십시오.</span>}
      </div>
      <div className="muted small">PDF는 이 브라우저 안에서만 읽고, 서버로 보내지 않습니다.</div>
    </div>
  );
}
