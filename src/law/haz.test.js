// (v2.62.0) 위험물시설 기준(별표 4~16) 자료 — 참조 링크가 모두 실제 항목을 가리키는지, 대표 준용 문구가 맞게 이어지는지
import fs from "fs";
import path from "path";
import { pathLabel } from "../components/HazTab";

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "../../public/docs/haz/haz.json"), "utf8"));
const idx = {};
const refs = [];
const imgs = [];
const walk = (n) =>
  (n.c || []).forEach((c) => {
    if (c.k === "img") return imgs.push(c.src);
    idx[c.id] = c;
    [c.h, c.t].forEach((v) => Array.isArray(v) && v.forEach((x) => x && x.r && refs.push({ from: c.id, ...x })));
    walk(c);
  });
data.forEach((b) => {
  idx[`b${b.no}`] = b;
  walk(b);
});
const to = (from, text) => (refs.find((r) => r.from === from && r.x.replace(/\s/g, "") === text.replace(/\s/g, "")) || {}).r;

describe("위험물시설 기준 — 별표 4~16", () => {
  test("별표 13개·개정일·제목", () => {
    expect(data.map((b) => b.no)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    data.forEach((b) => {
      expect(b.title).toMatch(/의 위치.구조 및 설비의 기준\(제\d+조관련\)/);
      expect(b.rev).toMatch(/^20\d\d\. \d+\. \d+\.$/);
    });
  });
  test("참조 링크는 모두 있는 항목을 가리킴, 표·그림 파일도 있음", () => {
    expect(refs.length).toBeGreaterThan(500);
    refs.forEach((r) => r.r.forEach((id) => expect(idx[id]).toBeTruthy()));
    imgs.forEach((f) => expect(fs.existsSync(path.join(__dirname, "../../public/docs/haz", f))).toBe(true));
  });
  test("대표 준용 문구", () => {
    expect(to("b9-3", "별표 4 Ⅲ제1호")).toEqual(["b4-Ⅲ-1"]);
    expect(to("b9-3", "같은 표 Ⅲ제2호")).toEqual(["b4-Ⅲ-2"]); // 같은 표 = 앞의 별표 4
    expect(to("b16-Ⅰ-1", "별표 4 Ⅰ부터 Ⅹ까지")).toHaveLength(10);
    expect(to("b4-Ⅰ-1-가", "나목 내지 라목")).toEqual(["b4-Ⅰ-1-나", "b4-Ⅰ-1-다", "b4-Ⅰ-1-라"]); // 같은 호의 목
    expect(to("b4-Ⅺ-1-나", "Ⅰ제1호 나목1) 내지 4)")).toEqual(["b4-Ⅰ-1-나-1)", "b4-Ⅰ-1-나-2)", "b4-Ⅰ-1-나-3)", "b4-Ⅰ-1-나-4)"]);
    expect(to("b4-Ⅸ-3", "Ⅱ")).toEqual(["b8-Ⅱ"]); // 같은 문장의 별표 8 이어 받기
    expect(to("b6-Ⅳ-4", "동호 라목")).toEqual(["b6-Ⅳ-2-라"]);
    expect(to("b9-1-가", "별표 7 Ⅰ제1호 거목 및 너목")).toEqual(["b7-Ⅰ-1-거", "b7-Ⅰ-1-너"]);
    // 다른 법률 조문(「…법」 제2조제1호)은 링크하지 않음
    expect(refs.some((r) => r.from === "b4-Ⅰ-1-나-1)")).toBe(false);
  });
  test("번호 → 읽기 쉬운 이름", () => {
    expect(pathLabel("b4-Ⅷ-1-가-1)")).toBe("별표 4 Ⅷ 제1호 가목 1)");
    expect(pathLabel("b5-부표1")).toBe("별표 5 [부표 1]");
    expect(pathLabel("b16-Ⅹ의2")).toBe("별표 16 Ⅹ의2");
  });
});
