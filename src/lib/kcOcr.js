// (v2.71.0) 합격표시 사진 → 합격번호 영문·숫자
//  · 글자 읽기는 tesseract.js(브라우저 안에서만, 사진은 서버로 보내지 않음) — 엔진·영문 학습자료는 /ocr에 함께 둠(외부 CDN 안 씀)
//  · 합격표시 모양: 영문(2~4자, 왼쪽·오른쪽 두 묶음으로 찍히기도 함) 줄 + 숫자(보통 5자리, 띄어 찍힘) 줄
//  · 이 파일의 parseMark는 읽은 글자에서 영문·숫자를 고르는 순수 함수(시험 가능)

const TO_L = { 0: "O", 1: "I", 2: "Z", 4: "A", 5: "S", 6: "G", 8: "B" };
const TO_D = { O: "0", Q: "0", D: "0", U: "0", I: "1", L: "1", T: "1", J: "1", Z: "2", S: "5", B: "8", G: "6", A: "4" };

const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9\- \n]/g, " ");

/** 한 줄이 숫자 줄인지(숫자 비율) → { digits, score } */
function digitLine(line) {
  const t = line.replace(/[\s-]/g, "");
  if (t.length < 4 || t.length > 8) return null;
  const nd = (t.match(/\d/g) || []).length;
  if (nd / t.length < 0.6) return null;
  const digits = [...t].map((c) => (/\d/.test(c) ? c : TO_D[c] || "")).join("");
  if (digits.length < 4) return null;
  return { digits, score: nd / t.length + (digits.length === 5 ? 0.5 : 0) };
}
/** 한 줄이 영문 줄인지 → { letters, score } */
function letterLine(line) {
  const parts = line.split(/\s+/).filter(Boolean);
  const t = parts.join("");
  if (t.length < 2 || t.length > 8) return null;
  const nl = (t.match(/[A-Z]/g) || []).length;
  if (nl / t.length < 0.6) return null;
  // 「DW-19-AG」처럼 줄표 들어간 번호는 그대로
  if (/^[A-Z]{2}-\d{2}-[A-Z]{2}$/.test(t)) return { letters: t, score: 2 };
  const letters = [...t.replace(/-/g, "")].map((c) => (/[A-Z]/.test(c) ? c : TO_L[c] || "")).join("");
  if (letters.length < 2 || letters.length > 6) return null;
  return { letters, score: nl / t.length + (letters.length === 4 ? 0.5 : letters.length >= 2 ? 0.2 : 0) };
}

/** 읽은 글자(여러 번 읽은 결과 배열 가능) → { pf, pn } (못 찾으면 빈 문자열) */
export function parseMark(texts) {
  let best = { pf: "", pn: "", score: -1 };
  for (const text of [].concat(texts)) {
    const lines = clean(text)
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const d = digitLine(lines[i]);
      if (!d) continue;
      // 숫자 줄 바로 위(없으면 두 줄 위)의 영문 줄 — 왼쪽·오른쪽 두 묶음이 따로 줄로 읽히면(「BE」「VH」) 이어 붙임
      for (const j of [i - 1, i - 2]) {
        if (j < 0) continue;
        let l = letterLine(lines[j]);
        if (!l) continue;
        const up = j > 0 ? letterLine(lines[j - 1]) : null;
        if (up && l.letters.length <= 2 && up.letters.length <= 2) l = { letters: up.letters + l.letters, score: l.score + 0.3 };
        const sc = d.score + l.score - (i - j - 1) * 0.3;
        if (sc > best.score) best = { pf: l.letters, pn: d.digits, score: sc };
        break;
      }
      if (best.score < 0 && d.score > 0) best = { pf: "", pn: d.digits, score: 0 };
    }
  }
  return { pf: best.pf, pn: best.pn };
}

/** 읽은 낱말(위치 포함) → 줄 글자 — 위아래 위치로 줄을 묶고 줄 안은 왼쪽부터(「VH」가 「BE」보다 먼저 읽혀도 BEVH) */
export function wordsToText(words) {
  const ws = (words || [])
    .filter((w) => w && w.text && String(w.text).trim() && w.bbox)
    .map((w) => ({ t: String(w.text).trim(), x: w.bbox.x0, y: (w.bbox.y0 + w.bbox.y1) / 2, h: Math.max(1, w.bbox.y1 - w.bbox.y0) }))
    .sort((a, b) => a.y - b.y);
  const rows = [];
  for (const w of ws) {
    const r = rows.find((x) => Math.abs(x.y - w.y) < Math.max(x.h, w.h) * 0.9); // 사진이 조금 기울어도 같은 줄로
    if (r) {
      r.ws.push(w);
      r.y = (r.y * (r.ws.length - 1) + w.y) / r.ws.length;
      r.h = Math.max(r.h, w.h);
    } else rows.push({ y: w.y, h: w.h, ws: [w] });
  }
  return rows
    .sort((a, b) => a.y - b.y)
    .map((r) =>
      r.ws
        .sort((a, b) => a.x - b.x)
        .map((w) => w.t)
        .join("  ")
    )
    .join("\n");
}

