// (v2.38.28) 관리자 › 사용 신청 「새 신청 N건」 — 마지막으로 본 뒤 들어온 신청
import { createRoot } from "react-dom/client";
import { act } from "react";
import GovAdminTab from "./GovAdminTab";
import { newIds, seenLoad, seenSave, SEEN_KEY } from "../lib/gov";

global.IS_REACT_ACT_ENVIRONMENT = true;

test("새 신청 계산 — 기록 없으면 모두 새 신청, 본 것은 빠짐", () => {
  const items = [{ id: "c" }, { id: "b" }, { id: "a" }];
  expect(newIds(items, null)).toEqual(["c", "b", "a"]);
  expect(newIds(items, ["a", "b"])).toEqual(["c"]);
  expect(newIds([], ["a"])).toEqual([]);
  localStorage.clear();
  expect(seenLoad(localStorage)).toBeNull();
  seenSave(localStorage, items);
  expect(seenLoad(localStorage)).toEqual(["c", "b", "a"]);
  localStorage.setItem(SEEN_KEY, "깨진값");
  expect(seenLoad(localStorage)).toEqual([]);
});

test("목록을 열면 배지 → 다시 열면 그 사이 들어온 것만", async () => {
  localStorage.clear();
  let list = [{ id: "a", name: "가 소방서 갑", phone: "010-1111-2222", at: "2026-12-19 10:00", msg: "" }];
  global.fetch = jest.fn(async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes("op=gov") ? { pw: "pw12", items: list, usage: [] } : {}) }));
  const show = async () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    const root = createRoot(div);
    await act(async () => root.render(<GovAdminTab adminPw="admin!" />));
    await act(async () => {});
    const text = div.textContent;
    act(() => root.unmount());
    div.remove();
    return text;
  };
  expect(await show()).toContain("새 신청 1건");
  expect(await show()).not.toMatch(/새 신청 \d+건/);
  list = [{ id: "c", name: "다 소방서 병", phone: "010-3333-4444", at: "2026-12-19 11:00", msg: "" }, { id: "b", name: "나 소방서 을", phone: "010-5555-6666", at: "2026-12-19 10:30", msg: "" }, ...list];
  const t = await show();
  expect(t).toContain("새 신청 2건");
  expect(t).toContain("텔레그램 알림");
});
