// (v2.63.0) 허가서 PDF 읽기 — 가상의 글자 줄로만 시험(실제 허가서·개인정보 없음)
import { parsePermit, permitToInput } from "./permitPdf";
import { rowsOf } from "../lib/pdfRows";
import { EMPTY } from "../components/Wizard";

// [x, 글자] 목록 → 한 줄(글자 폭 6pt로 가정)
const R = (y, cells) => {
  const toks = cells.map(([x, s]) => ({ x0: x, x1: x + s.length * 6, s }));
  return { y, toks, words: toks, text: toks.map((t) => t.s).join("  ") };
};
const floorHead = (y) => R(y, [[60, "층구분"], [110, "건축구분"], [170, "⑯ 구조"], [230, "⑰ 용도"], [290, "⑱ 면적(㎡)"]]);
const fl = (y, lv, use, a) => R(y, [[62, lv], [115, "신축"], [165, "철근콘크리트구조"], [225, use], [300, a]]);
const dong = (y, name, use, area, floors) => [
  R(y, [[60, "⑦ 동 명칭 및 번호"], [200, name]]),
  R(y - 10, [[60, "주용도"], [200, use]]),
  R(y - 20, [[60, "연면적(㎡)"], [200, area]]),
  R(y - 30, [[60, "층수"], [200, floors]]),
];

const ARCH = [
  [
    R(800, [[40, "■ 건축법 시행규칙 [별지 제1호의4서식]"]]),
    R(780, [[40, "건축·대수선·용도변경 허가 신청서"], [400, "2026-01-05"]]),
    R(700, [[60, "대지위치"], [300, "지번"]]),
    R(690, [[60, "가상시 가상동"], [300, "1"]]),
    R(650, [[60, "연면적 합계"]]),
    R(640, [[60, "10,500"]]),
    ...dong(600, "가동", "판매시설", "1,500", "지하: 1층, 지상: 2층"),
    ...dong(540, "나동", "창고시설", "9,000", "지하: 층, 지상: 1층"),
  ],
  [
    R(800, [[40, "Ⅲ. 층별 개요"]]),
    R(780, [[60, "동 명칭 및 번호"], [200, "가동"]]),
    floorHead(760),
    fl(740, "-1", "판매시설", "500"),
    // 칸 안에서 줄이 바뀐 구조(철근콘크리 / 트구조)
    R(723, [[165, "철근콘크리"]]),
    R(720, [[62, "1"], [115, "신축"], [225, "판매시설"], [300, "500"]]),
    R(717, [[165, "트구조"]]),
    fl(700, "2", "판매시설", "500"),
    R(680, [[60, "동 명칭 및 번호"], [200, "나동"]]),
    floorHead(660),
    fl(640, "1", "창고시설", "9,000"),
    R(60, [[300, "(3쪽 중 제2쪽)"]]),
    R(40, [[40, "Ⅳ. 대수선 개요"]]),
  ],
];

