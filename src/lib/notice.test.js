import NOTICE from "../notice.json";
import { shouldShow, markShown, markOff, MAX_SHOWS } from "./notice";

describe("큰 업데이트 안내 팝업(v2.75.0)", () => {
  const cfg = { id: "a", title: "t" };
  test("처음 기기·새 id면 뜸, 빈 id면 안 뜸", () => {
    expect(shouldShow(cfg, {})).toBe(true);
    expect(shouldShow(cfg, { id: "old", off: true, shown: 9 })).toBe(true);
    expect(shouldShow({ id: "", title: "t" }, {})).toBe(false);
  });
  test("확인은 이번만 닫기 — 같은 안내는 최대 3번", () => {
    let rec = {};
    for (let i = 0; i < MAX_SHOWS; i++) {
      expect(shouldShow(cfg, rec)).toBe(true);
      rec = markShown(cfg, rec);
    }
    expect(shouldShow(cfg, rec)).toBe(false);
  });
  test("다시 보지 않기는 그 안내만 끔", () => {
    const rec = markOff(cfg, markShown(cfg, {}));
    expect(shouldShow(cfg, rec)).toBe(false);
    expect(shouldShow({ id: "b", title: "t" }, rec)).toBe(true);
  });
  test("이번 안내 문구", () => {
    expect(NOTICE.id).toBeTruthy();
    expect(NOTICE.title).toBe("현장 확인 탭이 추가되었습니다");
    expect(NOTICE.steps).toHaveLength(4);
    expect(NOTICE.steps[2]).toMatch(/말하기/);
    expect(JSON.stringify(NOTICE)).not.toMatch(/이번에 바뀐 점/);
  });
});
