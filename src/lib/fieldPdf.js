// (v2.73.0) 현장 검사 PDF — 지적사항(사진 카드 2열) · (v2.73.1) 조치 확인 PDF 뺌
//  · A4 화면(794×1123px)을 그려 html2canvas → jsPDF(기존 점검 보고서와 같은 방식, 한글 글꼴 문제 없음)
//  · 카드 높이를 실제로 재서 쪽을 나눔(긴 지적 내용도 잘리지 않음)
//  · (v2.73.7) 사진은 칸에 맞춰 전체가 보이게(contain) — 세로 사진 위아래·표시가 잘리지 않음
//  · (v2.73.8) 사진 칸 높이를 사진 비율대로(여백 없이) — 세로 사진은 최대 높이까지, 넘으면 비율대로 좁혀 가운데
//  · (v2.73.9) 첫 장에 지적 4건(2×2)이 들어가도록 최대 높이를 PH_MAX(250)에서 시작해 필요하면 PH_MIN까지 줄임 — 다음 쪽은 3줄(6건)
//  · (v2.75.2) 사진 속 날짜·장소 글자가 PDF에서 깨지던 문제 — html2canvas가 큰 사진(2000px)을 칸 크기로 한 번에 줄이며
//    글자 획이 계단처럼 깨짐 → 쪽을 그리기 전에 사진을 칸의 실제 픽셀 크기로 고품질로 미리 줄여 넣고, 쪽 해상도를 2배→3배로
import { kindOf, fmtWhen } from "./fieldText";
import { getPhoto } from "./fieldStore";

const W = 794;
const H = 1123;
const PAD_X = 52;
const PAD_T = 46;
const FOOT = 54;
const PH_MAX = 250; // 사진 칸 최대 높이(px, 테두리 포함)
const PH_MIN = 170; // 첫 장 2줄이 안 들어갈 때 줄일 수 있는 한도
const C = { navy: "#1d3557", ink: "#1f2933", muted: "#6b7785", line: "#d5dbe3", soft: "#f3f5f8", };
const SCALE = 3; // (v2.75.2) 쪽 그림 배율(A4 794px × 3 = 2382px) — 사진 속 작은 글자도 읽히게
const FONT = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","맑은 고딕",sans-serif';

const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const two = (n) => String(n).padStart(2, "0");

const photoBox = (url, h, label) =>
  `<div style="position:relative;height:${h}px;border-radius:4px;overflow:hidden;background:${C.soft} ${url ? `url('${url}') center/contain no-repeat` : ""};border:1px solid ${C.line}">${
    url ? "" : `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:${C.muted};font-size:12px">사진 없음</div>`
  }${label ? `<div style="position:absolute;left:6px;top:6px;background:rgba(29,53,87,.88);color:#fff;font-size:10.5px;padding:2px 7px;border-radius:3px">${esc(label)}</div>` : ""}</div>`;

/** 사진 칸 — bw(칸에 쓸 수 있는 너비) 안에서 사진 비율대로 크기를 정함(dim 없으면 높이 200) */
const fitBox = (url, bw, dim, max) => {
  if (!url || !dim || !dim.w || !dim.h) return photoBox(url, Math.min(200, max));
  let w = bw;
  let h = Math.round((w - 2) * (dim.h / dim.w)) + 2;
  if (h > max) {
    h = max;
    w = Math.round((h - 2) * (dim.w / dim.h)) + 2;
  }
  // (v2.75.2) 배경 그림 대신 <img> — 그리기 전에 칸 크기에 맞춰 미리 줄인 그림으로 바꿔 끼움(data-fit)
  return `<div style="box-sizing:border-box;width:${w}px;height:${h}px;margin:0 auto;border-radius:4px;overflow:hidden;background:${C.soft};border:1px solid ${C.line}"><img data-fit="${url}" src="${url}" alt="" style="display:block;width:${w - 2}px;height:${h - 2}px;object-fit:contain" /></div>`;
};

const badge = (n) => `<span style="display:inline-block;min-width:26px;text-align:center;background:${C.navy};color:#fff;font-size:12px;font-weight:700;border-radius:4px;padding:2px 5px;margin-right:8px">${two(n)}</span>`;
function header(insp, stats) {
  const k = kindOf(insp.kind);
  const title = k.title;
  const cell = (l, v, span) =>
    `<div style="display:flex;${span ? "grid-column:1/-1;" : ""}border-bottom:1px solid ${C.line}"><div style="width:84px;flex:none;background:${C.soft};color:${C.muted};font-size:11.5px;padding:8px 10px;border-right:1px solid ${C.line}">${l}</div><div style="flex:1;padding:8px 10px;font-size:13px;color:${C.ink};word-break:keep-all">${v || "&nbsp;"}</div></div>`;
  const rows = [
    cell("대상물명", `<b>${esc(insp.name)}</b>`),
    cell("점검 일시", esc(fmtWhen(insp.at))),
    cell("소재지", esc(insp.addr), true),
    cell("관계자", esc(insp.party)),
    cell("점검자", esc(insp.inspector)),
  ];
  rows.push(cell("지적 건수", `총 <b>${stats.total}</b>건`, true));
  return `<div style="height:5px;background:${C.navy};margin:-${PAD_T}px -${PAD_X}px ${PAD_T - 12}px"></div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:14px">
    <div style="font-size:24px;font-weight:800;color:${C.navy};letter-spacing:-.01em">${esc(title)}</div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;border:1px solid ${C.line};border-bottom:0;border-radius:4px;overflow:hidden;margin-bottom:20px">${rows.join("")}</div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="width:3px;height:15px;background:${C.navy}"></div><div style="font-size:14px;font-weight:700;color:${C.ink}">지적사항</div></div>`;
}

