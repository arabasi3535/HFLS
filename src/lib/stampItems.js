// (v2.75.3) 사진에 넣을 글자 항목 — 순서를 바꿀 수 있고, 직접 입력 문구를 더할 수 있음
//  · 항목: { k: "time" | "name" | "place" | "text", on: true/false, v: "직접 입력 문구"(text만) }
//  · 검사(insp)에 stampItems로 저장. 예전 기록(stamp / stampTime·stampName·stampPlace)은 일시·대상물명·장소 순으로 읽음
export const LABEL = { time: "일시", name: "대상물명", place: "장소" };
export const ITEMS_KEY = "hfls:field:stampItems";
export const MAX_TEXT = 40; // 직접 입력 문구 한 줄 최대 글자 수
export const MAX_ITEMS = 8;

const BASE = ["time", "name", "place"];

/** 항목 목록 정리 — 기본 3개는 꼭 한 번씩, 모르는 항목·빈 값은 정리 */
export function normalize(list) {
  const out = [];
  const seen = {};
  (Array.isArray(list) ? list : []).forEach((x) => {
    if (!x || typeof x !== "object") return;
    if (BASE.includes(x.k)) {
      if (seen[x.k]) return;
      seen[x.k] = 1;
      out.push({ k: x.k, on: !!x.on });
    } else if (x.k === "text") {
      out.push({ k: "text", on: x.on !== false, v: String(x.v == null ? "" : x.v).slice(0, MAX_TEXT) });
    }
  });
  BASE.forEach((k) => !seen[k] && out.push({ k, on: false }));
  return out.slice(0, MAX_ITEMS + BASE.length);
}

/** 예전 설정(v2.75.0~v2.75.2) → 항목 목록 */
export function fromLegacy(o) {
  const i = o || {};
  return [
    { k: "time", on: !!(i.stampTime !== undefined ? i.stampTime : i.stamp) },
    { k: "name", on: !!i.stampName },
    { k: "place", on: !!(i.stampPlace !== undefined ? i.stampPlace : i.stamp) },
  ];
}

/** 검사 → 항목 목록 */
export const itemsOf = (insp) => (insp && Array.isArray(insp.stampItems) ? normalize(insp.stampItems) : fromLegacy(insp));

/** 실제로 사진에 들어갈 항목만(켬 + 직접 입력은 글자가 있을 때) */
export const activeItems = (items) => (items || []).filter((x) => x.on && (x.k !== "text" || String(x.v || "").trim()));

/** 켠 항목 이름 — "일시·대상물명·장소·문구" */
export const labelOf = (items) => activeItems(items).map((x) => (x.k === "text" ? "문구" : LABEL[x.k])).join("·");

/** stampLines에 넘길 항목 — 대상물명은 검사의 이름 */
export const linesOpt = (items, insp) =>
  activeItems(items).map((x) => ({ k: x.k, v: x.k === "name" ? String((insp && insp.name) || "") : x.k === "text" ? String(x.v).trim() : "" }));

/** 항목 i를 d(-1 위, +1 아래)만큼 옮김 */
export function move(items, i, d) {
  const j = i + d;
  if (j < 0 || j >= items.length) return items;
  const out = items.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
export const addText = (items) => (items.filter((x) => x.k === "text").length >= MAX_ITEMS ? items : [...items, { k: "text", on: true, v: "" }]);
export const removeAt = (items, i) => (items[i] && items[i].k === "text" ? items.filter((_, n) => n !== i) : items);
export const setAt = (items, i, patch) => items.map((x, n) => (n === i ? { ...x, ...patch } : x));

/** 새 검사의 처음 값 — 지난번 선택(예전 키도 읽음) */
export function loadDefault(get) {
  try {
    const raw = get(ITEMS_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) {
    /* 깨진 값이면 예전 키로 */
  }
  const one = get("hfls:field:stamp");
  const v = (k) => {
    const x = get(k);
    return x ? x === "1" : one === "1";
  };
  return [
    { k: "time", on: v("hfls:field:stampTime") },
    { k: "name", on: get("hfls:field:stampName") === "1" },
    { k: "place", on: v("hfls:field:stampPlace") },
  ];
}
