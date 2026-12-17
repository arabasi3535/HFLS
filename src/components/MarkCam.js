// (v2.72.0) 합격표시 찍기 — 네모 안(합격표시만)을 잘라 글자 읽기에 넘김
//  · 실기기 문제: 소화기 명판에는 합격표시 말고도 숫자·글자가 많아 사진 전체를 읽으면 엉뚱한 값이 섞임,
//    너무 가까이 대면 초점이 안 맞음 → 한 뼘쯤 떨어져 확대(2·3배)하고 네모 안만 잘라 읽음
//  · MarkCam: 카메라 화면 + 네모 안내 + 확대(카메라가 지원하면 카메라 확대, 아니면 화면 확대) + 「찍기」
//  · MarkCrop: 고른 사진(또는 카메라 앱으로 찍은 사진) 위에서 네모를 옮기고 크기를 바꿔 합격표시만 고름
//  · 영상·사진은 이 화면 안에서만 쓰고 저장하거나 보내지 않음
import { useEffect, useRef, useState } from "react";
import { useBack } from "../lib/backNav";
import { useCloseWhenHidden } from "../lib/panel";

const camError = (e) => {
  const n = (e && e.name) || "";
  if (n === "NotAllowedError" || n === "SecurityError") return "카메라 사용이 차단되어 있습니다 — 주소창(앱은 설정 › 사이트 권한)에서 카메라를 허용하거나 「사진 고르기」를 쓰십시오.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "쓸 수 있는 카메라가 없습니다 — 「사진 고르기」를 쓰십시오.";
  if (n === "NotReadableError") return "다른 프로그램이 카메라를 쓰고 있습니다 — 그 프로그램을 닫고 다시 여십시오.";
  return "카메라를 열지 못했습니다 — 「카메라 앱으로 찍기」나 「사진 고르기」를 쓰십시오.";
};
const GUIDE = 0.6; // 네모 한 변 = 화면 너비의 60%

/** 원본(이미지·영상)의 한 부분 → 읽기용 캔버스(한 변 최소 900px 안팎으로 키움) */
function cut(src, sx, sy, sw, sh) {
  const k = Math.min(3, Math.max(1, 900 / Math.max(sw, sh)));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

export function MarkCam({ onShot, onFile, onClose }) {
  useBack(true, onClose); // (v2.74.0) 휴대폰 뒤로가기 → 창 닫기
  useCloseWhenHidden(onClose); // (v2.38.25) 다른 탭으로 가면 카메라 끄고 닫음
  const video = useRef(null);
  const box = useRef(null);
  const trackRef = useRef(null);
  const shotRef = useRef(null);
  const [state, setState] = useState({ live: false, err: "", note: "카메라를 여는 중…" });
  const [zoom, setZoom] = useState({ hw: false, steps: [1, 2, 3], v: 3 }); // hw: 카메라 확대, 아니면 화면 확대 · (v2.72.1) 처음 3배

  useEffect(() => {
    let stream = null;
    let alive = true;
    const stop = () => {
      alive = false;
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return setState({ live: false, err: "이 브라우저에서는 카메라를 쓸 수 없습니다 — 「카메라 앱으로 찍기」나 「사진 고르기」를 쓰십시오.", note: "" });
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!alive) return stop();
        const v = video.current;
        v.setAttribute("playsinline", "true");
        v.srcObject = stream;
        await v.play();
        const tr = stream.getVideoTracks()[0];
        trackRef.current = tr;
        try {
          const cap = tr.getCapabilities ? tr.getCapabilities() : {};
          if (cap.focusMode && cap.focusMode.includes("continuous")) await tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
          if (cap.zoom && cap.zoom.max > cap.zoom.min) {
            const lo = Math.max(cap.zoom.min, 1);
            const hi = Math.min(cap.zoom.max, 4);
            const steps = [1, 2, 3].map((x) => Math.min(hi, Math.max(lo, x))).filter((x, i, a) => a.indexOf(x) === i);
            const def = steps[steps.length - 1]; // (v2.72.1) 처음 3배(카메라가 3배까지 안 되면 가장 큰 배율)
            await tr.applyConstraints({ advanced: [{ zoom: def }] }).catch(() => {});
            setZoom({ hw: true, steps, v: (tr.getSettings && tr.getSettings().zoom) || def });
          }
        } catch (e) {
          /* 확대·초점 지원 안 함 — 화면 확대로 */
        }
        setState({ live: true, err: "", note: "한 뼘쯤 떨어져 초점을 맞추고, 합격표시만 네모 안에 가득 차게 맞춘 뒤 「찍기」" });
      } catch (e) {
        if (alive) setState({ live: false, err: camError(e), note: "" });
      }
    })();
    return stop;
  }, []);

  const setZ = async (x) => {
    if (zoom.hw) {
      try {
        await trackRef.current.applyConstraints({ advanced: [{ zoom: x }] });
        setZoom({ ...zoom, v: x });
      } catch (e) {
        /* 무시 */
      }
    } else setZoom({ ...zoom, v: x });
  };

  /** 화면의 네모 → 영상 좌표로 잘라 넘김(object-fit: cover · 화면 확대 반영) */
  const shoot = () => {
    const v = video.current;
    const b = box.current;
    if (!v || !b || !v.videoWidth) return;
    const W = v.videoWidth;
    const H = v.videoHeight;
    const cw = b.clientWidth;
    const ch = b.clientHeight;
    const z = zoom.hw ? 1 : zoom.v;
    const s = Math.max(cw / W, ch / H) * z; // 영상 1px이 화면에서 몇 px인지
    const g = cw * GUIDE; // 네모 한 변(화면)
    const side = g / s; // 네모 한 변(영상)
    const sx = W / 2 - side / 2;
    const sy = H / 2 - side / 2;
    onShot(cut(v, Math.max(0, sx), Math.max(0, sy), Math.min(side, W), Math.min(side, H)));
  };

  return (
    <div className="qs-bg" onClick={onClose}>
      <div className="qs" role="dialog" aria-modal="true" aria-label="합격표시 찍기" onClick={(e) => e.stopPropagation()}>
        <div className="qs-h">
          <b>합격표시 찍기</b>
          <button type="button" className="qs-x" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div ref={box} className={`qs-cam mc-cam${state.live ? " live" : ""}`}>
          <video ref={video} muted playsInline style={zoom.hw || zoom.v === 1 ? undefined : { transform: `scale(${zoom.v})` }} />
          {state.live && <span className="qs-frame mc-frame" aria-hidden="true" />}
        </div>
        {state.note && <div className="qs-note">{state.note}</div>}
        {state.err && <div className="pd-err">{state.err}</div>}
        <div className="qs-acts">
          {state.live && (
            <span className="qs-zoom" role="group" aria-label="확대">
              {zoom.steps.map((x) => (
                <button key={x} type="button" className={Math.abs(x - zoom.v) < 0.05 ? "on" : ""} aria-pressed={Math.abs(x - zoom.v) < 0.05} onClick={() => setZ(x)}>
                  {Math.round(x * 10) / 10}배
                </button>
              ))}
            </span>
          )}
          {state.live && (
            <button type="button" className="btn on mc-shoot" onClick={shoot}>
              찍기
            </button>
          )}
          <button type="button" className="btn small" onClick={() => shotRef.current && shotRef.current.click()} title="휴대폰 카메라 앱으로 찍고(초점이 잘 맞음) 사진 위에서 합격표시만 고름">
            카메라 앱으로 찍기
          </button>
          <input
            ref={shotRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              e.target.value = "";
              if (f) onFile(f);
            }}
          />
        </div>
        <div className="muted small">카메라 영상은 이 화면 안에서만 쓰고 저장하거나 보내지 않습니다.</div>
      </div>
    </div>
  );
}

