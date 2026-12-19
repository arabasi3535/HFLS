// (v2.38.43) 보조 계산기 결과서 PDF — 무창층·수용인원·특수가연물·위험물·학원·소화펌프·민원 날짜계산기 공통
//  · 현장 확인 지적사항 PDF(fieldPdf.js)와 같은 방식: A4 화면(794×1123px)을 그려 html2canvas → jsPDF(한글 글꼴 문제 없음)
//  · 결과서 내용(rep)은 계산기마다 만들고(src/lib/calcReport.js), 여기서는 모양만 그림
//    rep = { kind, title, sub, result: { label, value, unit, tone, note }, kpis: [[이름, 값]], blocks: [...], basis: [...], warn }
//    block = { h, kv: [[이름, 값]] } | { h, table: { head, rows, w } } | { h, steps: [...] } | { h, list: [...] } | { h, text }
//  · 덩어리(표의 한 줄, 산정 내역 한 줄 …)마다 높이를 재서 쪽을 나눔 — 표가 다음 쪽으로 넘어가면 머리줄을 다시 씀
import BUILD from "../buildInfo.json";

const W = 794;
const H = 1123;
const PAD_X = 56;
const PAD_T = 48;
const FOOT = 64;
const SCALE = 2.5;
const C = { navy: "#1d3557", ink: "#1f2933", ink2: "#3b4754", muted: "#6b7785", line: "#d5dbe3", soft: "#f3f5f8", ok: "#1f7a4d", okBg: "#e8f5ee", bad: "#b42318", badBg: "#fdecea", warn: "#9a6700", warnBg: "#fff6db" };
const FONT = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","맑은 고딕",sans-serif';
export const APP_NAME = "소방시설 적용·안전관리 검토 시스템";

const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const two = (n) => String(n).padStart(2, "0");

/** 작성 일시(한국 시간) — 「2026. 12. 19. 22:30」 */
export function stampKST(d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  return `${k.getUTCFullYear()}. ${k.getUTCMonth() + 1}. ${k.getUTCDate()}. ${two(k.getUTCHours())}:${two(k.getUTCMinutes())}`;
}
/** 파일 이름 — 「무창층 판정_20261219.pdf」 */
export function calcFileName(rep, d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const ymd = `${k.getUTCFullYear()}${two(k.getUTCMonth() + 1)}${two(k.getUTCDate())}`;
  return `${String(rep.kind || "계산 결과").replace(/[\\/:*?"<>|]+/g, "_")}_${ymd}.pdf`;
}

const TONE = { ok: [C.ok, C.okBg], bad: [C.bad, C.badBg], warn: [C.warn, C.warnBg], "": [C.navy, C.soft] };

function headHtml(rep, at) {
  return `<div style="height:6px;background:${C.navy};margin:-${PAD_T}px -${PAD_X}px ${PAD_T - 14}px"></div>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:10px;border-bottom:2px solid ${C.navy}">
    <div>
      <div style="font-size:12px;color:${C.muted};letter-spacing:.02em">보조 계산기 · ${esc(rep.kind)}</div>
      <div style="font-size:25px;font-weight:800;color:${C.navy};letter-spacing:-.01em;margin-top:3px">${esc(rep.title)}</div>
      ${rep.sub ? `<div style="font-size:12px;color:${C.ink2};margin-top:5px">${esc(rep.sub)}</div>` : ""}
    </div>
    <div style="text-align:right;font-size:11.5px;color:${C.muted};line-height:1.6;white-space:nowrap">
      <div>작성 ${esc(stampKST(at))}</div>
      <div>${esc(APP_NAME)} v${esc(BUILD.version)}</div>
    </div>
  </div>`;
}

