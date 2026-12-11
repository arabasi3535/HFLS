// (v2.63.0) 신축 건축물 › 허가서 PDF로 채우기 — 파일을 넣기 전에는 한 줄만 보임
// (v2.65.0) 신축·기존 건축물 › PDF로 채우기 — 이 시스템 요약본 PDF도 받아 입력을 되살림
//  · 요약본: 복원 코드(v2.65.0~ 인쇄본)가 있으면 입력·검토 선택 그대로, 없으면(옛 인쇄본) 보이는 글자로 되살림
//  · PDF는 이 브라우저 안에서만 읽음(서버로 보내거나 저장하지 않음)
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { rowsOf } from "../lib/pdfRows";
import { parsePermit, permitToInput } from "../law/permitPdf";
import { findRestore, readShareText } from "../lib/share";
import { isSummaryText, parseSummary } from "../lib/summaryPdf";
import { EMPTY } from "./Wizard";

const QrScan = lazy(() => import("./QrScan")); // (v2.66.0) QR 찍기 — 누를 때만 불러옴

// 다른 탭(신축↔기존)으로 되살리면 그 탭에서 결과 문구를 보여 주기 위해 잠시 보관
let carry = null;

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

export default function PermitDrop({ mode = "new", onApply, onRestore, hasInput }) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState(() => {
    const c = carry && carry.mode === mode ? carry.msg : null;
    carry = null;
    return c;
  });
  const [P, setP] = useState(null);
  const [pick, setPick] = useState([]);
  const [done, setDone] = useState(false);
  const [scan, setScan] = useState(false);
  // (v2.66.1) 초기화 등으로 입력이 비면 「되살렸습니다」·「입력했습니다」 문구도 지움
  useEffect(() => {
    if (hasInput) return;
    setMsg(null);
    setDone(false);
    setErr("");
  }, [hasInput]);
  const fileRef = useRef(null);

  // 되살린 뒤 문구 — 다른 탭이면 그 탭에서 보여 줌
  const restored = (r, how) => {
    const ok = onRestore && onRestore(r);
    if (!ok) return;
    const where = r.mode === "existing" ? "기존 건축물" : "신축 건축물";
    const m = { text: how(where), miss: r.miss || [] };
    if (r.mode !== mode) carry = { mode: r.mode, msg: m };
    else setMsg(m);
  };
  // (v2.66.0) QR 글자 → 검토 화면
  const fromQr = (text) => {
    setScan(false);
    setErr("");
    setMsg(null);
    const r = readShareText(text);
    if (!r || !r.input || !r.input.use) return setErr("이 시스템 요약본의 QR이 아닙니다.");
    restored({ ...r, sel: r.sel || {} }, (w) => `QR에서 ${w} 입력${r.sel ? "과 검토 선택" : ""}을 그대로 되살렸습니다.`);
  };

  const load = async (file) => {
    setErr("");
    setMsg(null);
    setDone(false);
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return setErr("PDF 파일만 넣을 수 있습니다.");
    setBusy(true);
    try {
      const pages = await readPdf(file);
      const text = pages.flat().map((r) => r.text).join("\n");
      // ① 이 시스템 요약본 — 복원 코드 → 없으면 보이는 글자
      const rc = findRestore(text);
      const sm = rc ? null : isSummaryText(text) ? parseSummary(pages) : null;
      if (rc || sm) {
        const r = rc || sm;
        if (!r.input.use) throw new Error("요약본에서 대상물 분류를 읽지 못했습니다 — 직접 고르십시오.");
        restored(rc ? { ...r, miss: [] } : r, (where) => (rc ? `요약본에서 ${where} 입력과 검토 선택을 그대로 되살렸습니다.` : `요약본 글자로 ${where} 입력을 되살렸습니다(복원 코드가 없는 이전 인쇄본).`));
        setBusy(false);
        return;
      }
      // ② 세움터 허가서
      const r = parsePermit(pages);
      if (r.error) throw new Error("세움터 건축허가·주택사업계획 신청서 또는 이 시스템 요약본 PDF만 읽을 수 있습니다.");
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
        <span className="pd-wm" aria-hidden="true">
          PDF를 여기에 끌어다 놓기
        </span>
        <div className="pd-row">
          <button type="button" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}>
            {busy ? "PDF 읽는 중…" : "PDF로 채우기"}
          </button>
          <button type="button" className="pd-qr" onClick={() => setScan(true)} disabled={busy} title="요약본에 인쇄된 QR을 카메라나 사진으로 읽기">
            QR 찍기
          </button>
        </div>
        <div className="pd-desc">세움터 건축허가·주택사업계획 신청서 또는 이 시스템에서 받은 요약본 PDF를 올리면 입력이 채워집니다 · 요약본 QR은 「QR 찍기」로</div>
        {scan && (
          <Suspense fallback={null}>
            <QrScan onText={fromQr} onClose={() => setScan(false)} />
          </Suspense>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            load(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {msg && (
          <div className="pd-done">
            ✓ {msg.text}
            {msg.miss && msg.miss.length > 0 && <span className="pd-miss"> 다시 확인: {msg.miss.join(" · ")}</span>}
          </div>
        )}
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
        {done && <span className="pd-ok">{mode === "existing" ? "입력했습니다 — 건축허가일을 넣고 내용을 확인하십시오." : "입력했습니다 — 아래 내용을 확인하십시오."}</span>}
      </div>
      <div className="muted small">PDF는 이 브라우저 안에서만 읽고, 서버로 보내지 않습니다.</div>
    </div>
  );
}