/** 사진 위에서 정사각형 네모를 옮기고(끌기) 크기를 바꿔(모서리·막대) 합격표시만 고름 */
export function MarkCrop({ file, onCrop, onClose }) {
  useBack(true, onClose); // (v2.74.0) 휴대폰 뒤로가기 → 창 닫기
  const [img, setImg] = useState(null); // { el, url, w, h }
  const wrap = useRef(null);
  const [sq, setSq] = useState(null); // 화면 좌표 { x, y, s }
  const drag = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => setImg({ el, url, w: el.naturalWidth, h: el.naturalHeight });
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // 처음 네모: 가운데, 짧은 변의 45%
  const onImgLoad = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = Math.min(r.width, r.height) * 0.45;
    setSq({ x: (r.width - s) / 2, y: (r.height - s) / 2, s });
  };
  const dims = () => {
    const el = wrap.current && wrap.current.querySelector("img");
    return el ? { w: el.clientWidth, h: el.clientHeight } : { w: 1, h: 1 };
  };
  const clamp = (q) => {
    const { w, h } = dims();
    const s = Math.max(40, Math.min(q.s, w, h));
    return { s, x: Math.max(0, Math.min(q.x, w - s)), y: Math.max(0, Math.min(q.y, h - s)) };
  };
  const down = (mode) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, px: e.clientX, py: e.clientY, q: sq };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (d.mode === "move") setSq(clamp({ ...d.q, x: d.q.x + dx, y: d.q.y + dy }));
    else setSq(clamp({ ...d.q, s: d.q.s + Math.max(dx, dy) }));
  };
  const up = () => {
    drag.current = null;
  };
  const read = () => {
    if (!img || !sq) return;
    const { w } = dims();
    const k = img.w / w; // 화면 1px → 원본 px
    onCrop(cut(img.el, sq.x * k, sq.y * k, sq.s * k, sq.s * k));
  };

  return (
    <div className="qs-bg" onClick={onClose}>
      <div className="qs mc-crop" role="dialog" aria-modal="true" aria-label="합격표시 고르기" onClick={(e) => e.stopPropagation()}>
        <div className="qs-h">
          <b>합격표시만 네모 안에</b>
          <button type="button" className="qs-x" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div ref={wrap} className="mc-wrap" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="mc-stage">
            {img && <img src={img.url} alt="고른 사진" onLoad={onImgLoad} draggable={false} />}
            {sq && (
              <div className="mc-sq" style={{ left: sq.x, top: sq.y, width: sq.s, height: sq.s }} onPointerDown={down("move")}>
                <span className="mc-handle" onPointerDown={down("size")} aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
        {sq && (
          <label className="mc-size small">
            네모 크기
            <input type="range" min="40" max={Math.round(Math.min(dims().w, dims().h)) || 400} value={Math.round(sq.s)} onChange={(e) => setSq(clamp({ x: sq.x + (sq.s - +e.target.value) / 2, y: sq.y + (sq.s - +e.target.value) / 2, s: +e.target.value }))} />
          </label>
        )}
        <div className="qs-note">네모를 끌어 합격표시 위에 놓고, 모서리(또는 막대)로 크기를 맞추십시오 — 영문·숫자만 들어오게.</div>
        <div className="qs-acts">
          <button type="button" className="btn on" onClick={read} disabled={!sq}>
            이 부분 읽기
          </button>
          <button type="button" className="btn small" onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
