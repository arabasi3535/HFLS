// (v2.75.0) 지적사항 사진에 촬영 날짜·시간과 장소를 글자로 넣기
//  · 점검 정보 화면의 「사진에 날짜·시간과 장소 넣기」를 켠 검사에서만
//  · 글자는 원본 사진에 바로 찍음 → 동그라미·네모 표시를 옮기거나 되돌려도 글자는 그대로
//  · 시간: 사진 속 촬영 시각(EXIF) → 없으면 파일 시각 → 없으면 지금
//  · 장소: 사진 속 위치(EXIF GPS) → 카메라로 방금 찍은 사진(또는 30분 안에 찍은 앨범 사진)은 휴대폰 위치
//          위치를 주소로 바꾸기는 OpenStreetMap(Nominatim, 무료·키 없음) — 안 되면 위도·경도, 위치 거부·실패면 장소 생략
//  · 무엇이 안 되더라도 사진 저장은 막지 않음

import { fmtWhen } from "./fieldText";

/** 시각(ms) → "2026. 12. 15.(화) 19:20" (지적사항 PDF·목록과 같은 모양) */
export const fmtStamp = (ms) => fmtWhen(ms, true);

/** 위도·경도 → "위도 36.56840, 경도 128.72940" */
export const fmtCoord = (lat, lon) => `위도 ${lat.toFixed(5)}, 경도 ${lon.toFixed(5)}`;

/** Nominatim 주소 묶음 → "경상북도 안동시 경동로 12" (나라·우편번호 빼고 큰 곳부터) */
export function fmtAddr(a) {
  if (!a || typeof a !== "object") return "";
  const parts = [
    a.province || a.state,
    a.city || a.county || a.town,
    a.borough || a.city_district || a.district,
    a.road ? "" : a.quarter || a.suburb || a.village || a.neighbourhood || a.hamlet,
    a.road,
    a.house_number,
  ];
  const out = [];
  for (const p of parts) {
    const t = String(p || "").trim();
    if (t && !out.includes(t)) out.push(t);
  }
  if (!a.road && !a.house_number && (a.building || a.amenity)) out.push(String(a.building || a.amenity).trim());
  return out.join(" ");
}

// ---------- EXIF(JPEG) 읽기: 촬영 시각·GPS ----------
function readExif(buf) {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    const marker = v.getUint16(off);
    const len = v.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10, len - 8);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    off += 2 + len;
  }
  return null;
}
function parseTiff(v, start, size) {
  const end = Math.min(v.byteLength, start + size);
  if (start + 8 > end) return null;
  const le = v.getUint16(start) === 0x4949;
  const u16 = (o) => v.getUint16(o, le);
  const u32 = (o) => v.getUint32(o, le);
  const ifd = (rel) => {
    const o = start + rel;
    const tags = {};
    if (o + 2 > end) return tags;
    const n = u16(o);
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      if (e + 12 > end) break;
      tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 };
    }
    return tags;
  };
  const ascii = (t) => {
    if (!t || t.type !== 2) return "";
    const o = t.count > 4 ? start + u32(t.at) : t.at;
    let s = "";
    for (let i = 0; i < t.count - 1 && o + i < end; i++) s += String.fromCharCode(v.getUint8(o + i));
    return s;
  };
  const rationals = (t) => {
    if (!t || t.type !== 5) return null;
    const o = start + u32(t.at);
    const out = [];
    for (let i = 0; i < t.count; i++) {
      if (o + i * 8 + 8 > end) return null;
      const d = u32(o + i * 8 + 4);
      out.push(d ? u32(o + i * 8) / d : 0);
    }
    return out;
  };
  const ref = (t) => (t ? String.fromCharCode(v.getUint8(t.at)) : "");
  const ifd0 = ifd(u32(start + 4));
  const out = {};
  const exifPtr = ifd0[0x8769];
  const dt = ascii((exifPtr && ifd(u32(exifPtr.at))[0x9003]) || ifd0[0x0132]);
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(dt);
  if (m) out.time = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
  const gpsPtr = ifd0[0x8825];
  if (gpsPtr) {
    const g = ifd(u32(gpsPtr.at));
    const la = rationals(g[2]);
    const lo = rationals(g[4]);
    if (la && lo && la.length === 3 && lo.length === 3) {
      let lat = la[0] + la[1] / 60 + la[2] / 3600;
      let lon = lo[0] + lo[1] / 60 + lo[2] / 3600;
      if (ref(g[1]) === "S") lat = -lat;
      if (ref(g[3]) === "W") lon = -lon;
      if ((lat || lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) out.gps = { lat, lon };
    }
  }
  return out;
}
/** 사진 파일 → { time?, gps? } (못 읽으면 {}) */
export async function photoMeta(file) {
  try {
    const head = file.slice(0, 256 * 1024);
    const buf = head.arrayBuffer ? await head.arrayBuffer() : await new Response(head).arrayBuffer();
    return readExif(buf) || {};
  } catch (e) {
    return {};
  }
}