function resultHtml(rep) {
  const r = rep.result;
  if (!r) return "";
  const [fg, bg] = TONE[r.tone || ""] || TONE[""];
  const kpis = (rep.kpis || []).filter(Boolean);
  return `<div style="margin-top:16px;display:flex;gap:10px;align-items:stretch">
    <div style="flex:1.25;background:${bg};border:1px solid ${fg}33;border-left:6px solid ${fg};border-radius:6px;padding:12px 16px">
      <div style="font-size:12px;color:${C.muted}">${esc(r.label)}</div>
      <div style="font-size:26px;font-weight:800;color:${fg};margin-top:2px;word-break:keep-all">${esc(r.value)}${r.unit ? `<span style="font-size:15px;font-weight:700;margin-left:3px">${esc(r.unit)}</span>` : ""}</div>
      ${r.note ? `<div style="font-size:12px;color:${C.ink2};margin-top:5px;line-height:1.5;word-break:keep-all">${esc(r.note)}</div>` : ""}
    </div>
    ${
      kpis.length
        ? `<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:6px">${kpis
            .slice(0, 4)
            .map(
              ([k, v]) =>
                `<div style="background:${C.soft};border-radius:6px;padding:8px 10px"><div style="font-size:11px;color:${C.muted}">${esc(k)}</div><div style="font-size:14.5px;font-weight:700;color:${C.ink};margin-top:2px;word-break:keep-all">${esc(v)}</div></div>`
            )
            .join("")}</div>`
        : ""
    }
  </div>`;
}

const secTitle = (h, cont) =>
  `<div style="display:flex;align-items:center;gap:8px;margin:18px 0 8px"><span style="width:4px;height:15px;background:${C.navy};border-radius:2px"></span><span style="font-size:14.5px;font-weight:800;color:${C.navy}">${esc(h)}${
    cont ? `<span style="font-size:11.5px;font-weight:500;color:${C.muted}"> (계속)</span>` : ""
  }</span></div>`;

function colgroup(t) {
  const w = t.w || t.head.map(() => 1);
  const sum = w.reduce((a, b) => a + b, 0);
  return `<colgroup>${w.map((x) => `<col style="width:${((x / sum) * 100).toFixed(2)}%">`).join("")}</colgroup>`;
}
const cellCss = `border:1px solid ${C.line};padding:6px 8px;font-size:12px;line-height:1.45;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere`;
const tableOpen = (t, withHead) =>
  `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:-1px">${colgroup(t)}${
    withHead ? `<thead><tr>${t.head.map((h) => `<th style="${cellCss};background:${C.soft};color:${C.ink2};font-weight:700;text-align:left">${esc(h)}</th>`).join("")}</tr></thead>` : ""
  }<tbody>`;
const rowHtml = (cells, strong) =>
  `<tr>${cells.map((c, i) => `<td style="${cellCss};color:${C.ink}${strong ? ";font-weight:700;background:#fafbfc" : ""}${i === 0 ? ";color:" + C.ink2 : ""}">${esc(c)}</td>`).join("")}</tr>`;

/** 블록 → 덩어리(쪽 나눔 단위) */
function units(block) {
  const out = [];
  if (block.kv) {
    const t = { head: ["항목", "내용"], w: [1, 2.6] };
    block.kv.forEach(([k, v], i) =>
      out.push({ html: `${i === 0 ? secTitle(block.h) : ""}${tableOpen(t, false)}${rowHtml([k, v])}</tbody></table>`, cont: () => `${secTitle(block.h, true)}${tableOpen(t, false)}${rowHtml([k, v])}</tbody></table>` })
    );
    return out;
  }
  if (block.table) {
    const t = block.table;
    t.rows.forEach((r, i) => {
      const strong = !!(t.strong && t.strong.includes(i));
      out.push({ html: `${i === 0 ? secTitle(block.h) : ""}${tableOpen(t, i === 0)}${rowHtml(r, strong)}</tbody></table>`, cont: () => `${secTitle(block.h, true)}${tableOpen(t, true)}${rowHtml(r, strong)}</tbody></table>` });
    });
    if (t.foot) out.push({ html: `<div style="font-size:11px;color:${C.muted};margin-top:5px;line-height:1.5">${esc(t.foot)}</div>` });
    return out;
  }
  if (block.steps || block.list) {
    const items = block.steps || block.list;
    items.forEach((s, i) => {
      const mark = block.steps
        ? `<span style="flex:none;min-width:20px;height:20px;border-radius:10px;background:${C.navy};color:#fff;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center">${i + 1}</span>`
        : `<span style="flex:none;width:6px;height:6px;border-radius:3px;background:${C.navy};margin-top:7px"></span>`;
      const body = `<div style="display:flex;gap:9px;align-items:flex-start;padding:4px 2px;font-size:12.5px;line-height:1.55;color:${C.ink};word-break:keep-all;overflow-wrap:anywhere">${mark}<span>${esc(s)}</span></div>`;
      out.push({ html: `${i === 0 ? secTitle(block.h) : ""}${body}`, cont: () => `${secTitle(block.h, true)}${body}` });
    });
    return out;
  }
  if (block.text) out.push({ html: `${block.h ? secTitle(block.h) : ""}<div style="font-size:12.5px;line-height:1.6;color:${C.ink};word-break:keep-all">${esc(block.text)}</div>` });
  return out;
}

