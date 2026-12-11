// (v2.71.0) 합격표시 사진 글자 → 영문·숫자 고르기
import { parseMark, wordsToText } from "../lib/kcOcr";

test("한 줄에 영문 두 묶음 + 숫자 줄", () => {
  expect(parseMark("BE  VH\n05047\n")).toEqual({ pf: "BEVH", pn: "05047" });
  expect(parseMark("G\nBA  AA\n0 0 0 0 0\n15\n")).toEqual({ pf: "BAAA", pn: "00000" });
});
test("영문 두 묶음이 따로 줄로 읽힘", () => {
  expect(parseMark("BE\nVH\n05047\n")).toEqual({ pf: "BEVH", pn: "05047" });
});
test("헷갈리는 글자 고침(숫자 줄의 O→0·I→1, 영문 줄의 0→O·8→B)", () => {
  expect(parseMark("8E VH\nO5O47\n")).toEqual({ pf: "BEVH", pn: "05047" });
  expect(parseMark("FA AA\n0I234\n")).toEqual({ pf: "FAAA", pn: "01234" });
});
test("여러 번 읽은 것 중 가장 그럴듯한 것", () => {
  expect(parseMark(["KC\n1\n", "BE VH\n05047"])).toEqual({ pf: "BEVH", pn: "05047" });
});
test("못 읽으면 빈 값", () => {
  expect(parseMark("")).toEqual({ pf: "", pn: "" });
});
test("낱말 위치로 줄 묶기 — 오른쪽 「VH」가 먼저 읽혀도 BEVH", () => {
  const W = (text, x0, y0, x1, y1) => ({ text, bbox: { x0, y0, x1, y1 } });
  const t = wordsToText([W("VH", 300, 98, 360, 130), W("BE", 40, 104, 100, 136), W("05047", 40, 150, 260, 182)]);
  expect(t).toBe("BE  VH\n05047");
  expect(parseMark(t)).toEqual({ pf: "BEVH", pn: "05047" });
});
test("기울어진 사진 — 같은 줄의 오른쪽 낱말이 조금 위에 있어도 같은 줄", () => {
  const W = (text, x0, y0, x1, y1) => ({ text, bbox: { x0, y0, x1, y1 } });
  expect(wordsToText([W("VH", 330, 80, 390, 110), W("BE", 40, 105, 100, 135), W("05047", 40, 160, 260, 190)])).toBe("BE  VH\n05047");
});