function cardList(it, n, urls, dims, cw, max) {
  const ps = (it.photos || []).slice(0, 2).map((id) => urls[id]);
  const more = (it.photos || []).length - 2;
  const aw = Math.floor(cw - 18); // 카드 테두리 2 + 안쪽 여백 16
  const ph =
    ps.length === 2
      ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;align-items:start">${ps.map((u) => fitBox(u, Math.floor((aw - 4) / 2), dims[u], max)).join("")}</div>`
      : fitBox(ps[0], aw, dims[ps[0]], max);
  return `<div style="border:1px solid ${C.line};border-radius:6px;padding:8px;background:#fff">
    <div style="position:relative">${ph}${more > 0 ? `<div style="position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.6);color:#fff;font-size:11px;padding:1px 6px;border-radius:3px">+${more}</div>` : ""}</div>
    <div style="padding:9px 2px 2px">
      <div style="display:flex;align-items:center;margin-bottom:5px">${badge(n)}<span style="font-size:11.5px;color:${C.muted}">${esc(it.loc) || "위치 미기재"}</span></div>
      <div style="font-size:13.5px;line-height:1.5;color:${C.ink};word-break:keep-all">${esc(it.text)}</div>
    </div></div>`;
}

const footer = (insp, p, n) =>
  `<div style="position:absolute;left:${PAD_X}px;right:${PAD_X}px;bottom:22px;border-top:1px solid ${C.line};padding-top:8px;display:flex;justify-content:space-between;font-size:10.5px;color:${C.muted}"><span>${esc(insp.name)} · ${esc(kindOf(insp.kind).label)} 지적사항</span><span>${p} / ${n}</span></div>`;

const pageEl = () => {
  const d = document.createElement("div");
  d.style.cssText = `position:relative;width:${W}px;height:${H}px;box-sizing:border-box;padding:${PAD_T}px ${PAD_X}px ${FOOT + 10}px;background:#fff;font-family:${FONT};color:${C.ink};overflow:hidden`;
  return d;
};

/** (v2.75.2) 그림을 정확히 tw×th 픽셀로 고품질 축소(반씩 여러 번 줄여 글자 획이 깨지지 않게) */
async function resizeTo(img, tw, th) {
  let src = img;
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  while (w / 2 >= tw && h / 2 >= th) {
    const c = document.createElement("canvas");
    c.width = Math.round(w / 2);
    c.height = Math.round(h / 2);
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, c.width, c.height);
    src = c;
    w = c.width;
    h = c.height;
  }
  const c = document.createElement("canvas");
  c.width = tw;
  c.height = th;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, tw, th);
  return c.toDataURL("image/jpeg", 0.95);
}
const loadImg = (src) =>
  new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });

/** (v2.75.2) 쪽 안의 사진을 칸의 실제 픽셀 크기(× SCALE)로 미리 줄여 바꿔 끼움 */
async function fitPhotos(el, cache) {
  const list = [...el.querySelectorAll("img[data-fit]")];
  for (const im of list) {
    const url = im.getAttribute("data-fit");
    const bw = im.offsetWidth;
    const bh = im.offsetHeight;
    if (!bw || !bh) continue;
    const key = `${url}|${bw}x${bh}`;
    if (!cache[key]) {
      const o = await loadImg(url);
      if (!o) continue;
      // contain — 칸 안에 사진 비율대로
      const k = Math.min(bw / o.naturalWidth, bh / o.naturalHeight);
      const tw = Math.max(1, Math.round(o.naturalWidth * k * SCALE));
      const th = Math.max(1, Math.round(o.naturalHeight * k * SCALE));
      try {
        cache[key] = tw < o.naturalWidth ? await resizeTo(o, tw, th) : url;
      } catch (e) {
        cache[key] = url;
      }
    }
    im.src = cache[key];
    if (!im.complete) {
      await new Promise((ok) => {
        im.onload = ok;
        im.onerror = ok;
      });
    }
  }
}

