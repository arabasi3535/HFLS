// (v2.66.0) QR 찍기 — 요약본 QR을 카메라(휴대폰·PC 웹캠)나 사진으로 읽어 검토 화면을 되살림
//  · 카메라 허용은 브라우저가 묻는 창으로 받음(https에서만 동작) — 영상은 이 화면 안에서만 읽고 저장·전송하지 않음
//  · 읽기: BarcodeDetector(되는 브라우저) → 안 되면 jsQR(필요할 때만 불러옴)
//  · (v2.66.2) 인식률: 고해상도 요청·연속 초점, 가운데 네모를 원래 해상도로 잘라 읽기(전체 화면 축소와 번갈아),
//    확대(카메라가 지원하면), 「사진 찍기」(휴대폰 카메라 앱으로 찍은 선명한 사진을 읽음)
import { useEffect, useRef, useState } from "react";
import { useBack } from "../lib/backNav";
import { useCloseWhenHidden } from "../lib/panel";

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

/** 캔버스(또는 영상) → QR 글자(없으면 "") — src를 주면 BarcodeDetector는 원본(영상)으로 읽음 */
async function decode(canvas, src) {
  const d = await getDetector();
  if (d) {
    try {
      const r = await d.detect(src || canvas);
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
  useBack(true, onClose); // (v2.74.0) 휴대폰 뒤로가기 → 창 닫기
  useCloseWhenHidden(onClose); // (v2.38.25) 다른 탭으로 가면 카메라 끄고 닫음
  const video = useRef(null);
  const canvas = useRef(null);
  const fileRef = useRef(null);
  const shotRef = useRef(null);
  const trackRef = useRef(null);
  const [state, setState] = useState({ live: false, err: "", note: "카메라를 여는 중…" });
  const [zoom, setZoom] = useState(null); // {steps, v} — 카메라가 확대를 지원할 때만

  useEffect(() => {
    let stream = null;
    let timer = 0;
    let alive = true;
    const stop = () => {
      alive = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    let n = 0;
    const tick = async () => {
      if (!alive) return;
      const v = video.current;
      const c = canvas.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        const W = v.videoWidth;
        const H = v.videoHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        // 차례대로: ① 가운데 네모(짧은 변의 75%) 원래 해상도 ② 가운데 50%를 크게 키워(멀리서 작게 찍힐 때) ③ 전체를 1280px 이하로
        const step = n++ % 3;
        if (step < 2) {
          const s = Math.round(Math.min(W, H) * (step === 0 ? 0.75 : 0.5));
          const out = step === 0 ? Math.min(s, 1100) : Math.min(1000, s * 2.5);
          c.width = c.height = Math.round(out);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(v, (W - s) / 2, (H - s) / 2, s, s, 0, 0, c.width, c.height);
        } else {
          const k = Math.min(1, 1280 / Math.max(W, H));
          c.width = Math.round(W * k);
          c.height = Math.round(H * k);
          ctx.drawImage(v, 0, 0, c.width, c.height);
        }
        const t = await decode(c, v);
        if (t && alive) {
          stop();
          return onText(t);
        }
      }
      timer = setTimeout(tick, 120);
    };
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return setState({ live: false, err: "이 브라우저에서는 카메라를 쓸 수 없습니다 — 「사진으로 고르기」를 쓰십시오.", note: "" });
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!alive) return stop();
        const v = video.current;
        v.setAttribute("playsinline", "true"); // 아이폰 — 전체 화면으로 튀지 않게
        v.srcObject = stream;
        await v.play();
        // 연속 초점(지원하는 카메라만) · 확대 범위
        const tr = stream.getVideoTracks()[0];
        trackRef.current = tr;
        try {
          const cap = tr.getCapabilities ? tr.getCapabilities() : {};
          if (cap.focusMode && cap.focusMode.includes("continuous")) await tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
          if (cap.zoom && cap.zoom.max > cap.zoom.min) {
            // (v2.66.4) 기본 2배 — 1배·광각으로는 QR이 작게 잡혀 잘 안 찍힘(실기기 확인: 2배에서 바로 인식)
            const lo = Math.max(cap.zoom.min, 1);
            const hi = Math.min(cap.zoom.max, 4);
            const steps = [1, 2, 3].map((x) => Math.min(hi, Math.max(lo, x))).filter((x, i, a) => a.indexOf(x) === i);
            const def = steps.includes(Math.min(hi, 2)) ? Math.min(hi, 2) : steps[steps.length - 1];
            let v = def;
            try {
              await tr.applyConstraints({ advanced: [{ zoom: def }] });
            } catch (e) {
              v = (tr.getSettings && tr.getSettings().zoom) || lo; // 못 바꾸면 지금 값
            }
            setZoom({ steps, v });
          }
        } catch (e) {
          /* 지원하지 않으면 그대로 */
        }
        setState({ live: true, err: "", note: "QR을 네모 안에 맞추십시오 — 안 찍히면 배율을 바꾸거나 「사진 찍기」" });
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
      for (const max of [1600, 1000, 2400, 700]) {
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
          {/* (v2.66.4) 확대 — 지금 배율이 눌린 모양으로 보이게(1배 · 2배 · 3배), 기본 2배 */}
          {zoom && zoom.steps.length > 1 && (
            <span className="qs-zoom" role="group" aria-label="확대">
              {zoom.steps.map((x) => (
                <button
                  key={x}
                  type="button"
                  className={Math.abs(x - zoom.v) < 0.05 ? "on" : ""}
                  aria-pressed={Math.abs(x - zoom.v) < 0.05}
                  onClick={async () => {
                    try {
                      await trackRef.current.applyConstraints({ advanced: [{ zoom: x }] });
                      setZoom({ ...zoom, v: x });
                    } catch (e) {
                      /* 무시 */
                    }
                  }}
                >
                  {Math.round(x * 10) / 10}배
                </button>
              ))}
            </span>
          )}
          <button type="button" className="btn small" onClick={() => shotRef.current && shotRef.current.click()} title="휴대폰 카메라 앱으로 찍은 사진을 읽음(초점이 잘 맞음)">
            사진 찍기
          </button>
          <input
            ref={shotRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              fromPhoto(e.target.files[0]);
              e.target.value = "";
            }}
          />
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
