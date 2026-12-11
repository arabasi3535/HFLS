// (v2.66.0) QR 찍기 — 요약본 QR을 카메라(휴대폰·PC 웹캠)나 사진으로 읽어 검토 화면을 되살림
//  · 카메라 허용은 브라우저가 묻는 창으로 받음(https에서만 동작) — 영상은 이 화면 안에서만 읽고 저장·전송하지 않음
//  · 읽기: BarcodeDetector(되는 브라우저) → 안 되면 jsQR(필요할 때만 불러옴)
import { useEffect, useRef, useState } from "react";

let jsqr = null;
const loadJsQR = async () => (jsqr = jsqr || (await import("jsqr")).default);
let detector;
const getDetector = async () => {
  if (detector !== undefined) return detector;
  detector = null;
  try {
    if ("BarcodeDetector" in window) {
      const fm = await window.BarcodeDetector.getSupportedFormats();
      if (fm.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    }
  } catch (e) {
    detector = null;
  }
  return detector;
};

/** 캔버스 그림 → QR 글자(없으면 "") */
async function decode(canvas) {
  const d = await getDetector();
  if (d) {
    try {
      const r = await d.detect(canvas);
      if (r && r[0] && r[0].rawValue) return r[0].rawValue;
    } catch (e) {
      /* jsQR로 */
    }
  }
  const J = await loadJsQR();
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const q = J(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
  return q ? q.data : "";
}

const camError = (e) => {
  const n = (e && e.name) || "";
  if (n === "NotAllowedError" || n === "SecurityError") return "카메라 사용이 차단되어 있습니다 — 주소창(앱은 설정 › 사이트 권한)에서 카메라를 허용하거나 「사진으로 고르기」를 쓰십시오.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "쓸 수 있는 카메라가 없습니다 — 「사진으로 고르기」를 쓰십시오.";
  if (n === "NotReadableError") return "다른 프로그램이 카메라를 쓰고 있습니다 — 그 프로그램을 닫고 다시 여십시오.";
  return "카메라를 열지 못했습니다 — 「사진으로 고르기」를 쓰십시오.";
};

export default function QrScan({ onText, onClose }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const fileRef = useRef(null);
  const [state, setState] = useState({ live: false, err: "", note: "카메라를 여는 중…" });

  useEffect(() => {
    let stream = null;
    let timer = 0;
    let alive = true;
    const stop = () => {
      alive = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    const tick = async () => {
      if (!alive) return;
      const v = video.current;
      const c = canvas.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * k);
        c.height = Math.round(v.videoHeight * k);
        c.getContext("2d", { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height);
        const t = await decode(c);
        if (t && alive) {
          stop();
          return onText(t);
        }
      }
      timer = setTimeout(tick, 180);
    };
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return setState({ live: false, err: "이 브라우저에서는 카메라를 쓸 수 없습니다 — 「사진으로 고르기」를 쓰십시오.", note: "" });
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!alive) return stop();
        const v = video.current;
        v.srcObject = stream;
        v.setAttribute("playsinline", "true"); // 아이폰 — 전체 화면으로 튀지 않게
        await v.play();
        setState({ live: true, err: "", note: "요약본 QR을 네모 안에 맞추십시오" });
        tick();
      } catch (e) {
        if (alive) setState({ live: false, err: camError(e), note: "" });
      }
    })();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fromPhoto = async (file) => {
    if (!file) return;
    setState((s) => ({ ...s, err: "", note: "사진에서 QR을 찾는 중…" }));
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = url;
      });
      const c = canvas.current;
      for (const max of [1600, 1000, 2400]) {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d", { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
        const t = await decode(c);
        if (t) {
          URL.revokeObjectURL(url);
          return onText(t);
        }
      }
      URL.revokeObjectURL(url);
      setState((s) => ({ ...s, note: "", err: "사진에서 QR을 찾지 못했습니다 — QR이 크고 선명하게 나오도록 다시 찍으십시오." }));
    } catch (e) {
      setState((s) => ({ ...s, note: "", err: "사진을 열지 못했습니다." }));
    }
  };

  return (
    <div className="qs-bg" onClick={onClose}>
      <div className="qs" role="dialog" aria-modal="true" aria-label="QR 찍기" onClick={(e) => e.stopPropagation()}>
        <div className="qs-h">
          <b>QR 찍기</b>
          <button type="button" className="qs-x" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className={`qs-cam${state.live ? " live" : ""}`}>
          <video ref={video} muted playsInline />
          {state.live && <span className="qs-frame" aria-hidden="true" />}
        </div>
        <canvas ref={canvas} hidden />
        {state.note && <div className="qs-note">{state.note}</div>}
        {state.err && <div className="pd-err">{state.err}</div>}
        <div className="qs-acts">
          <button type="button" className="btn small" onClick={() => fileRef.current && fileRef.current.click()}>
            사진으로 고르기
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              fromPhoto(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </div>
        <div className="muted small">카메라 영상은 이 화면 안에서만 읽고 저장하거나 보내지 않습니다.</div>
      </div>
    </div>
  );
}