/** insp → 지적사항 PDF Blob */
export async function makeFieldPdf(insp, opt = {}) {
  const items = insp.items || [];
  const urls = {};
  const dims = {}; // (v2.73.8) url → 사진 원래 크기
  const ids = new Set();
  items.forEach((it) => {
    (it.photos || []).slice(0, 2).forEach((id) => id && ids.add(id));
  });
  for (const id of ids) {
    const b = await getPhoto(id);
    if (b) urls[id] = URL.createObjectURL(b);
  }
  await Promise.all(
    Object.values(urls).map(
      (u) =>
        new Promise((ok) => {
          const i = new Image();
          i.onload = () => {
            dims[u] = { w: i.naturalWidth, h: i.naturalHeight };
            ok();
          };
          i.onerror = ok;
          i.src = u;
        })
    )
  );
  const stats = { total: items.length };

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1";
  document.body.appendChild(host);
  try {
    // 머리말 높이·카드 높이 재기
    const first = pageEl();
    first.innerHTML = `<div>${header(insp, stats)}</div>`;
    host.appendChild(first);
    const headH = first.firstElementChild.offsetHeight;
    const inner = W - PAD_X * 2;
    const cols = 2;
    const gap = 14;
    const cw = (inner - gap) / 2;
    const meas = document.createElement("div");
    meas.style.cssText = `width:${cw}px;font-family:${FONT}`;
    host.appendChild(meas);
    const avail = H - PAD_T - FOOT - 10;
    // (v2.73.9) 사진 최대 높이를 줄여 가며 첫 장에 2줄(4건)이 들어가는 값을 찾음
    let rows = [];
    for (let max = PH_MAX; max >= PH_MIN; max -= 10) {
      const cards = items.map((it, i) => {
        meas.innerHTML = cardList(it, i + 1, urls, dims, cw, max);
        return { html: meas.innerHTML, h: meas.firstElementChild.offsetHeight };
      });
      // 줄(2열이면 두 장씩) 단위
      rows = [];
      for (let i = 0; i < cards.length; i += cols) {
        const r = cards.slice(i, i + cols);
        rows.push({ cards: r, h: Math.max(...r.map((c) => c.h)) });
      }
      const two = rows.slice(0, 2);
      if (headH + two.reduce((a, r) => a + r.h, 0) + gap * (two.length - 1) <= avail) break;
    }
    host.removeChild(meas);
    const pages = [[]];
    let used = headH;
    rows.forEach((r) => {
      if (pages[pages.length - 1].length && used + r.h > avail) {
        pages.push([]);
        used = 0;
      }
      pages[pages.length - 1].push(r);
      used += r.h + gap;
    });
    if (!items.length) pages[0] = [];
    host.removeChild(first);

    const { default: html2canvas } = await import("html2canvas");
    const { jsPDF } = await import("jspdf");
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const imgs = []; // (v2.73.5) 미리보기용 쪽 그림
    const fitCache = {};
    for (let p = 0; p < pages.length; p++) {
      const el = pageEl();
      const body = pages[p]
        .map((r) => `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:${gap}px;margin-bottom:${gap}px;align-items:start">${r.cards.map((c) => c.html).join("")}</div>`)
        .join("");
      el.innerHTML =
        (p === 0 ? header(insp, stats) : "") +
        (body || `<div style="padding:40px 0;text-align:center;color:${C.muted};font-size:13px">지적사항 없음</div>`) +
        footer(insp, p + 1, pages.length);
      host.appendChild(el);
      await fitPhotos(el, fitCache);
      const canvas = await html2canvas(el, { scale: SCALE, backgroundColor: "#ffffff", useCORS: true, logging: false });
      host.removeChild(el);
      if (p) doc.addPage();
      const img = canvas.toDataURL("image/jpeg", 0.9);
      imgs.push(img);
      doc.addImage(img, "JPEG", 0, 0, 210, 297);
    }
    const blob = doc.output("blob");
    return opt.pages ? { blob, pages: imgs } : blob;
  } finally {
    document.body.removeChild(host);
    Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
  }
}
