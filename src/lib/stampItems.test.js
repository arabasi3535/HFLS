import { normalize, fromLegacy, itemsOf, activeItems, labelOf, linesOpt, move, addText, removeAt, setAt, loadDefault, ITEMS_KEY } from "./stampItems";

describe("사진 글자 항목(v2.75.3)", () => {
  test("예전 기록은 일시·대상물명·장소 순으로 읽음", () => {
    expect(itemsOf({ stamp: true })).toEqual([{ k: "time", on: true }, { k: "name", on: false }, { k: "place", on: true }]);
    expect(itemsOf({ stampTime: true, stampName: true, stampPlace: false }).map((x) => x.on)).toEqual([true, true, false]);
    expect(itemsOf(null).every((x) => !x.on)).toBe(true);
    expect(fromLegacy({}).length).toBe(3);
  });
  test("순서 바꾸기·문구 추가·삭제", () => {
    let it = fromLegacy({ stamp: true });
    it = move(it, 2, -1); // 장소를 위로
    expect(it.map((x) => x.k)).toEqual(["time", "place", "name"]);
    expect(move(it, 0, -1)).toBe(it);
    it = addText(it);
    it = setAt(it, 3, { v: "1차 점검" });
    it = move(it, 3, -3);
    expect(it[0]).toEqual({ k: "text", on: true, v: "1차 점검" });
    expect(removeAt(it, 1)).toBe(it); // 기본 항목은 지우지 않음
    expect(removeAt(it, 0).length).toBe(3);
  });
  test("켠 것만 그 순서대로 — 대상물명은 검사 이름, 빈 문구는 뺌", () => {
    const it = [{ k: "place", on: true }, { k: "text", on: true, v: " 보완 " }, { k: "time", on: false }, { k: "name", on: true }, { k: "text", on: true, v: "" }];
    expect(linesOpt(it, { name: "○○빌딩" })).toEqual([{ k: "place", v: "" }, { k: "text", v: "보완" }, { k: "name", v: "○○빌딩" }]);
    expect(labelOf(it)).toBe("장소·문구·대상물명");
    expect(activeItems(it)).toHaveLength(3);
  });
  test("정리 — 기본 3개는 꼭 한 번씩", () => {
    const n = normalize([{ k: "place", on: true }, { k: "place", on: false }, { k: "x" }, { k: "text", v: "a" }]);
    expect(n.map((x) => x.k)).toEqual(["place", "text", "time", "name"]);
  });
  test("새 검사 처음 값 — 저장된 목록, 없으면 예전 키", () => {
    const st = { [ITEMS_KEY]: JSON.stringify([{ k: "name", on: true }, { k: "time", on: true }]) };
    expect(loadDefault((k) => st[k] || "").map((x) => x.k)).toEqual(["name", "time", "place"]);
    const old = { "hfls:field:stamp": "1" };
    expect(loadDefault((k) => old[k] || "").map((x) => x.on)).toEqual([true, false, true]);
  });
});
