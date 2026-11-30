// v2.53.0 — 외부 검토(엔진·보조계산기) 반영 회귀 테스트
import { evaluateAt, review, STATUS } from "./engine";
import { safetyReview } from "./safety";
import { tempFacilities, T as TT } from "./temporary";
import { guideKind } from "./guide";
import { judgeAcademy } from "./academy";
import { windowlessFloor, occupancy } from "./tools";
import { hzTotal, class4ByFlash } from "./hazmat";
import { drawPoints } from "./drawPoints";

const fl = (gf, bf, a, wl = []) => {
  const l = [];
  for (let i = bf; i >= 1; i--) l.push({ level: -i, area: a, windowless: false });
  for (let i = 1; i <= gf; i++) l.push({ level: i, area: a, windowless: wl.includes(i) });
  return l;
};
const bld = (use, o = {}, f = {}) => ({ action: "new", use, area: 1000, gf: 1, bf: 0, floors: fl(1, 0, 1000), f, ...o });
const st = (r, k) => r.byKey[k].status;
const unk = (r, k) => [...r.byKey[k].checks, ...r.byKey[k].maybes];

describe("엔진 판정", () => {
  test("의료재활시설 자탐 — 2014.10.8.~2015.6.30.은 의료시설 연면적 600㎡ 기준(2015.1.1. 판 별표5 라목1))", () => {
    expect(st(evaluateAt(bld("rehab", { area: 700, floors: fl(1, 0, 700) }), "2015-01-01"), "afd")).toBe(STATUS.REQ);
    expect(st(evaluateAt(bld("rehab", { area: 500, floors: fl(1, 0, 500) }), "2015-01-01"), "afd")).toBe(STATUS.NONE);
  });
  test("스프링클러 기숙사 5천㎡ — 교육연구시설 내 기숙사만, 합숙소 제외, 일반 기숙사는 확인 필요", () => {
    const big = { area: 6000, gf: 4, floors: fl(4, 0, 1500) };
    expect(st(evaluateAt(bld("edu_dorm", big, { eduDormType: "dorm" }), "2026-11-30"), "spk")).toBe(STATUS.REQ);
    expect(evaluateAt(bld("edu_dorm", big, { eduDormType: "hapsuk" }), "2026-11-30").byKey.spk.hits.some((h) => h.id === "spk-dorm")).toBe(false);
    const d = evaluateAt(bld("dorm", big), "2026-11-30");
    expect(d.byKey.spk.hits.some((h) => h.id === "spk-dorm")).toBe(false);
    expect(unk(d, "spk").some((h) => h.id === "spk-dorm")).toBe(true);
  });
  test("간이스프링클러 교육연구시설 합숙소 100㎡ — 기숙사는 해당 없음", () => {
    const s = { area: 300, floors: fl(1, 0, 300) };
    expect(st(evaluateAt(bld("edu_dorm", s, { eduDormType: "hapsuk" }), "2026-11-30"), "sspk")).toBe(STATUS.REQ);
    expect(st(evaluateAt(bld("edu_dorm", s, { eduDormType: "dorm" }), "2026-11-30"), "sspk")).toBe(STATUS.NONE);
    expect(st(evaluateAt(bld("edu_dorm", s), "2026-11-30"), "sspk")).toBe(STATUS.CHK);
  });
  test("옥내소화전 터널 — 2018.1.27.부터 1천m 미만은 행정안전부령 지정 터널 확인", () => {
    const t = (d) => evaluateAt(bld("tunnel", { area: 0, gf: 0, floors: [] }, { tunnelLen: 800 }), d);
    expect(st(t("2017-06-01"), "hydrant")).toBe(STATUS.NONE);
    expect(st(t("2026-11-30"), "hydrant")).toBe(STATUS.CHK);
  });
  test("조산원 연면적 600㎡ 이상·바닥면적 합계 600㎡ 미만 — 스프링클러·간이SPK 공백 → 확인 필요", () => {
    const r = evaluateAt(bld("midwife", { area: 800, useArea: 400, gf: 2, floors: fl(2, 0, 400) }), "2026-11-30");
    expect(st(r, "sspk")).toBe(STATUS.CHK);
    expect(unk(r, "sspk").map((h) => h.why).join(" ")).toContain("법령상 공백");
  });
  test("why 문구 — 터널 1천m 미만", () => {
    expect(unk(evaluateAt(bld("tunnel", { area: 0, gf: 0, floors: [] }, { tunnelLen: 800 }), "2026-11-30"), "hydrant").map((h) => h.why).join(" ")).toContain("행정안전부령");
  });
});

