// (v2.73.2) 지적사항 사진에 동그라미·네모 표시 — 끌어서 그림, 되돌리기, 다시 열면 원본 위에 그린 표시가 그대로(원본은 따로 보관)
// (v2.73.6) 그린 표시 안을 누르고 끌면 옮김(빈 곳을 끌면 새로 그림), 옮기기도 되돌리기로 취소
import { useEffect, useRef, useState } from "react";
import { useBack } from "../lib/backNav";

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

/** 점 p(0~1)가 표시 s 안(테두리 둘레 여유 tx·ty 포함)에 있는지 */
function hit(p, s, tx, ty) {
  const x1 = Math.min(s.x1, s.x2), x2 = Math.max(s.x1, s.x2);
  const y1 = Math.min(s.y1, s.y2), y2 = Math.max(s.y1, s.y2);
  if (s.t === "rect") return p.x >= x1 - tx && p.x <= x2 + tx && p.y >= y1 - ty && p.y <= y2 + ty;
  const rx = (x2 - x1) / 2 + tx, ry = (y2 - y1) / 2 + ty;
  const dx = (p.x - (x1 + x2) / 2) / rx, dy = (p.y - (y1 + y2) / 2) / ry;
  return dx * dx + dy * dy <= 1;
}

export default function PhotoMark({ src, shapes: initial, onDone, onClose }) {
  useBack(true, onClose); // (v2.74.0) 휴대폰 뒤로가기 → 창 닫기
  const cv = useRef(null);
  const imgRef = useRef(null);
  const [shapes, setShapes] = useState(initial || []);
  const [tool, setTool] = useState("circle");
  const [color, setColor] = useState(COLORS[0]);
  const [live, setLive] = useState(null);
  const [sel, setSel] = useState(-1); // 옮기는 중인 표시 번호
  const [hist, setHist] = useState([]); // 그리기·옮기기 전 상태(되돌리기용)
  const drag = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(src);
    const im = new Image();
    im.onload = () => {
      imgRef.current = im;
      const c = cv.current;
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      paint(initial || [], null, -1);
    };
    im.src = url;
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const paint = (list, cur, si) => {
    const c = cv.current;
    const im = imgRef.current;
    if (!c || !im) return;
    const g = c.getContext("2d");
    g.drawImage(im, 0, 0, c.width, c.height);
    drawMarks(g, c.width, c.height, cur ? [...list, cur] : list);
    const s = list[si];
    if (s) {
      // 옮기는 중인 표시 둘레에 흰 점선(완료한 사진에는 안 들어감)
      const w = c.width, h = c.height, m = lw(w, h);
      g.save();
      g.setLineDash([m * 2, m * 1.5]);
      g.lineWidth = Math.max(2, m / 2);
      g.strokeStyle = "#fff";
      g.strokeRect(Math.min(s.x1, s.x2) * w - m, Math.min(s.y1, s.y2) * h - m, Math.abs(s.x2 - s.x1) * w + m * 2, Math.abs(s.y2 - s.y1) * h + m * 2);
      g.restore();
    }
  };
  useEffect(() => paint(shapes, live, sel));

  const pt = (e) => {
    const r = cv.current.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  /** 점 p를 누른 표시 번호(위에 그린 것부터), 없으면 -1 — 손가락은 여유를 더 줌 */
  const pick = (p, e) => {
    const r = cv.current.getBoundingClientRect();
    const tol = e.pointerType === "mouse" ? 8 : 16;
    for (let i = shapes.length - 1; i >= 0; i--) if (hit(p, shapes[i], tol / r.width, tol / r.height)) return i;
    return -1;
  };
  const down = (e) => {
    e.preventDefault();
    if (drag.current) return; // 두 번째 손가락은 무시
    if (cv.current.setPointerCapture) cv.current.setPointerCapture(e.pointerId);
    const p = pt(e);
    const i = pick(p, e);
    if (i >= 0) {
      drag.current = { mode: "move", id: e.pointerId, i, p, s: shapes[i], before: shapes, moved: false };
      setSel(i);
      return;
    }
    drag.current = { mode: "draw", id: e.pointerId, s: { t: tool, c: color, x1: p.x, y1: p.y, x2: p.x, y2: p.y } };
    setLive(drag.current.s);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) {
      if (e.pointerType === "mouse") cv.current.style.cursor = pick(pt(e), e) >= 0 ? "move" : "";
      return;
    }
    if (e.pointerId !== d.id) return;
    const p = pt(e);
    if (d.mode === "draw") {
      d.s = { ...d.s, x2: p.x, y2: p.y };
      setLive(d.s);
      return;
    }
    // 사진 밖으로 나가지 않게 이동량을 제한
    const o = d.s;
    const dx = Math.min(1 - Math.max(o.x1, o.x2), Math.max(-Math.min(o.x1, o.x2), p.x - d.p.x));
    const dy = Math.min(1 - Math.max(o.y1, o.y2), Math.max(-Math.min(o.y1, o.y2), p.y - d.p.y));
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) d.moved = true;
    const ns = { ...o, x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy };
    setShapes((l) => l.map((s, k) => (k === d.i ? ns : s)));
  };
  const up = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (d.mode === "move") {
      setSel(-1);
      if (d.moved) setHist((h) => [...h, d.before]);
      else setShapes(d.before);
      return;
    }
    setLive(null);
    const s = d.s;
    if (Math.abs(s.x2 - s.x1) > 0.02 && Math.abs(s.y2 - s.y1) > 0.02) {
      setHist((h) => [...h, shapes]);
      setShapes([...shapes, s]);
    }
  };
  const undo = () => {
    if (hist.length) {
      setShapes(hist[hist.length - 1]);
      setHist(hist.slice(0, -1));
    } else setShapes((l) => l.slice(0, -1)); // 다시 열었을 때 이미 있던 표시는 뒤에서부터 지움
  };
  const done = () => {
    const c = cv.current;
    paint(shapes, null, -1);
    c.toBlob((b) => b && onDone(b, shapes), "image/jpeg", 0.92); // (v2.75.1) 0.86→0.92 — 사진 속 날짜·장소 글자가 다시 저장하며 뭉개지지 않게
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
        <p className="pm-tip">빈 곳을 끌면 새로 그리고, 그린 표시 안을 누르고 끌면 옮겨집니다.</p>
        <div className="pm-acts">
          <button type="button" className="btn" onClick={undo} disabled={!shapes.length && !hist.length}>
            되돌리기
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setShapes([]);
              setHist([]);
            }}
            disabled={!shapes.length}
          >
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
