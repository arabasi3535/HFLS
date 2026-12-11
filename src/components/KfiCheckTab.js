// (v2.67.0) 기타 자료 › 소방용품 확인(공무원용)
//  (v2.67.1) 예시 그림: 한국소방산업기술원 「합격표시안내」·「형식승인」 안내 페이지 그림(public/kfi)
//  (v2.70.0) 서버 조회 대신 기술원 누리집 결과 화면을 이 화면 안(iframe)에 번호가 채워진 채로 띄움
//   · 우리 서버가 기술원에 연결하지 못해(fetch failed) 시스템 안 판정을 접음 — 사용자 브라우저가 기술원에 직접 접속
//   · 기술원 화면은 다른 누리집이라 이 시스템이 내용을 읽지 않음(보여 주기만)
//   · 승인번호·합격표시 칸마다 「초기화」
//  (v2.71.0) 합격표시 — 사진을 찍거나 골라 영문·숫자를 채움(이 기기 안에서만 글자 읽기, src/lib/kcOcr.js)
//  (v2.72.0) 주위 숫자·글자가 섞이지 않게 — 카메라는 네모 안만 잘라 찍고, 고른 사진은 네모로 합격표시만 골라 읽음(MarkCam.js)
import { useRef, useState } from "react";
import { MarkCam, MarkCrop } from "./MarkCam";

const KFI_APRV = "https://www.kfi.or.kr/portal/openDataCtfcnAprv/openDataCtfcnAprv/opnCtfcnAprv.do?menuNo=500362";
const KFI_MARK = "https://www.kfi.or.kr/portal/openData/openData/opnPsmrk.do?menuNo=500336";
const aprvUrl = (no) => `${KFI_APRV}&searchYn=Y&ctfcnNo=${encodeURIComponent(String(no).trim())}#content`;
const markUrl = (pf, pn, pp) =>
  `${KFI_MARK}&${new URLSearchParams({ searchGb: "01", hisMode: "Y", serMode: "Y", prfc: pf, psmrkNo: pn, checkPurpose: pp, serPrfc: pf, serPsmrkNo: pn, serCheckPurpose: pp })}#content`;
// 기술원 승인번호조회에서 확인한 실제 번호(2026. 12. 11.)
const EXAMPLES = [
  ["수소26-45", "소화기"],
  ["감26-108", "감지기"],
  ["수26-62", "수신기"],
  ["유26-168", "유도등"],
  ["완26-2", "완강기"],
];

function Examples({ items }) {
  return (
    <>
      <div className="kc-ex">
        {items.map((x) => (
          <figure key={x.src}>
            <img src={x.src} alt={x.cap} loading="lazy" />
            <figcaption>{x.cap}</figcaption>
          </figure>
        ))}
      </div>
      <div className="kc-ex-src">그림 출처: 한국소방산업기술원 누리집</div>
    </>
  );
}

/** 기술원 결과 화면(이 화면 안) */
function Viewer({ url, title, onClose }) {
  if (!url) return null;
  return (
    <div className="kc-view">
      <div className="kc-view-bar">
        <span className="small muted">{title} — 한국소방산업기술원 누리집 화면</span>
        <span className="kc-view-acts">
          <a className="linklike small" href={url} target="_blank" rel="noreferrer">
            새 창 ↗
          </a>
          <button type="button" className="linklike small" onClick={onClose}>
            닫기
          </button>
        </span>
      </div>
      <iframe key={url} className="kc-frame" src={url} title={title} referrerPolicy="no-referrer" />
    </div>
  );
}

