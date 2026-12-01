// 복합건축물(별표2 제30호가목) 층별 용도(v2.55.0)
//  · 입력: floors[i].mix = [{ use, area }] — 한 층에 여러 용도 가능, 둘 이상이면 용도별 면적(비우면 층 전체 면적 — 안전측)
//  · 판정: 복합건축물 전체 기준 + 용도별(그 용도의 층·면적만) 기준 → 설비마다 더 강한 쪽(engine.evaluateAt에서 병합)
//    근거: 소방시설법 시행령 별표4 비고1 — 근린생활시설등의 기준이 복합건축물 기준보다 강화된 경우 그 부분은 근린생활시설등의 기준 적용
import { getUse, USE_SHORT } from "./uses";

export const mixName = (id) => String(USE_SHORT[id] || (getUse(id) || {}).name || id).replace(/\s*\(.*\)\s*$/, "");
/** 층별 용도로 고를 수 있는 용도 — 복합건축물·단독주택·터널·지하구 제외 */
export const MIX_EXCLUDE = new Set(["mixed", "mixed_res", "house", "tunnel", "ugduct", "commonduct", "heritage"]);

/** 층에 고른 용도 목록(빈 값 제외) */
const mixOf = (f) => (f && Array.isArray(f.mix) ? f.mix.filter((m) => m && m.use && !MIX_EXCLUDE.has(m.use)) : []);
export const hasMix = (input) => !!input && input.use === "mixed" && (input.floors || []).some((f) => mixOf(f).length > 0);

/** 용도별 부분 입력 — [{ id, name, area, blank, input }] */
export function mixedParts(input) {
  if (!hasMix(input)) return [];
  const floors = input.floors || [];
  const ids = [];
  for (const f of floors) for (const m of mixOf(f)) if (!ids.includes(m.use)) ids.push(m.use);
  return ids
    .filter((id) => getUse(id))
    .map((id) => {
      let total = 0;
      let unknown = false;
      let blank = false;
      const fl = floors.map((f) => {
        const ms = mixOf(f);
        const me = ms.find((m) => m.use === id);
        if (!me) return { ...f, area: "0", mix: undefined };
        let a = f.area;
        if (ms.length > 1 && me.area !== "" && me.area != null) a = me.area;
        else if (ms.length > 1) blank = true; // 용도별 면적 미입력 → 층 전체 면적(안전측)
        const n = Number(a);
        if (a === "" || a == null || !Number.isFinite(n)) unknown = true;
        else total += n;
        return { ...f, area: a === "" || a == null ? "" : String(a), mix: undefined };
      });
      const area = unknown ? "" : String(Math.round(total * 100) / 100);
      return {
        id,
        name: mixName(id),
        area: unknown ? null : total,
        blank,
        input: { ...input, use: id, floors: fl, area, useArea: area, occ: "", dec: {}, mixPart: true },
      };
    });
}
