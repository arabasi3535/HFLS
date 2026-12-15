// (v2.73.2) 지적사항 사진에 동그라미·네모 표시 — 끌어서 그림, 되돌리기, 다시 열면 원본 위에 그린 표시가 그대로(원본은 따로 보관)
import { useEffect, useRef, useState } from "react";

const COLORS = ["#e53935", "#ffd600"];
const lw = (w, h) => Math.max(5, Math.round(Math.max(w, h) * 0.01));

/** 원본 이미지 + 표시 → 캔버스에 그림(좌표는 0~1) */
export function drawMarks(ctx, w, h, shapes) {
  for (const s of shapes) {
    const x = Math.min(s.x1, s.x2) * w;
    const y = Math.min(s.y1, s.y2) * h;
    const bw = Math.abs(s.x2 - s.x1) * w;
    const bh = Math.abs(s.y2 - s.y1) * h;
    ctx.lineWidth = lw(w, h);
    ctx.strokeStyle = s.c;
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = lw(w, h);
    ctx.beginPath();
    if (s.t === "rect") ctx.rect(x, y, bw, bh);
    else ctx.ellipse(x + bw / 2, y + bh / 2, Math.max(1, bw / 2), Math.max(1, bh / 2), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

export default function PhotoMark({ src, shapes: initial, onDone, onClose }) {
  const cv = useRef(null);
  const imgRef = useRef(null);
  const [shapes, setShapes] = useState(initial || []);
  const [tool, setTool] = useState("circle");
  const [color, setColor] = useState(COLORS[0]);
  const [live, setLive] = useState(null);
  const drag = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(src);
    const im = new Image();
    im.onload = () => {
      imgRef.current = im;
      const c = cv.current;
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      paint(initial || [], null);
    };
    im.src = url;
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const paint = (list, cur) => {
    const c = cv.current;
    const im = imgRef.current;
    if (!c || !im) return;
    const g = c.getContext("2d");
    g.drawImage(im, 0, 0, c.width, c.height);
    drawMarks(g, c.width, c.height, cur ? [...list, cur] : list);
  };
  useEffect(() => paint(shapes, live));

  const pt = (e) => {
    const r = cv.current.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const down = (e) => {
    e.preventDefault();
    if (cv.current.setPointerCapture) cv.current.setPointerCapture(e.pointerId);
    const p = pt(e);
    drag.current = p;
    setLive({ t: tool, c: color, x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };
  const move = (e) => {
    if (!drag.current) return;
    const p = pt(e);
    setLive((s) => (s ? { ...s, x2: p.x, y2: p.y } : s));
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    setLive((s) => {
      if (s && Math.abs(s.x2 - s.x1) > 0.02 && Math.abs(s.y2 - s.y1) > 0.02) setShapes((l) => [...l, s]);
      return null;
    });
  };
  const done = () => {
    const c = cv.current;
    paint(shapes, null);
    c.toBlob((b) => b && onDone(b, shapes), "image/jpeg", 0.86);
  };

  return (
    <div className="qs-bg pm-bg" onClick={onClose}>
      <div className="qs pm" role="dialog" aria-modal="true" aria-label="사진에 표시" onClick={(e) => e.stopPropagation()}>
        <div className="pm-bar">
          <span className="pm-seg" role="group" aria-label="모양">
            <button type="button" className={tool === "circle" ? "on" : ""} onClick={() => setTool("circle")}>
              ○ 동그라미
            </button>
            <button type="button" className={tool === "rect" ? "on" : ""} onClick={() => setTool("rect")}>
              □ 네모
            </button>
          </span>
          <span className="pm-colors" role="group" aria-label="색">
            {COLORS.map((c) => (
              <button key={c} type="button" className={color === c ? "on" : ""} style={{ background: c }} onClick={() => setColor(c)} aria-label={c === COLORS[0] ? "빨강" : "노랑"} />
            ))}
          </span>
        </div>
        <div className="pm-wrap">
          <canvas ref={cv} className="pm-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        </div>
        <div className="pm-acts">
          <button type="button" className="btn" onClick={() => setShapes((l) => l.slice(0, -1))} disabled={!shapes.length}>
            되돌리기
          </button>
          <button type="button" className="btn" onClick={() => setShapes([])} disabled={!shapes.length}>
            다 지우기
          </button>
          <button type="button" className="btn on" onClick={done}>
            완료
          </button>
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