describe("임시소방시설·안전관리·유도등", () => {
  const rv = (i, date = "2026-11-30") => review({ action: "new", bf: 0, occ: "", useArea: "", completed: "", ...i, date, f: { ...(i.f || {}) } }, "2026-11-30");
  test("단독주택 — 임시소방시설 해당없음(법 제15조 특정소방대상물)", () => {
    expect(tempFacilities(rv({ use: "house", area: 500, gf: 2, floors: fl(2, 0, 250) })).status).toBe(TT.NA);
  });
  test("공연장 지하 120㎡ — 동의대상(제2호 괄호) → 소화기 대상", () => {
    const t = tempFacilities(rv({ use: "perf", area: 300, gf: 1, bf: 1, floors: fl(1, 1, 120).map((x) => (x.level === 1 ? { ...x, area: 180 } : x)) }));
    expect(t.items.find((x) => x.key === "ext").status).toBe(TT.YES);
  });
  test("주차장 — 2026.3.1. 전 신청은 200㎡ 이상 층, 이후는 면적 무관", () => {
    const base = { use: "office", area: 300, gf: 1, floors: fl(1, 0, 300), f: { parkingInside: 100 } };
    expect(tempFacilities(rv(base, "2026-02-01")).items.find((x) => x.key === "ext").status).toBe(TT.CHK);
    expect(tempFacilities(rv(base, "2026-11-30")).items.find((x) => x.key === "ext").status).toBe(TT.YES);
  });
  test("작동점검 관계인 — 등급 조건 없음(별표3 제2호나목1)), 자탐 설치 2급", () => {
    const r = safetyReview(rv({ use: "office", area: 3000, gf: 5, floors: fl(5, 0, 600) }), "new");
    expect(r.grade.grade).toBe("2급");
    expect(r.insp.who.join(" ")).toContain("작동점검: 관계인");
  });
  test("가연성 가스 1천톤 — 용도와 관계없이 1급", () => {
    const r = safetyReview(rv({ use: "office", area: 3000, gf: 5, floors: fl(5, 0, 600), f: { gasTon: 1200 } }), "new");
    expect(r.grade.grade).toBe("1급");
  });
  test("유도등 — 지하구는 NFTC 605 피난구유도등, 전시장은 제3호, 종교시설 제1호 + 집회장 외 안내", () => {
    expect(guideKind({ use: { id: "ugduct" }, input: {} }).ref).toContain("NFTC 605");
    expect(guideKind({ use: { id: "culture" }, input: { f: { exhibition: true } } }).no).toBe("제3호");
    const rg = guideKind({ use: { id: "religion" }, input: {} });
    expect(rg.no).toBe("제1호");
    expect(rg.notes.join(" ")).toContain("제6호");
  });
});

describe("보조계산기", () => {
  const A = (name, area, o = {}) => ({ kind: "academy", name, area: String(area), excl: "", sep: false, op: "", ...o });
  test("학원 — 방화구획된 층을 사이에 둔 위·아래 층은 따로 봄", () => {
    const floors = [
      { name: "1층", fireFloor: false, units: [A("A", 400)] },
      { name: "2층", fireFloor: true, units: [{ kind: "other", name: "사무실", area: "" }] },
      { name: "3층", fireFloor: false, units: [A("B", 300)] },
    ];
    const r = judgeAcademy(floors, 0, 0); // A 211명, B 158명 — 합산하면 369명이지만 따로 봄
    expect(r.status).toBe("비대상");
  });
  test("학원 — 운영권자가 같으면 방화구획돼도 (2) 합산", () => {
    const floors = [
      { name: "2층", fireFloor: true, units: [A("A", 304, { op: "갑" })] },
      { name: "3층", fireFloor: true, units: [A("B", 304, { op: "갑" })] },
    ];
    const r = judgeAcademy(floors, 0, 0); // 160명 + 160명 = 320명
    expect(r.status).toBe("대상");
    expect(r.basis).toBe("제3호나목(2)");
  });
  test("무창층 — 반올림 전 값으로 판정", () => {
    // 바닥 30㎡ → 기준 1㎡, 개구부 0.5×0.999×1 두 줄 = 0.999㎡(무창층) — 줄마다 반올림하면 1.00㎡
    const f = windowlessFloor({ level: 2, area: 30, windows: [{ w: 0.5, h: 0.999, cnt: 1 }, { w: 0.5, h: 0.999, cnt: 1 }] });
    expect(f.status).toBe("무창층");
    expect(windowlessFloor({ level: 2, area: 30, windows: [{ w: 1, h: 1, cnt: -1 }] }).windows[0].counted).toBe(false);
  });
  test("수용인원 — 침대·온돌 혼합 숙박, 음수 차단", () => {
    expect(occupancy({ type: "bed", staff: 2, beds1: 10, beds2: 5, nobedArea: 30 }).result).toBe(32);
    expect(occupancy({ type: "etc", area: -10 }).ok).toBe(false);
  });
  test("위험물 — 미입력 행이 있으면 지정수량 미만 판정 보류, 알코올 체크", () => {
    const t = hzTotal([{ item: "4-1n", amount: "10" }, { item: "4-2n", amount: "" }]);
    expect(t.level).toBe("hold");
    expect(hzTotal([{ item: "4-1n", amount: "300" }, { item: "4-2n", amount: "" }]).level).toBe("over");
    expect(class4ByFlash({ flash: 13, alcohol: true }).item).toBe("4-al");
  });
});

describe("도면 검토 포인트", () => {
  const mk = (groups, o = {}, facs = ["spk", "escape", "guide"]) =>
    drawPoints({ g: (...k) => k.some((x) => groups.includes(x)), gf: 4, bf: 0, area: 3000, f: {}, has: (k) => facs.includes(k), ...o });
  const of = (r, fac) => (r.find((d) => d.fac === fac) || { items: [] }).items;
  test("노유자 피난기구 — 1·2층은 피난층이 아닌 경우만", () => {
    expect(of(mk(["noyu"], { gf: 3 }), "escape")[0].short).toContain("피난층이 아닌 경우만");
  });
  test("공장 특수가연물 — 헤드 기준개수 30개", () => {
    expect(of(mk(["factory"], { f: { combustibleTimes: 2 } }), "spk")[0].short).toBe("헤드 기준개수 30개");
  });
  test("조산원 — 조기반응형(병원·의원 입원실) 표시 안 함", () => {
    expect(of(mk(["neigh", "midwife"]), "spk").some((x) => x.short.includes("입원실"))).toBe(false);
  });
  test("전시장 — 유도등 제3호", () => {
    expect(of(mk(["culture"], { f: { exhibition: true } }), "guide")[0].ref).toBe("표 2.1.1 제3호");
  });
});
