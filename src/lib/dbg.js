// 임시 진단(배포 안 함) — ?dbg 주소에서 컴포넌트 마운트·렌더 횟수를 화면에 표시
import { useEffect, useRef } from "react";
const ON = typeof window !== "undefined" && /[?&]dbg/.test(window.location.search);
const R = (typeof window !== "undefined" && (window.__dbg = window.__dbg || { m: {}, r: {}, log: [] })) || { m: {}, r: {}, log: [] };
export function useDbg(name, extra) {
  const id = useRef(null);
  if (ON) {
    R.r[name] = (R.r[name] || 0) + 1;
  }
  useEffect(() => {
    if (!ON) return undefined;
    R.m[name] = (R.m[name] || 0) + 1;
    R.log.push(`+${name}`);
    return () => R.log.push(`-${name}`);
  }, [name]);
  if (ON && extra !== undefined) R[name + "_x"] = extra;
  return id;
}
if (ON) {
  setInterval(() => {
    let el = document.getElementById("dbg-ov");
    if (!el) {
      el = document.createElement("div");
      el.id = "dbg-ov";
      el.setAttribute("role", "status");
      el.style.cssText = "position:fixed;left:0;bottom:0;z-index:999999;background:#000c;color:#0f0;font:11px monospace;padding:4px;max-width:100%;white-space:pre-wrap;pointer-events:none";
      document.body.appendChild(el);
    }
    const x = Object.keys(R).filter((k) => k.endsWith("_x")).map((k) => `${k}=${JSON.stringify(R[k])}`).join(" ");
    el.textContent = `M ${JSON.stringify(R.m)}\nR ${JSON.stringify(R.r)}\nL ${R.log.slice(-12).join(" ")}\n${x}`;
  }, 300);
}
export const dbgLog = (s) => ON && R.log.push(s);
