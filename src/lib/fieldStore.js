// (v2.73.0) 현장 검사 — 휴대폰(이 브라우저) 안에만 저장(IndexedDB). 서버로 보내지 않음.
//  · insp: { id, kind, name, addr, party, inspector, at, items:[{ id, loc, text, photos:[pid] }], updated }
//  · photo: { id, blob, orig?, shapes? } — (v2.73.2) 표시한 사진은 blob=표시 넣은 사진, orig=원본, shapes=표시(다시 고칠 때)
//  · (v2.75.0) 사진에 날짜·시간·장소 글자를 넣어 저장(원본 자체에 들어감 — 표시를 고쳐도 그대로). (v2.75.1) insp.stampTime·stampPlace로 따로
import { drawStamp, STAMP_FONT } from "./photoStamp";
const DB = "hfls-field";
const VER = 1;

let dbP = null;
function db() {
  if (!dbP)
    dbP = new Promise((ok, no) => {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("insp")) d.createObjectStore("insp", { keyPath: "id" });
        if (!d.objectStoreNames.contains("photo")) d.createObjectStore("photo", { keyPath: "id" });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  return dbP;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => (out = v));
    t.oncomplete = () => ok(out);
    t.onerror = () => no(t.error);
    t.onabort = () => no(t.error);
  });
}
const req = (r) =>
  new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export async function listInsp() {
  const all = await tx("insp", "readonly", (s) => req(s.getAll()));
  return (all || []).sort((a, b) => (b.updated || b.at) - (a.updated || a.at));
}
export const getInsp = (id) => tx("insp", "readonly", (s) => req(s.get(id)));
export const saveInsp = (insp) => tx("insp", "readwrite", (s) => req(s.put({ ...insp, updated: Date.now() })));

export async function deleteInsp(insp) {
  const ids = [];
  (insp.items || []).forEach((it) => ids.push(...(it.photos || []), ...(it.after || [])));
  await tx("photo", "readwrite", (s) => Promise.all(ids.map((id) => req(s.delete(id)))));
  await tx("insp", "readwrite", (s) => req(s.delete(insp.id)));
}

export const putPhoto = (id, blob, extra = {}) => tx("photo", "readwrite", (s) => req(s.put({ id, blob, ...extra })));
export const getPhotoRec = (id) => tx("photo", "readonly", (s) => req(s.get(id)));
export const delPhotos = (ids) => tx("photo", "readwrite", (s) => Promise.all((ids || []).map((id) => req(s.delete(id)))));
export async function getPhoto(id) {
  const r = await tx("photo", "readonly", (s) => req(s.get(id)));
  return r ? r.blob : null;
}

/** 사진 줄이기 — 긴 변 1600px JPEG(보관·PDF용) · (v2.75.0) lines가 있으면 오른쪽 아래에 글자(날짜·장소)
 *  (v2.75.1) 글자를 넣은 사진은 2000px·품질 0.92로(글자 테두리가 뭉개지지 않게), 줄일 때 고품질 보간 */
export async function shrink(file, max = 1600, q = 0.82, lines = null) {
  const stamp = !!(lines && lines.length);
  if (stamp) {
    max = Math.max(max, 2000);
    q = Math.max(q, 0.92);
    try {
      if (document.fonts && document.fonts.load) await document.fonts.load(`700 40px ${STAMP_FONT}`);
    } catch (e) {
      /* 글꼴 못 불러오면 기본 글꼴 */
    }
  }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  if (stamp) drawStamp(g, c.width, c.height, lines);
  return new Promise((ok) => c.toBlob((b) => ok(b || file), "image/jpeg", q));
}

const toData = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });

/** 백업(사진 포함 JSON) */
export async function exportAll() {
  const insps = await listInsp();
  const photos = {};
  const marks = {};
  for (const i of insps)
    for (const it of i.items || [])
      for (const id of [...(it.photos || []), ...(it.after || [])]) {
        const r = await getPhotoRec(id);
        if (!r) continue;
        photos[id] = await toData(r.blob);
        if (r.orig) marks[id] = { orig: await toData(r.orig), shapes: r.shapes || [] };
      }
  return new Blob([JSON.stringify({ app: "hfls-field", v: 1, at: Date.now(), insps, photos, marks })], { type: "application/json" });
}
/** 백업 불러오기 — 같은 점검은 덮어씀 → 불러온 점검 수 */
export async function importAll(file) {
  const j = JSON.parse(await file.text());
  if (!j || j.app !== "hfls-field" || !Array.isArray(j.insps)) throw new Error("현장 검사 백업 파일이 아닙니다");
  for (const [id, data] of Object.entries(j.photos || {})) {
    const b = await (await fetch(data)).blob();
    const m = (j.marks || {})[id];
    await putPhoto(id, b, m ? { orig: await (await fetch(m.orig)).blob(), shapes: m.shapes || [] } : {});
  }
  for (const i of j.insps) await tx("insp", "readwrite", (s) => req(s.put(i)));
  return j.insps.length;
}