export default function KfiCheckTab() {
  const [no, setNo] = useState("");
  const [aUrl, setAUrl] = useState("");
  const [pf, setPf] = useState("");
  const [pn, setPn] = useState("");
  const [pp, setPp] = useState("009002");
  const [mUrl, setMUrl] = useState("");
  const [ocr, setOcr] = useState(null); // { busy, step, msg, err, img }
  const pickRef = useRef(null);
  const [cam, setCam] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  /** (v2.72.0) 네모로 자른 캔버스(또는 사진 파일) → 글자 읽기 */
  const runOcr = async (src) => {
    const img = src instanceof HTMLCanvasElement ? src.toDataURL("image/jpeg", 0.85) : URL.createObjectURL(src);
    setOcr({ busy: true, step: "글자 읽기 준비 중… (처음 한 번은 읽기 도구 약 7MB를 받습니다)", img });
    try {
      const { readMarkPhoto } = await import("../lib/kcOcr");
      const r = await readMarkPhoto(src, (i, n) => setOcr((o) => ({ ...o, step: `글자 읽는 중… (${i}/${n})` })));
      if (r.pf) setPf(r.pf.slice(0, 12));
      if (r.pn) setPn(r.pn.slice(0, 10));
      setMUrl("");
      setOcr({
        busy: false,
        img,
        msg: r.pf && r.pn ? `읽은 값: ${r.pf} ${r.pn} — 증지와 같은지 확인한 뒤 「기술원에서 보기」를 누르십시오.` : r.pn ? `숫자만 읽었습니다(${r.pn}) — 영문을 직접 넣으십시오.` : "",
        raw: r.text,
        err: r.pf || r.pn ? "" : "글자를 읽지 못했습니다 — 네모를 합격표시에 더 딱 맞추거나(영문·숫자만), 흔들림·빛 반사 없이 다시 찍거나 직접 입력하십시오.",
      });
    } catch (err) {
      setOcr({ busy: false, img, err: `글자 읽기 도구를 불러오지 못했습니다(${(err && err.message) || err}) — 직접 입력하십시오.` });
    }
  };
  const onPick = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (f) setCropFile(f);
  };

  const showA = (n = no) => {
    if (String(n).trim()) setAUrl(aprvUrl(n));
  };
  const resetA = () => {
    setNo("");
    setAUrl("");
  };
  const showM = () => {
    if (pf && pn) setMUrl(markUrl(pf, pn, pp));
  };
  const resetM = () => {
    setPf("");
    setPn("");
    setPp("009002");
    setMUrl("");
    setOcr(null);
  };

  return (
    <div className="info kc">
      <div className="card prose">
        <div className="kc-h">
          <span className="kc-no">1</span>
          <b>승인번호</b>
          <span className="kc-sub">모델(형식)마다 하나</span>
        </div>
        <p className="kc-desc">형식승인·성능인증을 받은 모델에 부여되는 번호입니다. 같은 모델이면 모든 제품이 같은 번호이며, 명판에 적혀 있습니다.</p>
        <div className="kc-eg">
          <span className="muted small">예시</span>
          {EXAMPLES.map(([n, k]) => (
            <button key={n} type="button" className="kc-chip" onClick={() => setNo(n)} title={`${k} — 눌러서 입력`}>
              {n} <span>{k}</span>
            </button>
          ))}
        </div>
        <form
          className="kc-row"
          onSubmit={(e) => {
            e.preventDefault();
            showA();
          }}
        >
          <input value={no} onChange={(e) => setNo(e.target.value)} placeholder="예: 감26-108" aria-label="승인번호" maxLength={40} />
          <button type="submit" className="btn on" disabled={!no.trim()}>
            기술원에서 보기
          </button>
          <button type="button" className="btn" onClick={resetA} disabled={!no && !aUrl}>
            초기화
          </button>
        </form>
        <Viewer url={aUrl} title="승인번호조회" onClose={() => setAUrl("")} />
      </div>

      <div className="card prose">
        <div className="kc-h">
          <span className="kc-no">2</span>
          <b>합격표시</b>
          <span className="kc-sub">제품 1개마다 하나</span>
        </div>
        <p className="kc-desc">제품검사(방염은 방염성능검사)에 합격한 제품 하나하나에 붙이는 증지·각인입니다. 영문과 일련번호로 되어 있어 제품마다 번호가 다릅니다.</p>
        <Examples
          items={[
            { src: "/kfi/mark-position.png", cap: "부착 위치 예(소화기 명판)" },
            { src: "/kfi/mark-kc.png", cap: "형식승인 제품검사(KC)" },
            { src: "/kfi/mark-flame.png", cap: "방염성능검사(KC 방염)" },
            { src: "/kfi/mark-kfi.png", cap: "KFI인정 제품검사(KFI)" },
          ]}
        />
        <div className="kc-photo">
          <button type="button" className="btn" onClick={() => setCam(true)} disabled={ocr && ocr.busy}>
            📷 사진 찍기
          </button>
          <button type="button" className="btn" onClick={() => pickRef.current && pickRef.current.click()} disabled={ocr && ocr.busy}>
            🖼 사진 고르기
          </button>
          <span className="muted small">네모 안에 합격표시만 넣으면 영문·숫자를 자동으로 채웁니다(사진은 이 기기 안에서만 읽음)</span>
          <input ref={pickRef} type="file" accept="image/*" hidden onChange={onPick} />
        </div>
        {cam && (
          <MarkCam
            onShot={(c) => {
              setCam(false);
              runOcr(c);
            }}
            onFile={(f) => {
              setCam(false);
              setCropFile(f);
            }}
            onClose={() => setCam(false)}
          />
        )}
        {cropFile && (
          <MarkCrop
            file={cropFile}
            onCrop={(c) => {
              setCropFile(null);
              runOcr(c);
            }}
            onClose={() => setCropFile(null)}
          />
        )}
        {ocr && (
          <div className="kc-ocr">
            {ocr.img && <img src={ocr.img} alt="찍은 합격표시" />}
            <div className="small">
              {ocr.busy && <span className="muted">{ocr.step}</span>}
              {ocr.msg && <span>{ocr.msg}</span>}
              {ocr.err && <span className="kc-ocr-err">{ocr.err}</span>}
              {ocr.raw && !ocr.busy && (
                <details className="kc-ocr-raw">
                  <summary>읽은 글자 그대로 보기</summary>
                  <pre>{ocr.raw}</pre>
                </details>
              )}
            </div>
          </div>
        )}
        <form
          className="kc-row kc-mark"
          onSubmit={(e) => {
            e.preventDefault();
            showM();
          }}
        >
          <label>
            영문
            <input value={pf} onChange={(e) => setPf(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} placeholder="예: BEVH" maxLength={12} aria-label="합격번호 영문" />
          </label>
          <label>
            숫자
            <input value={pn} onChange={(e) => setPn(e.target.value.replace(/\D/g, ""))} placeholder="예: 05047" inputMode="numeric" maxLength={10} aria-label="합격번호 숫자" />
          </label>
          <label>
            조회목적
            <select value={pp} onChange={(e) => setPp(e.target.value)} aria-label="조회목적">
              <option value="009001">감리</option>
              <option value="009002">소방검사</option>
              <option value="009003">소비자</option>
              <option value="009004">기타</option>
            </select>
          </label>
          <button type="submit" className="btn on" disabled={!pf || !pn}>
            기술원에서 보기
          </button>
          <button type="button" className="btn" onClick={resetM} disabled={!pf && !pn && !mUrl && !ocr}>
            초기화
          </button>
        </form>
        <div className="muted small kc-note">기술원은 합격표시 조회 때 조회목적과 날짜를 기록합니다. 결과의 제품명을 누르면 승인번호·검사일·종합판정이 나옵니다.</div>
        <Viewer url={mUrl} title="합격표시조회" onClose={() => setMUrl("")} />
      </div>
    </div>
  );
}