const HOUSE = [
  [
    R(800, [[40, "■ 주택법 시행규칙 [별지 제15호서식]"]]),
    R(780, [[40, "사업계획 승인 신청서"], [400, "2026-02-01"]]),
    R(700, [[60, "대지위치"], [200, "가상시 가상동 2"]]),
    R(680, [[60, "건폐율(%)"], [250, "20 연면적(㎡)"], [450, "3,000"]]),
    R(660, [[60, "⑦주택형태"], [200, "아파트"], [380, "총세대수"]]),
    R(650, [[450, "40"], [480, "세대"]]),
    R(600, [[60, "⑪ 동 명칭 및 번호"], [200, "101동"]]),
    R(590, [[60, "연면적(㎡)"], [200, "2,000"]]),
    R(580, [[60, "층수"], [200, "지하: 층, 지상: 5층"]]),
    R(560, [[60, "⑪ 동 명칭 및 번호"], [200, "주차장동"]]),
    R(550, [[60, "연면적(㎡)"], [200, "1,000"]]),
    R(540, [[60, "층수"], [200, "지하: 1층, 지상: 층"]]),
  ],
  [
    R(800, [[40, "Ⅱ. 층별 개요"]]),
    R(780, [[60, "동 명칭 및 번호"], [200, "101동"]]),
    R(760, [[60, "⑫ 층 구 분"], [170, "⑬ 구 조"], [230, "⑭ 용 도"], [290, "⑮ 바닥면적(㎡)"]]),
    ...[1, 2, 3, 4, 5].map((n, i) => R(740 - i * 15, [[62, `지상 ${n}층`], [165, "철근콘크리트구조"], [225, "공동주택(아파트)"], [300, "400"]])),
    R(640, [[60, "동 명칭 및 번호"], [200, "주차장동"]]),
    R(620, [[60, "⑫ 층 구 분"], [170, "⑬ 구 조"], [230, "⑭ 용 도"], [290, "⑮ 바닥면적(㎡)"]]),
    R(600, [[62, "지하 1층"], [165, "철근콘크리트구조"], [225, "부대시설(주차장)"], [300, "1,000"]]),
    R(40, [[40, "Ⅲ. 형별 개요"]]),
  ],
];

test("글자 낱개 → 낱말·칸 묶기", () => {
  const g = (x, s, y = 100) => ({ str: s, transform: [10, 0, 0, 10, x, y], width: 6 });
  const rows = rowsOf([g(10, "연"), g(16.2, "면"), g(22.4, "적"), g(34, "합"), g(40, "계"), g(80, "1"), g(86, "0")]);
  expect(rows).toHaveLength(1);
  expect(rows[0].words.map((w) => w.s)).toEqual(["연면적", "합계", "10"]);
  expect(rows[0].toks.map((t) => t.s)).toEqual(["연면적 합계", "10"]);
});

test("건축허가 — 동별 개요·층별 개요(줄바뀐 칸·쪽 번호 무시)", () => {
  const P = parsePermit(ARCH);
  expect(P.form).toBe("arch");
  expect(P.site).toBe("가상시 가상동 1");
  expect(P.total).toBe(10500);
  expect(P.dongs.map((d) => [d.name, d.ug, d.gf, d.area, d.ok])).toEqual([
    ["가동", 1, 2, 1500, true],
    ["나동", 0, 1, 9000, true],
  ]);
  const f1 = P.floors.find((f) => f.dong === "가동" && f.level === 1);
  expect(f1).toMatchObject({ struct: "철근콘크리트구조", use: "판매시설", area: 500 });
  expect(P.floors.find((f) => f.level === -1).area).toBe(500);
});

test("건축허가 — 한 동 / 여러 동 합산 / 1·2층 9,000㎡ 경고", () => {
  const P = parsePermit(ARCH);
  const one = permitToInput(P, ["가동"], EMPTY);
  expect(one.input).toMatchObject({ action: "new", area: "1500", gf: "2", bf: "1", date: "" });
  expect(one.warn.join()).toMatch(/1·2층 바닥면적 합계 10,000㎡/);
  const two = permitToInput(P, ["가동", "나동"], EMPTY);
  expect(two.input.area).toBe("10500");
  expect(two.input.name).toBe("가동·나동");
});

test("주택 — 단지 전체, 부대시설도 공동주택(주차장은 차고 칸)", () => {
  const P = parsePermit(HOUSE);
  expect(P).toMatchObject({ form: "house", total: 3000, hhld: 40, houseType: "아파트" });
  const r = permitToInput(P, [], EMPTY);
  expect(r.input).toMatchObject({ grp: "1", use: "apt", area: "3000", gf: "5", bf: "1" });
  expect(r.input.f).toMatchObject({ households: "40", parkingInside: "1000" });
  expect(r.warn).toEqual([]);
});

test("다른 서식은 거절", () => {
  expect(parsePermit([[R(800, [[40, "아무 문서"]])]]).error).toMatch(/PDF만/);
});
