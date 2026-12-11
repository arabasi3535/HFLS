// (v2.66.0) QR 그림(SVG) — 요약본 인쇄용, 만드는 코드는 필요할 때만 불러옴
import { useEffect, useState } from "react";

/** text → { n: 한 변 칸 수, d: SVG 경로 } (너무 길면 null) */
export async function qrPath(text) {
  const { default: qrcode } = await import("qrcode-generator");
  for (const ec of text.length <= 1100 ? ["M", "L"] : ["L"]) {
    try {
      const qr = qrcode(0, ec);
      qr.addData(text, "Byte");
      qr.make();
      const n = qr.getModuleCount();
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      return { n, d };
    } catch (e) {
      /* 이 오류정정 단계에 안 들어가면 다음 단계로 */
    }
  }
  return null;
}

export default function QrSvg({ text, className, title }) {
  const [q, setQ] = useState(undefined);
  useEffect(() => {
    let alive = true;
    qrPath(text).then((r) => alive && setQ(r));
    return () => {
      alive = false;
    };
  }, [text]);
  if (!q) return q === null ? <span className="qr-none">입력이 길어 QR을 만들지 못했습니다 — 이 PDF를 「PDF로 채우기」에 넣으십시오.</span> : null;
  const m = 4; // 둘레 여백(칸)
  return (
    <svg className={className} viewBox={`${-m} ${-m} ${q.n + 2 * m} ${q.n + 2 * m}`} shapeRendering="crispEdges" role="img" aria-label={title || "QR 코드"}>
      <rect x={-m} y={-m} width={q.n + 2 * m} height={q.n + 2 * m} fill="#fff" />
      <path d={q.d} fill="#000" />
    </svg>
  );
}
