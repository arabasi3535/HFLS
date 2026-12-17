// (v2.73.3) 주요 버전 한 줄 요약 — 10자 이내, 주요 버전 모두에 있음
// (v2.38.19) 버전 번호를 다시 매겨 기대 번호만 새 번호로(예전 v2.73.x = 지금 v2.37.x)
import TAGS, { majorTag, lineTag } from "../lib/versionTags";
import LOG from "../changelog.json";

test("10자 이내", () => {
  for (const [v, t] of Object.entries(TAGS)) expect([v, t.length <= 10]).toEqual([v, true]);
});
test("변경 기록의 주요 버전마다 요약이 있음(2.8 이후)", () => {
  const miss = LOG.filter((x) => x.major && /^2\.(\d+)\.0$/.test(x.v) && +x.v.split(".")[1] >= 8 && !majorTag(x.v)).map((x) => x.v);
  expect(miss).toEqual([]);
});
test("세부 버전은 요약 없음", () => {
  expect(majorTag("2.37.2")).toBe("");
  expect(majorTag("2.37.0")).toBe("현장 확인 탭 추가");
});
test("상단 표시 — 세부 버전도 속한 주요 버전 요약", () => {
  expect(lineTag("2.37.4")).toBe("현장 확인 탭 추가");
  expect(lineTag("1.0.0")).toBe("");
});
