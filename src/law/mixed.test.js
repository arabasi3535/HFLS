// v2.55.0 — 복합건축물 층별 용도: 전체(복합건축물) + 용도별(그 용도의 층·면적) 판정 병합
import { evaluateAt, STATUS } from "./engine";
import { mixedParts } from "./mixed";
import { guideKind } from "./guide";
import { getUse } from "./uses";

const fl = (level, area, mix) => ({ level, area: String(area), windowless: false, mix });
const B = (floors, o = {}) => ({ action: "new", use: "mixed", area: String(floors.reduce((s, f) => s + Number(f.area), 0)), gf: floors.filter((f) => f.level > 0).length, bf: floors.filter((f) => f.level < 0).length, floors, f: {}, ...o });

test("용도별 면적 — 한 용도 층은 층 면적, 여러 용도 층은 용도별 면적(비우면 층 전체)", () => {
  const ps = mixedParts(B([fl(1, 500, [{ use: "neigh" }]), fl(2, 500, [{ use: "neigh", area: "200" }, { use: "noyu", area: "" }])]));
  expect(ps.map((p) => [p.id, p.area, p.blank])).toEqual([
    ["neigh", 700, false],
    ["noyu", 500, true],
  ]);
  expect(mixedParts({ ...B([fl(1, 500, [{ use: "neigh" }])]), use: "mixed_res" })).toEqual([]);
});

test("근생 + 노유자 생활시설 — 노유자 부분 기준(간이SPK·SPK·속보)이 더해지고 표시에 부분 이름", () => {
  const floors = [fl(1, 500, [{ use: "neigh" }]), fl(2, 500, [{ use: "neigh" }]), fl(3, 500, [{ use: "noyu_res" }]), fl(4, 500, [{ use: "noyu_res" }])];
  const plain = evaluateAt(B(floors.map((f) => ({ ...f, mix: undefined }))), "2026-11-30");
  const r = evaluateAt(B(floors), "2026-11-30");
  expect(plain.byKey.spk.status).toBe(STATUS.NONE);
  expect(r.byKey.spk.status).toBe(STATUS.REQ);
  expect(r.byKey.spk.hits[0].text).toContain("부분]");
  expect(r.byKey.report.status).toBe(STATUS.REQ);
  expect(r.byKey.afd.status).toBe(STATUS.REQ);
  expect(r.parts.map((p) => p.id)).toEqual(["neigh", "noyu_res"]);
  // 여러 용도 부분에서 같은 기준 → 부분 이름을 함께 표시(시각경보기: 근생·노유자)
  const va = [...r.byKey.visual.hits, ...r.byKey.visual.maybes].map((h) => h.scope).join(" ");
  expect(va).toContain("일반 근린생활·노인 생활시설 부분");
    // 같은 기준(id)은 한 번만
  const ids = r.byKey.afd.hits.map((h) => h.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("유도등 — 용도별 구분 중 가장 강한 호(판매시설 제3호 > 복합건축물 제6호)", () => {
  const input = B([fl(1, 500, [{ use: "retail" }]), fl(2, 500, [{ use: "office" }])]);
  const g = guideKind({ use: getUse("mixed"), input });
  expect(g.no).toBe("제3호");
  expect(g.why).toContain("부분 기준");
});