// ---------- 브라우저 ----------
let workerP = null;
async function worker() {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker, OEM } = await import("tesseract.js");
      const base = `${window.location.origin}${process.env.PUBLIC_URL || ""}/ocr`;
      const w = await createWorker("eng", OEM.LSTM_ONLY, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, gzip: true, cacheMethod: "none" });
      await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ", preserve_interword_spaces: "1" });
      return w;
    })().catch((e) => {
      workerP = null;
      throw e;
    });
  }
  return workerP;
}

/** 캔버스를 흑백 두 값으로(오츠 문턱값) */
function binarize(c) {
  const g = c.getContext("2d");
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  const hist = new Array(256).fill(0);
  for (let k = 0; k < d.length; k += 4) hist[(d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114) | 0]++;
  const total = d.length / 4;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0;
  let wB = 0;
  let best = 0;
  let th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB;
    const mF = (sum - sB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) {
      best = v;
      th = t;
    }
  }
  for (let k = 0; k < d.length; k += 4) {
    const v = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114 > th ? 255 : 0;
    d[k] = d[k + 1] = d[k + 2] = v;
  }
  g.putImageData(im, 0, 0);
  return c;
}

/** 사진 → 읽기용 캔버스 몇 가지(그대로·흑백·조금 돌림·가운데) — 긴 변 1600px 안팎 */
async function variants(src) {
  // (v2.72.0) 네모로 잘라 온 캔버스면 그 안만(테두리 조금 뺀 것 포함), 사진 파일이면 전체·가운데
  const cropped = typeof HTMLCanvasElement !== "undefined" && src instanceof HTMLCanvasElement;
  const bmp = cropped ? src : await createImageBitmap(src);
  const W = bmp.width;
  const H = bmp.height;
  const mk = (sx, sy, sw, sh, rot = 0) => {
    const scale = Math.min(3, 1600 / Math.max(sw, sh)); // 작은 사진은 키우고 큰 사진(휴대폰 원본)은 줄임
    const c = document.createElement("canvas");
    c.width = Math.round(sw * scale);
    c.height = Math.round(sh * scale);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    if (rot) {
      g.translate(c.width / 2, c.height / 2);
      g.rotate((rot * Math.PI) / 180);
      g.translate(-c.width / 2, -c.height / 2);
    }
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  };
  if (cropped)
    return [
      () => mk(0, 0, W, H),
      () => binarize(mk(0, 0, W, H)),
      () => mk(0, 0, W, H, -4),
      () => mk(0, 0, W, H, 4),
      () => binarize(mk(W * 0.06, H * 0.06, W * 0.88, H * 0.88)),
      () => mk(0, 0, W, H, -8),
      () => mk(0, 0, W, H, 8),
    ];
  return [
    () => mk(0, 0, W, H),
    () => binarize(mk(0, 0, W, H)),
    () => mk(0, 0, W, H, -4),
    () => mk(0, 0, W, H, 4),
    () => binarize(mk(W * 0.2, H * 0.2, W * 0.6, H * 0.6)), // 가운데(증지만 크게 찍지 않았을 때)
    () => mk(W * 0.2, H * 0.2, W * 0.6, H * 0.6, -4),
    () => mk(W * 0.2, H * 0.2, W * 0.6, H * 0.6, 4),
  ];
}

/** 사진 파일 또는 네모로 자른 캔버스 → { pf, pn, text } — 여러 방식으로 읽어 같은 값이 두 번 나오면 그 값(한 번 잘못 읽은 값을 거름) */
export async function readMarkPhoto(file, onStep) {
  const w = await worker();
  const texts = [];
  const tally = {};
  const vs = await variants(file);
  for (let i = 0; i < vs.length; i++) {
    if (onStep) onStep(i + 1, vs.length);
    const cv = vs[i]();
    for (const psm of ["6", "11"]) {
      await w.setParameters({ tessedit_pageseg_mode: psm });
      const { data } = await w.recognize(cv, {}, { blocks: true, text: true });
      const words = [];
      for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) words.push(...(l.words || []));
      const t = words.length ? wordsToText(words) : data.text || "";
      texts.push(t);
      const c = parseMark(t);
      if (c.pf && c.pn.length === 5) {
        const k = `${c.pf} ${c.pn}`;
        tally[k] = (tally[k] || 0) + 1;
        if (tally[k] >= 2) return { pf: c.pf, pn: c.pn, text: texts.join("\n---\n") };
      }
    }
  }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  if (top) {
    const [pf, pn] = top[0].split(" ");
    return { pf, pn, text: texts.join("\n---\n") };
  }
  return { ...parseMark(texts), text: texts.join("\n---\n") };
}