function closingHtml(rep) {
  const basis = (rep.basis || []).filter(Boolean);
  return `${basis.length ? secTitle("적용 근거") + basis.map((b) => `<div style="font-size:11.5px;line-height:1.55;color:${C.ink2};padding:2px 0 2px 12px;text-indent:-10px;word-break:keep-all">· ${esc(b)}</div>`).join("") : ""}
  ${rep.warn ? `<div style="margin-top:12px;background:${C.warnBg};color:${C.warn};border-radius:6px;padding:8px 11px;font-size:11.5px;line-height:1.5;word-break:keep-all">${esc(rep.warn)}</div>` : ""}`;
}

function footHtml(p, n) {
  return `<div style="position:absolute;left:${PAD_X}px;right:${PAD_X}px;bottom:24px;border-top:1px solid ${C.line};padding-top:8px;display:flex;justify-content:space-between;gap:12px;font-size:10.5px;color:${C.muted};line-height:1.5">
    <span>${esc(APP_NAME)} v${esc(BUILD.version)} · 업무 참고용(법적 효력 없음) — 최종 판단은 법령 원문·부칙·질의회신으로 확인</span>
    <span style="white-space:nowrap">${p} / ${n}</span></div>`;
}

const pageEl = () => {
  const el = document.createElement("div");
  el.style.cssText = `position:relative;box-sizing:border-box;width:${W}px;height:${H}px;padding:${PAD_T}px ${PAD_X}px ${FOOT}px;background:#fff;font-family:${FONT};color:${C.ink};overflow:hidden`;
  return el;
};

/** 결과서 PDF — opt.pages면 { blob, pages(쪽 그림) } */
export async function makeCalcPdf(rep, opt = {}) {
  const at = opt.at || new Date();
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1";
  document.body.appendChild(host);
  try {
    const inner = W - PAD_X * 2;
    const meas = document.createElement("div");
    meas.style.cssText = `width:${inner}px;font-family:${FONT}`;
    host.appendChild(meas);
    const hgt = (html) => {
      meas.innerHTML = `<div style="display:flow-root">${html}</div>`;
      return meas.firstElementChild.offsetHeight;
    };
    const avail = H - PAD_T - FOOT - 8;
    const head = headHtml(rep, at) + resultHtml(rep);
    const all = [];
    (rep.blocks || []).filter(Boolean).forEach((b) => units(b).forEach((u) => all.push(u)));
    const closing = closingHtml(rep);
    if (closing.trim()) all.push({ html: closing });
    const pages = [[]];
    let used = hgt(head) - PAD_T + 14; // 머리 띠가 위 여백으로 올라가 있음
    all.forEach((u) => {
      const h = hgt(u.html);
      if (pages[pages.length - 1].length && used + h > avail) {
        const html = u.cont ? u.cont() : u.html;
        pages.push([html]);
        used = 34 + hgt(html); // 「(계속)」 머리줄
        return;
      }
      pages[pages.length - 1].push(u.html);
      used += h;
    });
    host.removeChild(meas);

    const { default: html2canvas } = await import("html2canvas");
    const { jsPDF } = await import("jspdf");
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const imgs = [];
    for (let p = 0; p < pages.length; p++) {
      const el = pageEl();
      el.innerHTML = (p === 0 ? head : `<div style="font-size:11.5px;color:${C.muted};padding-bottom:6px;border-bottom:1px solid ${C.line}">${esc(rep.title)} (계속)</div>`) + `<div style="display:flow-root">${pages[p].join("")}</div>` + footHtml(p + 1, pages.length);
      host.appendChild(el);
      const canvas = await html2canvas(el, { scale: SCALE, backgroundColor: "#ffffff", logging: false });
      host.removeChild(el);
      if (p) doc.addPage();
      const img = canvas.toDataURL("image/jpeg", 0.92);
      imgs.push(img);
      doc.addImage(img, "JPEG", 0, 0, 210, 297);
    }
    doc.setProperties({ title: rep.title, subject: rep.kind, creator: `${APP_NAME} v${BUILD.version}` });
    const blob = doc.output("blob");
    return opt.pages ? { blob, pages: imgs } : blob;
  } finally {
    document.body.removeChild(host);
  }
}