// ---------- 휴대폰 위치 → 주소 ----------
let last = null; // { lat, lon, t, place }
const near = (a, b) => Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lon - b.lon) < 0.0005; // 약 50m

function getPos(timeout) {
  return new Promise((ok) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return ok(null);
    let done = false;
    const fin = (v) => {
      if (!done) {
        done = true;
        ok(v);
      }
    };
    setTimeout(() => fin(null), timeout + 500);
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => fin({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => fin(null),
        { enableHighAccuracy: true, timeout, maximumAge: 60000 }
      );
    } catch (e) {
      fin(null);
    }
  });
}

async function reverse(lat, lon) {
  if (typeof fetch === "undefined") return "";
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = setTimeout(() => ctl && ctl.abort(), 4000);
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&zoom=18&addressdetails=1&accept-language=ko`,
      ctl ? { signal: ctl.signal } : undefined
    );
    if (!r.ok) return "";
    const j = await r.json();
    return fmtAddr(j && j.address);
  } catch (e) {
    return "";
  } finally {
    clearTimeout(t);
  }
}

/** 좌표 → 장소 글자(주소, 안 되면 위도·경도). 같은 곳(약 50m)은 다시 묻지 않음 */
export async function placeOf(pos) {
  if (!pos) return "";
  if (last && near(last, pos) && last.place) return last.place;
  const addr = await reverse(pos.lat, pos.lon);
  const place = addr || fmtCoord(pos.lat, pos.lon);
  if (addr) last = { ...pos, t: Date.now(), place };
  return place;
}

/** 지금 휴대폰 위치(허용 요청) → 장소 글자, 거부·실패면 "" */
export async function herePlace(timeout = 7000) {
  const pos = await getPos(timeout);
  return pos ? placeOf(pos) : "";
}

/**
 * 사진 한 장에 넣을 글자 줄 → ["2026. 12. 15.(화) 19:20", "경상북도 안동시 …"]
 *  · fromCamera: 📷 단추로 방금 찍은 사진
 *  · opt.time / opt.place: (v2.75.1) 날짜·시간과 장소를 따로 켜고 끔(둘 다 기본 켬)
 *  · opt.name: (v2.75.2) 대상물명 글자(빈 값이면 안 넣음) — 순서는 일시 · 대상물명 · 장소
 *  · opt.items: (v2.75.3) 항목 순서·직접 입력 문구(src/lib/stampItems.js) — 있으면 위 셋보다 먼저
 */
export async function stampLines(file, fromCamera, now = Date.now(), opt = {}) {
  // (v2.75.3) opt.items: [{ k: "time"|"name"|"place"|"text", v }] — 이 순서대로 줄을 만듦
  const items = Array.isArray(opt.items)
    ? opt.items
    : [opt.time !== false && { k: "time" }, opt.name && { k: "name", v: opt.name }, opt.place !== false && { k: "place" }].filter(Boolean);
  const wantTime = items.some((x) => x.k === "time");
  const wantPlace = items.some((x) => x.k === "place");
  let time = now;
  let place = "";
  if (wantTime || wantPlace) {
    const meta = await photoMeta(file);
    const fileT = file && file.lastModified;
    time = meta.time || (fileT && Math.abs(now - fileT) < 365 * 86400000 ? fileT : now);
    if (fromCamera && !meta.time) time = fileT && Math.abs(now - fileT) < 600000 ? fileT : now;
    if (wantPlace) {
      if (meta.gps) place = await placeOf(meta.gps);
      else if (fromCamera || Math.abs(now - time) < 30 * 60000) place = await herePlace();
    }
  }
  return items
    .map((x) => (x.k === "time" ? fmtStamp(time) : x.k === "place" ? place : String(x.v || "").trim()))
    .filter(Boolean);
}

export const STAMP_FONT = `Pretendard, "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;

/** 글자 한 줄이 너비를 넘으면 글자 단위로 끊어 줄바꿈(최대 2줄, 그래도 넘으면 끝을 줄임) */
function wrap(ctx, s, maxW) {
  const t = String(s);
  if (ctx.measureText(t).width <= maxW) return [t];
  let cut = t.length;
  while (cut > 1 && ctx.measureText(t.slice(0, cut)).width > maxW) cut--;
  const sp = t.lastIndexOf(" ", cut);
  if (sp > cut * 0.5) cut = sp;
  let rest = t.slice(cut).trim();
  if (ctx.measureText(rest).width > maxW) {
    while (rest.length > 1 && ctx.measureText(rest + "…").width > maxW) rest = rest.slice(0, -1);
    rest += "…";
  }
  return [t.slice(0, cut).trim(), rest];
}

/**
 * 캔버스 오른쪽 아래에 글자 줄(짙은 반투명 바탕 + 굵은 흰 글자 + 얇은 검은 테두리)
 *  · (v2.75.1) 글자 크기를 사진 짧은 변의 4.6%로 키움 — PDF 칸(사진이 약 1/3로 줄어듦)에서도 읽히게
 */
export function drawStamp(ctx, w, h, lines) {
  if (!lines || !lines.length) return;
  let fs = Math.max(18, Math.round(Math.min(w, h) * 0.046));
  let pad, gap, margin, maxW, fit;
  ctx.save();
  ctx.textBaseline = "top";
  // (v2.75.3) 줄이 많아 글자 칸이 사진 높이의 60%를 넘으면 글자를 조금씩 줄임
  for (;;) {
    pad = Math.round(fs * 0.45);
    gap = Math.round(fs * 0.25);
    margin = Math.round(fs * 0.5);
    ctx.font = `700 ${fs}px ${STAMP_FONT}`;
    maxW = w - margin * 2 - pad * 2;
    fit = [];
    for (const s of lines) fit.push(...wrap(ctx, s, maxW));
    const need = fit.length * fs + (fit.length - 1) * gap + pad * 2 + margin;
    if (need <= h * 0.6 || fs <= 12) break;
    fs = Math.max(12, Math.floor(fs * 0.9));
  }
  const tw = Math.max(...fit.map((s) => ctx.measureText(s).width));
  const bw = Math.ceil(tw + pad * 2);
  const bh = Math.ceil(fit.length * fs + (fit.length - 1) * gap + pad * 2);
  const x = Math.round(w - margin - bw);
  const y = Math.round(h - margin - bh);
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  ctx.fillRect(x, y, bw, bh);
  ctx.textAlign = "right";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, Math.round(fs * 0.1));
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.fillStyle = "#fff";
  fit.forEach((s, i) => {
    const ty = y + pad + i * (fs + gap);
    if (ctx.strokeText) ctx.strokeText(s, x + bw - pad, ty);
    ctx.fillText(s, x + bw - pad, ty);
  });
  ctx.restore();
}
